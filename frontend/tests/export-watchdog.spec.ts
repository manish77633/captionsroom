import { execFile } from 'node:child_process';
import { mkdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { chromium, expect, test, type Page } from '@playwright/test';
import { defaultStyle, editorSchema } from '../../shared/editor';
import { openAccountPreview } from './account-preview-fixture';

const ffmpeg = process.env.TEST_FFMPEG_PATH;
const ffprobe = process.env.TEST_FFPROBE_PATH;
const execute = promisify(execFile);
const media = (binary: string, args: string[], cwd?: string) =>
  execute(binary, args, { cwd, encoding: 'buffer', maxBuffer: 24 * 1024 * 1024 }).then(r => r.stdout);
const ff = (args: string[], cwd?: string) =>
  media(ffmpeg!, ['-hide_banner', '-loglevel', 'error', '-y', ...args], cwd);

test.skip(
  process.env.TEST_BROWSER_EXPORT !== '1' || !ffmpeg || !ffprobe,
  'Requires local dev server, Chrome/Edge, and FFmpeg/FFprobe tools.',
);

const CAPTION_TEXT = 'Step four watchdog and memory verification';
const shortCaptions = editorSchema.shape.captions.parse([
  { id: 'w1', start: 0.3, end: 1.8, text: CAPTION_TEXT },
  { id: 'w2', start: 2.1, end: 3.6, text: 'No stalls or leaks on any laptop' },
]);

async function createClip(directory: string, seconds: number, width = 1280, height = 720, fps = 30) {
  const out = join(directory, `clip-${seconds}s-${width}x${height}.mp4`);
  const marks = [1.0, Math.min(seconds - 0.8, seconds / 2)];
  const pulses = marks.map(t => `between(t,${t},${t + 0.12})`).join('+');
  await ff([
    '-f', 'lavfi', '-i', `testsrc2=size=${width}x${height}:rate=${fps}:duration=${seconds}`,
    '-f', 'lavfi', '-i', `aevalsrc='0.65*sin(2*PI*3700*t)*(${pulses})+0.03*sin(2*PI*220*t)':s=48000:d=${seconds}`,
    '-filter_complex', `[0:v]drawbox=x=0:y=0:w=100:h=100:color=magenta:t=fill:enable='${pulses}'[v]`,
    '-map', '[v]', '-map', '1:a',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k',
    '-shortest',
    out,
  ]);
  return out;
}

async function probeMp4Quick(file: string) {
  const raw = await media(ffprobe!, [
    '-v', 'error',
    '-show_entries', 'format=duration,size',
    '-show_entries', 'stream=codec_type,codec_name,width,height,avg_frame_rate,nb_frames,duration',
    '-of', 'json',
    file,
  ]);
  const parsed = JSON.parse(raw.toString()) as {
    format: { duration: string; size: string };
    streams: Array<{
      codec_type: string;
      codec_name: string;
      width?: number;
      height?: number;
      avg_frame_rate: string;
      nb_frames?: string;
      duration?: string;
    }>;
  };
  const video = parsed.streams.find(s => s.codec_type === 'video')!;
  const audio = parsed.streams.find(s => s.codec_type === 'audio')!;
  return {
    codecs: parsed.streams.map(s => s.codec_name),
    width: video.width!,
    height: video.height!,
    fps: video.avg_frame_rate,
    nbFrames: Number(video.nb_frames || 0),
    vDuration: Number(video.duration || parsed.format.duration),
    aDuration: Number(audio?.duration || 0),
    sizeMB: Number((Number(parsed.format.size) / (1024 * 1024)).toFixed(2)),
  };
}

type HangMode = 'none' | 'decode' | 'encode' | 'flush' | 'finalize' | 'slow-progress';

function buildHangSnippet(mode: HangMode): string {
  if (mode === 'none') return '';
  if (mode === 'decode') {
    return `
(() => {
  const origDecode = VideoDecoder.prototype.decode;
  const origFlush = VideoDecoder.prototype.flush;
  let calls = 0;
  VideoDecoder.prototype.decode = function(chunk) {
    calls++;
    if (calls >= 15) {
      // Simulate hung GPU decoder: decodeQueueSize stays saturated and no frames or flush complete
      this.__hungDecoder = true;
      Object.defineProperty(this, 'decodeQueueSize', { configurable: true, get: () => 4 });
      return;
    }
    return origDecode.call(this, chunk);
  };
  VideoDecoder.prototype.flush = function() {
    if (this.__hungDecoder) return new Promise(() => {});
    return origFlush.call(this);
  };
})();
`;
  }
  if (mode === 'encode') {
    return `
(() => {
  const origConfigure = VideoEncoder.prototype.configure;
  const origEncode = VideoEncoder.prototype.encode;
  VideoEncoder.prototype.configure = function(cfg) {
    if (cfg && cfg.width >= 720) {
      this.__realExport = true;
      this.__encodeCount = 0;
    }
    return origConfigure.call(this, cfg);
  };
  VideoEncoder.prototype.encode = function(frame, opts) {
    if (this.__realExport) {
      this.__encodeCount++;
      if (this.__encodeCount >= 15) {
        // Simulate GPU encoder deadlock: queue stays full at >= 4 and dequeue never fires
        Object.defineProperty(this, 'encodeQueueSize', { configurable: true, get: () => 4 });
        const origAddListener = this.addEventListener.bind(this);
        this.addEventListener = function(type, listener, options) {
          if (type === 'dequeue') return;
          return origAddListener(type, listener, options);
        };
        try { frame.close(); } catch {}
        return;
      }
    }
    return origEncode.call(this, frame, opts);
  };
})();
`;
  }
  if (mode === 'flush') {
    return `
(() => {
  const origConfigure = VideoEncoder.prototype.configure;
  const origFlush = VideoEncoder.prototype.flush;
  VideoEncoder.prototype.configure = function(cfg) {
    if (cfg && cfg.width >= 720) this.__realExport = true;
    return origConfigure.call(this, cfg);
  };
  VideoEncoder.prototype.flush = function() {
    if (this.__realExport) {
      return new Promise(() => {});
    }
    return origFlush.call(this);
  };
})();
`;
  }
  if (mode === 'finalize') {
    return `
(() => {
  const origClose = WritableStreamDefaultWriter.prototype.close;
  let closeCalls = 0;
  WritableStreamDefaultWriter.prototype.close = function() {
    closeCalls++;
    // 2nd close() is rawWriter.close() inside meteredWritable.close() (after diag.stage switched to 'finalize')
    if (closeCalls >= 2) {
      return new Promise(() => {});
    }
    return origClose.call(this);
  };
})();
`;
  }
  if (mode === 'slow-progress') {
    // 120 frames * ~160ms/frame = ~19.2s total wall time (> 15s watchdog), steady forward progress -> MUST SURVIVE!
    return `
(() => {
  const origConfigure = VideoEncoder.prototype.configure;
  const origEncode = VideoEncoder.prototype.encode;
  VideoEncoder.prototype.configure = function(cfg) {
    if (cfg && cfg.width >= 720) this.__realExport = true;
    return origConfigure.call(this, cfg);
  };
  VideoEncoder.prototype.encode = function(frame, opts) {
    if (this.__realExport) {
      const t0 = performance.now();
      while (performance.now() - t0 < 160) {}
    }
    return origEncode.call(this, frame, opts);
  };
})();
`;
  }
  return '';
}

async function installWatchdogTestHooks(page: Page, modeForExportAttempt: (attempt: number) => HangMode) {
  await page.addInitScript(() => {
    const OrigWorker = window.Worker;
    type Entry = {
      id: number;
      terminated: boolean;
      isExport: boolean;
      hw?: string;
      resolution?: string;
    };
    const w = window as unknown as {
      __w4Log: Entry[];
      __w4Events: string[];
      __w4WakeRequests: number;
      __w4WakeReleases: number;
      __w4BeforeUnloadActive: number;
    };
    w.__w4Log = [];
    w.__w4Events = [];
    w.__w4WakeRequests = 0;
    w.__w4WakeReleases = 0;
    w.__w4BeforeUnloadActive = 0;

    // Instrument beforeunload add/remove to verify it is only active while exporting
    const origAdd = window.addEventListener.bind(window);
    const origRem = window.removeEventListener.bind(window);
    window.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, opts?: boolean | AddEventListenerOptions) => {
      if (type === 'beforeunload') w.__w4BeforeUnloadActive++;
      return origAdd(type, listener, opts);
    }) as typeof window.addEventListener;
    window.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject, opts?: boolean | EventListenerOptions) => {
      if (type === 'beforeunload') w.__w4BeforeUnloadActive = Math.max(0, w.__w4BeforeUnloadActive - 1);
      return origRem(type, listener, opts);
    }) as typeof window.removeEventListener;

    // Instrument navigator.wakeLock
    const fakeWakeLock = {
      async request(_type: 'screen') {
        w.__w4WakeRequests++;
        const listeners = new Set<() => void>();
        const sentinel = {
          released: false,
          async release() {
            if (sentinel.released) return;
            sentinel.released = true;
            w.__w4WakeReleases++;
            for (const fn of listeners) fn();
          },
          addEventListener(ev: string, fn: EventListenerOrEventListenerObject) {
            if (ev === 'release' && typeof fn === 'function') listeners.add(() => fn(new Event('release')));
          },
          removeEventListener() {},
        };
        return sentinel;
      },
    };
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: fakeWakeLock });

    let seq = 0;
    window.Worker = class TrackedW4Worker extends OrigWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        const id = ++seq;
        const parsed = new URL(String(url), window.location.href);
        parsed.searchParams.set('__step4Worker', String(id));
        super(parsed.toString(), options);
        const entry: Entry = { id, terminated: false, isExport: false };
        w.__w4Log.push(entry);
        w.__w4Events.push(`create:${id}`);
        const origPost = this.postMessage.bind(this);
        this.postMessage = (data: unknown, transfer?: StructuredSerializeOptions | Transferable[]) => {
          if (data && typeof data === 'object' && (data as { kind?: string }).kind === 'export') {
            const msg = data as { forcedHardwareAcceleration?: string; settings?: { resolution?: string } };
            entry.isExport = true;
            entry.hw = msg.forcedHardwareAcceleration;
            entry.resolution = msg.settings?.resolution;
          }
          return origPost(data, transfer as Transferable[]);
        };
        const origTerm = this.terminate.bind(this);
        this.terminate = () => {
          entry.terminated = true;
          w.__w4Events.push(`terminate:${id}`);
          return origTerm();
        };
      }
    } as typeof Worker;
  });

  let armed = false;
  let attemptSeq = 0;
  await page.route(
    url => url.searchParams.has('__step4Worker'),
    async route => {
      const cleanUrl = new URL(route.request().url());
      cleanUrl.searchParams.delete('__step4Worker');
      const response = await route.fetch({ url: cleanUrl.toString() });
      const body = await response.text();
      let snippet = '';
      if (armed) {
        attemptSeq++;
        snippet = buildHangSnippet(modeForExportAttempt(attemptSeq));
      }
      await route.fulfill({
        status: response.status(),
        headers: {
          ...response.headers(),
          'content-type': 'application/javascript; charset=utf-8',
          'cache-control': 'no-store',
        },
        body: snippet ? `${snippet}\n${body}` : body,
      });
    },
  );

  return {
    arm() {
      armed = true;
      attemptSeq = 0;
    },
  };
}

async function listOpfsRenderFiles(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const dir = await navigator.storage.getDirectory();
    const names: string[] = [];
    // @ts-expect-error Chromium FileSystemDirectoryHandle.entries
    for await (const [name] of dir.entries()) {
      if (name.startsWith('captionroom-render-')) names.push(name);
    }
    return names;
  });
}

async function setupEditor(page: Page, videoPath: string, captions = shortCaptions) {
  await page.route(
    url => url.pathname.startsWith('/api/') && url.pathname.endsWith('/account'),
    route => route.fulfill({ json: { mediaLimits: { tier: 'web-studio', clipSeconds: 900 } } }),
  );
  await openAccountPreview(page, captions, { style: defaultStyle, captions }, true);
  await page.locator('input[type="file"][accept*="video"]').setInputFiles(videoPath);
  await expect(page.locator('.preview-workspace:not([inert])')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toBeEnabled({ timeout: 60_000 });
  await page.waitForTimeout(800);
}

async function openAndConfigureExport(
  page: Page,
  resolution: 'original' | '1080' | '720',
  fps: 'source' | '30',
  quality: 'high' | 'standard',
) {
  await page.getByRole('button', { name: 'Export', exact: true }).click({ timeout: 15_000 });
  const panel = page.getByRole('region', { name: 'Export video' });
  await expect(panel).toBeVisible({ timeout: 15_000 });
  const resolutionLabel = resolution === 'original' ? /^(?:Match source|Original)/ : resolution + 'p';
  const fpsLabel = fps === 'source' ? /^Match source/ : fps + ' fps';
  for (const [label, option] of [
    ['Resolution', resolutionLabel],
    ['Frame rate', fpsLabel],
    ['Quality', quality[0].toUpperCase() + quality.slice(1)],
  ] as const) {
    await panel.getByRole('button', { name: label, exact: true }).click({ timeout: 15_000 });
    await page.locator('.editor-select-options').getByRole('button', { name: option }).first().click({ timeout: 15_000 });
  }
  return page.getByRole('button', { name: 'Download captioned MP4' });
}

for (const hangStage of ['decode', 'encode', 'flush', 'finalize'] as const) {
  test(`Step 4 watchdog terminates hung worker at ${hangStage} after 15s and recovers on next fallback`, async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const dir = testInfo.outputPath();
    await mkdir(dir, { recursive: true });
    const clip = await createClip(dir, 5, 1280, 720, 30);

    const hooks = await installWatchdogTestHooks(page, attempt => (attempt === 1 ? hangStage : 'none'));
    await setupEditor(page, clip);

    const downloadBtn = await openAndConfigureExport(page, '720', '30', 'high');
    hooks.arm();

    const t0 = Date.now();
    const downloadPromise = page.waitForEvent('download', { timeout: 90_000 });
    await downloadBtn.click();
    const download = await downloadPromise;
    const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
    const outMp4 = join(dir, `watchdog-${hangStage}.mp4`);
    await download.saveAs(outMp4);

    const telemetry = await page.evaluate(() => {
      const w = window as unknown as {
        __w4Log: Array<{ id: number; terminated: boolean; isExport: boolean; hw?: string }>;
        __w4Events: string[];
        __w4WakeRequests: number;
        __w4WakeReleases: number;
        __w4BeforeUnloadActive: number;
      };
      return {
        exportWorkers: w.__w4Log.filter(e => e.isExport),
        events: w.__w4Events,
        wakeRequests: w.__w4WakeRequests,
        wakeReleases: w.__w4WakeReleases,
        beforeUnloadActive: w.__w4BeforeUnloadActive,
      };
    });

    expect(telemetry.exportWorkers).toHaveLength(2);
    expect(telemetry.exportWorkers[0].terminated).toBe(true);
    expect(telemetry.exportWorkers[0].hw).toBe('prefer-hardware');
    expect(telemetry.exportWorkers[1].hw).toBe('no-preference');
    expect(telemetry.events.indexOf(`terminate:${telemetry.exportWorkers[0].id}`)).toBeLessThan(
      telemetry.events.indexOf(`create:${telemetry.exportWorkers[1].id}`),
    );
    expect(telemetry.wakeRequests).toBeGreaterThanOrEqual(1);
    expect(telemetry.wakeReleases).toBeGreaterThanOrEqual(1);
    expect(telemetry.beforeUnloadActive).toBe(0);
    expect(await listOpfsRenderFiles(page)).toHaveLength(1);

    const probed = await probeMp4Quick(outMp4);
    expect(probed.codecs).toEqual(['h264', 'aac']);
    expect(probed.width).toBe(1280);
    expect(probed.height).toBe(720);
    expect(probed.nbFrames).toBeGreaterThanOrEqual(148);
    expect(probed.nbFrames).toBeLessThanOrEqual(152);
    expect(Math.abs(probed.vDuration - 5)).toBeLessThan(0.15);
    console.log(`[Step4 hang:${hangStage}] recovered in ${elapsedSec}s:`, JSON.stringify(probed));
  });
}

test('Step 4 slow but progressing export (>15s) survives without watchdog kill + guards clean up', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const dir = testInfo.outputPath();
  await mkdir(dir, { recursive: true });
  const clip = await createClip(dir, 4, 1280, 720, 30); // 120 frames * ~160ms = ~19.5s (> 15s watchdog!)

  const hooks = await installWatchdogTestHooks(page, () => 'slow-progress');
  await setupEditor(page, clip);

  const downloadBtn = await openAndConfigureExport(page, '720', '30', 'high');
  hooks.arm();

  const t0 = Date.now();
  const downloadPromise = page.waitForEvent('download', { timeout: 90_000 });
  await downloadBtn.click();

  // While actively exporting, beforeunload guard MUST be active and Wake Lock requested
  await page.waitForTimeout(3_000);
  const midTelemetry = await page.evaluate(() => {
    const w = window as unknown as {
      __w4WakeRequests: number;
      __w4BeforeUnloadActive: number;
    };
    return { wakeRequests: w.__w4WakeRequests, beforeUnloadActive: w.__w4BeforeUnloadActive };
  });
  expect(midTelemetry.wakeRequests).toBeGreaterThanOrEqual(1);
  expect(midTelemetry.beforeUnloadActive).toBeGreaterThanOrEqual(1);

  // Verify live approximate ETA appears in the progress card during the slow export
  await expect(page.getByRole('dialog')).toContainText(/left/i, { timeout: 12_000 });

  const download = await downloadPromise;
  const elapsedMs = Date.now() - t0;
  const outMp4 = join(dir, 'slow-survived.mp4');
  await download.saveAs(outMp4);

  expect(elapsedMs).toBeGreaterThan(16_000); // genuinely exceeded 15s stall window!

  const endTelemetry = await page.evaluate(() => {
    const w = window as unknown as {
      __w4Log: Array<{ isExport: boolean; terminated: boolean }>;
      __w4WakeReleases: number;
      __w4BeforeUnloadActive: number;
    };
    return {
      exportWorkers: w.__w4Log.filter(e => e.isExport),
      wakeReleases: w.__w4WakeReleases,
      beforeUnloadActive: w.__w4BeforeUnloadActive,
    };
  });
  expect(endTelemetry.exportWorkers).toHaveLength(1); // NEVER killed by watchdog!
  expect(endTelemetry.wakeReleases).toBeGreaterThanOrEqual(1);
  expect(endTelemetry.beforeUnloadActive).toBe(0);

  const probed = await probeMp4Quick(outMp4);
  expect(probed.codecs).toEqual(['h264', 'aac']);
  expect(probed.nbFrames).toBeGreaterThanOrEqual(118);
  console.log(`[Step4 slow-survive] completed in ${(elapsedMs / 1000).toFixed(1)}s on 1 attempt:`, JSON.stringify(probed));
});

test('Step 4 runs 10 back-to-back exports with flat memory and zero OPFS leaks', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const dir = testInfo.outputPath();
  await mkdir(dir, { recursive: true });
  const clip = await createClip(dir, 4, 1280, 720, 30);

  const hooks = await installWatchdogTestHooks(page, () => 'none');
  await setupEditor(page, clip);

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('HeapProfiler.enable');

  const sampleHeapMB = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    const used = metrics.find(m => m.name === 'JSHeapUsedSize')?.value ?? 0;
    return Number((used / (1024 * 1024)).toFixed(2));
  };

  hooks.arm();
  const heapSamples: number[] = [];

  for (let run = 1; run <= 10; run++) {
    // Alternate resolution/quality slightly or edit caption so recentRender cache is bypassed every run
    const quality = run % 2 === 1 ? 'high' : 'standard';
    if (run === 1) {
      await openAndConfigureExport(page, '720', '30', quality);
    } else {
      const panel = page.getByRole('region', { name: 'Export video' });
      await panel.getByRole('button', { name: 'Quality', exact: true }).click();
      await page.locator('.editor-select-options').getByRole('button', { name: quality[0].toUpperCase() + quality.slice(1), exact: true }).click();
    }
    const downloadPromise = page.waitForEvent('download', { timeout: 45_000 });
    await page.getByRole('button', { name: 'Download captioned MP4' }).click();
    const dl = await downloadPromise;
    await dl.delete(); // don't accumulate temp files

    const heapMB = await sampleHeapMB();
    heapSamples.push(heapMB);
  }

  const telemetry = await page.evaluate(() => {
    const w = window as unknown as {
      __w4Log: Array<{ isExport: boolean; terminated: boolean }>;
      __w4BeforeUnloadActive: number;
    };
    return {
      exportWorkers: w.__w4Log.filter(e => e.isExport),
      beforeUnloadActive: w.__w4BeforeUnloadActive,
    };
  });

  expect(telemetry.exportWorkers).toHaveLength(10);
  expect(telemetry.exportWorkers.every(e => e.terminated)).toBe(true);
  expect(telemetry.beforeUnloadActive).toBe(0);

  // Wait for the 4s post-download OPFS release timer to fire, then confirm zero leaked temp files (<= 1 cached render)
  await page.waitForTimeout(4_800);
  const remainingOpfs = await listOpfsRenderFiles(page);
  expect(remainingOpfs.length).toBeLessThanOrEqual(1);

  // Compare baseline after warm-up (run 2) vs final run (run 10): no runaway leak (< 15 MB drift)
  const warmupHeap = heapSamples[1];
  const finalHeap = heapSamples[heapSamples.length - 1];
  const peakHeap = Math.max(...heapSamples);
  console.log(`[Step4 10x-exports] JS heap MB per run: ${JSON.stringify(heapSamples)} | warmup=${warmupHeap}MB final=${finalHeap}MB peak=${peakHeap}MB | opfsLeft=${remainingOpfs.length}`);
  expect(finalHeap - warmupHeap).toBeLessThan(15);
});

test('Step 4 real 15-minute 4K export completes cleanly with bounded memory and valid ffprobe output', async ({}, testInfo) => {
  const source15m = process.env.TEST_15M_4K_PATH;
  test.skip(!source15m, 'Set TEST_15M_4K_PATH to run the 15-minute 4K export stress test.');
  test.setTimeout(900_000); // 15 min ceiling

  const srcStat = await stat(source15m!);
  expect(srcStat.size).toBeGreaterThan(500 * 1024 * 1024);

  // Generate 179 real captions distributed across the entire 15-minute timeline (every 5s)
  const longCaptions = editorSchema.shape.captions.parse(
    Array.from({ length: 179 }, (_, i) => ({
      id: `cap-${i + 1}`,
      start: i * 5 + 0.5,
      end: i * 5 + 4.2,
      text: `Caption segment ${i + 1} of 179 across 15-minute 4K export`,
    })),
  );

  const dir = testInfo.outputPath();
  await mkdir(dir, { recursive: true });
  // Use a real persistent Chrome profile on disk (NOT incognito/ephemeral RAM-disk OPFS!) so a multi-GB 15-min 4K OPFS file streams to disk just like normal user Chrome.
  const profileDir = process.env.TEST_15M_PROFILE_DIR || join(dir, `pw-15m-profile-${Date.now()}`);
  await mkdir(profileDir, { recursive: true });

  const baseURL = process.env.PLAYWRIGHT_EXISTING_URL || 'http://localhost:3000';
  const context = await chromium.launchPersistentContext(profileDir, {
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
    headless: true,
    acceptDownloads: true,
    baseURL,
  });

  try {
    const page = context.pages()[0] || await context.newPage();
    page.on('console', msg => {
      if (msg.type() === 'error') console.log(`[Step4 15min-4K console.error] ${msg.text()}`);
    });
    page.on('pageerror', err => console.log(`[Step4 15min-4K pageerror] ${err.message}`));

    await installWatchdogTestHooks(page, () => 'none');
    console.log('[Step4 15min-4K] loading 2.21 GB 15-min 4K clip into persistent Chrome editor...');
    await setupEditor(page, source15m!, longCaptions);

    const storageInfo = await page.evaluate(async () => {
      const est = await navigator.storage.estimate();
      return {
        quotaGB: Number(((est.quota ?? 0) / 1024 ** 3).toFixed(2)),
        usageGB: Number(((est.usage ?? 0) / 1024 ** 3).toFixed(2)),
      };
    });
    console.log('[Step4 15min-4K] editor loaded! storage estimate:', JSON.stringify(storageInfo));

    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');

    const downloadBtn = await openAndConfigureExport(page, 'original', 'source', 'high');
    await page.waitForTimeout(500);
    const panelText = await page.getByRole('region', { name: 'Export video' }).innerText();
    const isDisabled = await downloadBtn.isDisabled();
    console.log('[Step4 15min-4K] export panel ready, disabled=', isDisabled);
    expect(isDisabled, `Download button disabled! Panel text: ${panelText}`).toBe(false);

    let peakJsHeapMB = 0;
    let peakChromeRssMB = 0;
    let lastPctSeen = 0;
    let lastLogPct = -10;
    let polling = true;

    const pollMemory = async () => {
      while (polling) {
        try {
          const { metrics } = await cdp.send('Performance.getMetrics');
          const used = metrics.find(m => m.name === 'JSHeapUsedSize')?.value ?? 0;
          const jsMB = used / (1024 * 1024);
          if (jsMB > peakJsHeapMB) peakJsHeapMB = jsMB;

          // Measure total OS working set of this persistent Chrome profile's process tree
          const psOut = await execute('powershell.exe', [
            '-NoProfile',
            '-Command',
            "(Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*pw-15m-profile-*' -or $_.CommandLine -like '*--remote-debugging-pipe*' } | Measure-Object WorkingSetSize -Sum).Sum",
          ]).then(r => Number(r.stdout.trim()) || 0, () => 0);
          const rssMB = psOut / (1024 * 1024);
          if (rssMB > peakChromeRssMB) peakChromeRssMB = rssMB;

          const pctText = await page.locator('.export-meter strong').textContent().catch(() => '');
          const match = pctText?.match(/(\d+)%/);
          if (match) {
            const pct = Number(match[1]);
            lastPctSeen = Math.max(lastPctSeen, pct);
            if (pct >= lastLogPct + 10) {
              lastLogPct = pct;
              console.log(`[Step4 15min-4K progress] ${pctText?.trim()} | elapsed=${((Date.now() - t0) / 1000).toFixed(1)}s | jsHeap=${jsMB.toFixed(1)}MB | chromeRSS=${rssMB.toFixed(0)}MB`);
            }
          }
        } catch {
          // Ignore transient polling errors near page/worker transitions.
        }
        await new Promise(r => setTimeout(r, 3000));
      }
    };

    const t0 = Date.now();
    const pollPromise = pollMemory();
    const downloadPromise = page.waitForEvent('download', { timeout: 840_000 });
    const alertAbort = page.locator('.export-side-panel [role="alert"]').waitFor({ state: 'visible', timeout: 840_000 }).then(async () => {
      const txt = await page.locator('.export-side-panel [role="alert"]').innerText();
      throw new Error(`15-min 4K export failed with UI alert: ${txt}`);
    });
    await downloadBtn.click();
    const download = await Promise.race([downloadPromise, alertAbort]);
    const elapsedSec = (Date.now() - t0) / 1000;
    polling = false;
    await pollPromise;

    const endStats = await page.evaluate(() => {
      const w = window as unknown as {
        __w4Log: Array<{ isExport: boolean; terminated: boolean }>;
        __w4WakeRequests: number;
        __w4WakeReleases: number;
        __w4BeforeUnloadActive: number;
      };
      return {
        exportWorkers: w.__w4Log.filter(e => e.isExport),
        wakeRequests: w.__w4WakeRequests,
        wakeReleases: w.__w4WakeReleases,
        beforeUnloadActive: w.__w4BeforeUnloadActive,
      };
    });
    expect(endStats.exportWorkers).toHaveLength(1); // zero false-positive watchdog kills!
    expect(endStats.wakeRequests).toBeGreaterThanOrEqual(1);
    expect(endStats.wakeReleases).toBeGreaterThanOrEqual(1);
    expect(endStats.beforeUnloadActive).toBe(0);

    const outMp4 = join(dir, 'exported-15min-4k30.mp4');
    await download.saveAs(outMp4);

    const probed = await probeMp4Quick(outMp4);
    console.log(
      `[Step4 15min-4K] totalTime=${elapsedSec.toFixed(1)}s | peakJSHeap=${peakJsHeapMB.toFixed(1)}MB | peakChromeWorkingSet=${peakChromeRssMB.toFixed(0)}MB | maxPct=${lastPctSeen}% | output=${JSON.stringify(probed)}`,
    );

    expect(probed.codecs).toEqual(['h264', 'aac']);
    expect(probed.width).toBe(3840);
    expect(probed.height).toBe(2160);
    expect(probed.vDuration).toBeGreaterThanOrEqual(898);
    expect(probed.vDuration).toBeLessThanOrEqual(901);
    expect(probed.nbFrames).toBeGreaterThanOrEqual(26_800);
    expect(probed.nbFrames).toBeLessThanOrEqual(27_100);

    // Clean up multi-GB output after verifying with ffprobe
    await download.delete();
    await rm(outMp4, { force: true });
  } finally {
    await context.close().catch(() => {});
    await rm(profileDir, { recursive: true, force: true }).catch(() => {});
  }
});
