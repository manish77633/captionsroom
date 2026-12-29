import { execFile } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { expect, test, type Page } from '@playwright/test';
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

const SECRET_CAPTION = 'Step three fallback verification caption';
const testCaptions = editorSchema.shape.captions.parse([
  { id: 'c1', start: 0.4, end: 2.6, text: SECRET_CAPTION },
  { id: 'c2', start: 3.0, end: 5.4, text: 'Audio and video stay locked in sync' },
]);

const MARKS = [1.0, 3.0, 5.0];
const CLIP_SECONDS = 6;
const CLIP_FPS = 30;

async function createAvSyncFixture(directory: string, width = 1920, height = 1080) {
  const out = join(directory, `sync-${width}x${height}.mp4`);
  const pulses = MARKS.map(t => `between(t,${t},${t + 0.12})`).join('+');
  await ff([
    '-f', 'lavfi', '-i', `testsrc2=size=${width}x${height}:rate=${CLIP_FPS}:duration=${CLIP_SECONDS}`,
    '-f', 'lavfi', '-i', `aevalsrc='0.7*sin(2*PI*3700*t)*(${pulses})+0.04*sin(2*PI*220*t)':s=48000:d=${CLIP_SECONDS}`,
    '-filter_complex', `[0:v]drawbox=x=0:y=0:w=120:h=120:color=magenta:t=fill:enable='${pulses}'[v]`,
    '-map', '[v]', '-map', '1:a',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k',
    '-shortest',
    out,
  ]);
  return out;
}

async function inspectMp4WithFfprobe(file: string, expectedWidth: number, expectedHeight: number, expectedFps = CLIP_FPS) {
  const probe = async (args: string[]) =>
    JSON.parse((await media(ffprobe!, ['-v', 'error', ...args, '-of', 'json', file])).toString());
  const [info, frames, pixels, pcm] = await Promise.all([
    probe(['-show_streams', '-show_format']),
    probe(['-select_streams', 'v', '-show_frames', '-show_entries', 'frame=best_effort_timestamp_time']),
    ff(['-i', file, '-an', '-vf', 'crop=20:20:20:20,scale=1:1,format=rgb24', '-fps_mode', 'passthrough', '-f', 'rawvideo', 'pipe:1']),
    ff(['-i', file, '-vn', '-af', 'aresample=48000:async=1:first_pts=0,bandpass=f=3700:width_type=h:w=200',
      '-ac', '1', '-ar', '48000', '-f', 's16le', 'pipe:1']),
  ]);

  const streams = info.streams as Array<{
    codec_type: string;
    codec_name: string;
    duration: string;
    width?: number;
    height?: number;
    avg_frame_rate: string;
    nb_frames?: string;
  }>;
  expect(streams.map(s => s.codec_name)).toEqual(['h264', 'aac']);

  const vStream = streams.find(s => s.codec_type === 'video')!;
  const aStream = streams.find(s => s.codec_type === 'audio')!;
  expect(vStream.width).toBe(expectedWidth);
  expect(vStream.height).toBe(expectedHeight);

  const frameCount = frames.frames.length;
  expect(pixels.length / 3).toBe(frameCount);
  expect(frameCount).toBeGreaterThanOrEqual(CLIP_SECONDS * expectedFps - 2);
  expect(frameCount).toBeLessThanOrEqual(CLIP_SECONDS * expectedFps + 2);

  const vDuration = Number(vStream.duration);
  const aDuration = Number(aStream.duration);
  expect(Math.abs(vDuration - CLIP_SECONDS)).toBeLessThan(0.15);
  expect(Math.abs(aDuration - CLIP_SECONDS)).toBeLessThan(0.2);

  const videoTimes = frames.frames.flatMap(
    (frame: { best_effort_timestamp_time: string }, i: number) =>
      pixels[i * 3] > 180 && pixels[i * 3 + 1] < 55 && pixels[i * 3 + 2] > 160
        ? [Number(frame.best_effort_timestamp_time)]
        : [],
  );
  const timing = MARKS.map(mark => {
    const video = videoTimes.find((t: number) => Math.abs(t - mark) < 0.12);
    let audio: number | undefined;
    for (let sample = Math.floor((mark - 0.1) * 48000); sample < Math.floor((mark + 0.15) * 48000); sample += 48) {
      if (sample < 0 || (sample + 48) * 2 > pcm.length) continue;
      let power = 0;
      for (let i = sample; i < sample + 48; i++) power += (pcm.readInt16LE(i * 2) / 32768) ** 2;
      if (power / 48 > 0.02) {
        audio = sample / 48000;
        break;
      }
    }
    expect(video, `visual marker at ${mark}s`).toBeDefined();
    expect(audio, `audio marker at ${mark}s`).toBeDefined();
    const skewMs = Math.round((audio! - video!) * 1000);
    expect(Math.abs(skewMs), `A/V sync skew at ${mark}s`).toBeLessThanOrEqual(50);
    return { mark, video: video!, audio: audio!, skewMs };
  });

  return {
    width: vStream.width!,
    height: vStream.height!,
    frameCount,
    vDuration,
    aDuration,
    fps: vStream.avg_frame_rate,
    timing,
  };
}

type FailureMode = 'none' | 'start' | 'mid-export' | 'flush' | 'finalize' | 'quota' | 'unreadable' | 'slow-for-cancel';

function buildFailureInjectionSnippet(mode: FailureMode): string {
  if (mode === 'none') return '';
  if (mode === 'start') {
    return `
(() => {
  const origConfigure = VideoEncoder.prototype.configure;
  VideoEncoder.prototype.configure = function(cfg) {
    if (cfg && cfg.width >= 720) {
      throw new DOMException('Injected GPU configure failure at start', 'EncodingError');
    }
    return origConfigure.call(this, cfg);
  };
})();
`;
  }
  if (mode === 'mid-export') {
    return `
(() => {
  const origConfigure = VideoEncoder.prototype.configure;
  const origEncode = VideoEncoder.prototype.encode;
  VideoEncoder.prototype.configure = function(cfg) {
    if (cfg && cfg.width >= 720) {
      this.__injectMidExport = true;
      this.__injectFrameCount = 0;
    }
    return origConfigure.call(this, cfg);
  };
  VideoEncoder.prototype.encode = function(frame, opts) {
    if (this.__injectMidExport) {
      this.__injectFrameCount++;
      if (this.__injectFrameCount === 30) {
        try { frame.close(); } catch {}
        throw new DOMException('Injected mid-export GPU encode failure at frame 30', 'EncodingError');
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
    if (cfg && cfg.width >= 720) {
      this.__injectFlushFail = true;
    }
    return origConfigure.call(this, cfg);
  };
  VideoEncoder.prototype.flush = function() {
    if (this.__injectFlushFail) {
      return Promise.reject(new DOMException('Injected encoder flush failure', 'EncodingError'));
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
  let tripped = false;
  WritableStreamDefaultWriter.prototype.close = async function() {
    await origClose.call(this);
    if (!tripped) {
      tripped = true;
      throw new DOMException('Injected MP4 finalize I/O failure', 'OperationError');
    }
  };
})();
`;
  }
  if (mode === 'quota') {
    return `
(() => {
  const origWrite = WritableStreamDefaultWriter.prototype.write;
  let writes = 0;
  WritableStreamDefaultWriter.prototype.write = async function(data) {
    writes++;
    if (writes >= 1) {
      throw new DOMException('Injected disk quota exceeded', 'QuotaExceededError');
    }
    return origWrite.call(this, data);
  };
})();
`;
  }
  if (mode === 'unreadable') {
    return `
(() => {
  const garbage = new Uint8Array(128).fill(0x58);
  Blob.prototype.arrayBuffer = async function() { return garbage.buffer.slice(0); };
  Blob.prototype.bytes = async function() { return garbage.slice(0); };
  Blob.prototype.slice = function() { return new Blob([garbage]); };
})();
`;
  }
  if (mode === 'slow-for-cancel') {
    return `
(() => {
  const origEncode = VideoEncoder.prototype.encode;
  VideoEncoder.prototype.encode = function(frame, opts) {
    const start = performance.now();
    while (performance.now() - start < 18) {}
    return origEncode.call(this, frame, opts);
  };
})();
`;
  }
  return '';
}

async function installWorkerTrackerAndFaults(
  page: Page,
  faultForExportAttempt: (attempt: number) => FailureMode,
) {
  await page.addInitScript(() => {
    const OrigWorker = window.Worker;
    type LogEntry = {
      id: number;
      terminated: boolean;
      isExport: boolean;
      messages: Array<{
        kind: string;
        hw?: string;
        resolution?: string;
        fps?: string;
        quality?: string;
        disableVideoPassthrough?: boolean;
      }>;
    };
    const w = window as unknown as {
      __workerLog: LogEntry[];
      __workerEvents: string[];
      __copiedText?: string;
    };
    w.__workerLog = [];
    w.__workerEvents = [];
    w.__copiedText = undefined;

    // Capture clipboard writes reliably in headless Chrome
    if (navigator.clipboard) {
      const origWrite = navigator.clipboard.writeText?.bind(navigator.clipboard);
      Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true,
        value: async (text: string) => {
          w.__copiedText = text;
          if (origWrite) {
            try { await origWrite(text); } catch { /* ignore headless clipboard permission */ }
          }
        },
      });
    }

    let seq = 0;
    window.Worker = class TrackedWorker extends OrigWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        const id = ++seq;
        const parsed = new URL(String(url), window.location.href);
        parsed.searchParams.set('__step3Worker', String(id));
        super(parsed.toString(), options);
        const entry: LogEntry = { id, terminated: false, isExport: false, messages: [] };
        w.__workerLog.push(entry);
        w.__workerEvents.push(`create:${id}`);
        const origPost = this.postMessage.bind(this);
        this.postMessage = (data: unknown, transfer?: StructuredSerializeOptions | Transferable[]) => {
          if (data && typeof data === 'object' && 'kind' in data) {
            const msg = data as {
              kind: string;
              forcedHardwareAcceleration?: string;
              disableVideoPassthrough?: boolean;
              settings?: { resolution?: string; fps?: string; quality?: string };
            };
            if (msg.kind === 'export') {
              entry.isExport = true;
              entry.messages.push({
                kind: msg.kind,
                hw: msg.forcedHardwareAcceleration,
                resolution: msg.settings?.resolution,
                fps: msg.settings?.fps,
                quality: msg.settings?.quality,
                disableVideoPassthrough: msg.disableVideoPassthrough,
              });
            }
          }
          return origPost(data, transfer as Transferable[]);
        };
        const origTerm = this.terminate.bind(this);
        this.terminate = () => {
          entry.terminated = true;
          w.__workerEvents.push(`terminate:${id}`);
          return origTerm();
        };
      }
    } as typeof Worker;
  });

  // Track which worker script fetches are export workers (skip proxy/benchmark/etc. by checking if export button was clicked)
  let exportActive = false;
  let exportAttemptSeq = 0;
  await page.route(
    url => url.searchParams.has('__step3Worker'),
    async route => {
      const reqUrl = new URL(route.request().url());
      reqUrl.searchParams.delete('__step3Worker');
      const response = await route.fetch({ url: reqUrl.toString() });
      const body = await response.text();
      let snippet = '';
      if (exportActive) {
        exportAttemptSeq++;
        const mode = faultForExportAttempt(exportAttemptSeq);
        snippet = buildFailureInjectionSnippet(mode);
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
    armExportFaults() {
      exportActive = true;
      exportAttemptSeq = 0;
    },
    getAttemptSeq() {
      return exportAttemptSeq;
    },
  };
}

async function listOpfsRenderFiles(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const dir = await navigator.storage.getDirectory();
    const names: string[] = [];
    // @ts-expect-error FileSystemDirectoryHandle.entries is supported in Chromium
    for await (const [name] of dir.entries()) {
      if (name.startsWith('captionroom-render-')) names.push(name);
    }
    return names;
  });
}

async function readWorkerTelemetry(page: Page) {
  return page.evaluate(() => {
    const w = window as unknown as {
      __workerLog: Array<{
        id: number;
        terminated: boolean;
        isExport: boolean;
        messages: Array<{
          kind: string;
          hw?: string;
          resolution?: string;
          fps?: string;
          quality?: string;
          disableVideoPassthrough?: boolean;
        }>;
      }>;
      __workerEvents: string[];
      __copiedText?: string;
    };
    const exportWorkers = w.__workerLog.filter(e => e.isExport);
    return { exportWorkers, events: w.__workerEvents, copiedText: w.__copiedText };
  });
}

async function setupEditorWithClip(page: Page, videoPath: string) {
  await page.route(
    url => url.pathname.startsWith('/api/') && url.pathname.endsWith('/account'),
    route => route.fulfill({ json: { mediaLimits: { tier: 'web-studio', clipSeconds: 900 } } }),
  );
  await openAccountPreview(page, testCaptions, { style: defaultStyle, captions: testCaptions }, true);

  // Import local video file
  await page.locator('input[type="file"][accept*="video"]').setInputFiles(videoPath);
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toBeEnabled({ timeout: 30_000 });
  // Wait briefly so any background proxy worker isn't competing before we arm export faults
  await page.waitForTimeout(800);
}

async function selectExportOptions(page: Page, resolution: '1080' | '720' | 'original', fps: '30' | 'source', quality: 'high' | 'standard') {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Export video' });
  const resolutionLabel = resolution === 'original' ? /^Match source/ : resolution + 'p';
  const fpsLabel = fps === 'source' ? /^Match source/ : fps + ' fps';
  for (const [label, option] of [
    ['Resolution', resolutionLabel],
    ['Frame rate', fpsLabel],
    ['Quality', quality[0].toUpperCase() + quality.slice(1)],
  ] as const) {
    await panel.getByRole('button', { name: label, exact: true }).click();
    await page.locator('.editor-select-options').getByRole('button', { name: option, exact: true }).click();
  }
  return page.getByRole('button', { name: 'Download captioned MP4' });
}

for (const stage of ['start', 'mid-export', 'flush', 'finalize'] as const) {
  test(`Step 3 fallback recovers from injected ${stage} failure with valid ffprobe A/V sync`, async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const dir = testInfo.outputPath();
    await mkdir(dir, { recursive: true });
    const clip = await createAvSyncFixture(dir, 1920, 1080);

    const faults = await installWorkerTrackerAndFaults(page, attempt => (attempt === 1 ? stage : 'none'));
    await setupEditorWithClip(page, clip);

    const downloadBtn = await selectExportOptions(page, '1080', '30', 'high');
    faults.armExportFaults();

    const downloadPromise = page.waitForEvent('download', { timeout: 90_000 });
    await downloadBtn.click();
    const download = await downloadPromise;
    const outMp4 = join(dir, `recovered-${stage}.mp4`);
    await download.saveAs(outMp4);

    // Verify worker 1 terminated before worker 2 started, exact hardwareAcceleration progression
    const { exportWorkers, events } = await readWorkerTelemetry(page);
    expect(exportWorkers).toHaveLength(2);
    expect(exportWorkers[0].terminated).toBe(true);
    expect(exportWorkers[0].messages[0]?.hw).toBe('prefer-hardware');
    expect(exportWorkers[1].messages[0]?.hw).toBe('no-preference');
    expect(exportWorkers[1].messages[0]?.disableVideoPassthrough).toBe(true);
    expect(events.indexOf(`terminate:${exportWorkers[0].id}`)).toBeLessThan(
      events.indexOf(`create:${exportWorkers[1].id}`),
    );

    // Partial OPFS file from attempt 1 deleted -> only the single completed reusable MP4 remains
    const opfsFiles = await listOpfsRenderFiles(page);
    expect(opfsFiles).toHaveLength(1);

    // Verify MP4 duration, exact frame count, codecs, dimensions, and A/V sync via ffprobe
    const probed = await inspectMp4WithFfprobe(outMp4, 1920, 1080, CLIP_FPS);
    console.log(`[Step3 ${stage}] recovered in 2 attempts:`, JSON.stringify(probed));

    // Verify captions preserved
    await expect(page.getByText(SECRET_CAPTION).first()).toBeVisible();
  });
}

test('Step 3 lowers resolution on attempt 4 after 3 failures, notifies user, and produces valid 720p MP4', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const dir = testInfo.outputPath();
  await mkdir(dir, { recursive: true });
  const clip = await createAvSyncFixture(dir, 1920, 1080);

  const faults = await installWorkerTrackerAndFaults(page, attempt => (attempt <= 3 ? 'start' : 'none'));
  await setupEditorWithClip(page, clip);

  const downloadBtn = await selectExportOptions(page, '1080', '30', 'high');
  faults.armExportFaults();

  const downloadPromise = page.waitForEvent('download', { timeout: 90_000 });
  await downloadBtn.click();
  const download = await downloadPromise;
  const outMp4 = join(dir, 'lowered-720p.mp4');
  await download.saveAs(outMp4);

  const { exportWorkers, events } = await readWorkerTelemetry(page);
  expect(exportWorkers).toHaveLength(4);
  expect(exportWorkers.map(w => [w.messages[0]?.hw, w.messages[0]?.resolution])).toEqual([
    ['prefer-hardware', '1080'],
    ['no-preference', '1080'],
    ['prefer-software', '1080'],
    ['prefer-software', '720'],
  ]);
  for (let i = 0; i < 3; i++) {
    expect(exportWorkers[i].terminated).toBe(true);
    expect(events.indexOf(`terminate:${exportWorkers[i].id}`)).toBeLessThan(
      events.indexOf(`create:${exportWorkers[i + 1].id}`),
    );
  }

  // Only the final completed render remains in OPFS (all 3 partial files deleted)
  expect(await listOpfsRenderFiles(page)).toHaveLength(1);

  // User is explicitly notified that quality was lowered, and captions remain intact
  await expect(page.getByText(/Quality was lowered automatically to 720p · 30 fps/i)).toBeVisible();
  await expect(page.getByText(SECRET_CAPTION).first()).toBeVisible();

  const probed = await inspectMp4WithFfprobe(outMp4, 1280, 720, CLIP_FPS);
  console.log('[Step3 lowered-720p] verified:', JSON.stringify(probed));
});

test('Step 3 stops after max 4 attempts, deletes all partial OPFS files, shows Copy error details, and keeps captions', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const dir = testInfo.outputPath();
  await mkdir(dir, { recursive: true });
  const clip = await createAvSyncFixture(dir, 1920, 1080);

  const faults = await installWorkerTrackerAndFaults(page, () => 'start');
  await setupEditorWithClip(page, clip);

  const downloadBtn = await selectExportOptions(page, '1080', '30', 'high');
  faults.armExportFaults();
  await downloadBtn.click();

  await expect(page.locator('.export-side-panel [role="alert"]')).toContainText(/MP4 export failed after 4 attempts/i, { timeout: 60_000 });
  const copyBtn = page.getByRole('button', { name: /Copy error details/i });
  await expect(copyBtn).toBeVisible();
  await copyBtn.click();
  await expect(page.getByRole('button', { name: /Copied error details/i })).toBeVisible();

  const { exportWorkers, copiedText } = await readWorkerTelemetry(page);
  expect(exportWorkers).toHaveLength(4);
  expect(exportWorkers.every(w => w.terminated)).toBe(true);
  expect(await listOpfsRenderFiles(page)).toHaveLength(0);

  expect(copiedText).toBeTruthy();
  expect(copiedText).toContain('Captionroom MP4 Export Error Details');
  expect(copiedText).toContain('Stage: configure');
  expect(copiedText).toContain('Error: EncodingError (codec-error)');
  expect(copiedText).toContain('Attempts (4/4):');
  expect(copiedText).not.toContain(SECRET_CAPTION);

  // Captions are never lost
  await expect(page.getByText(SECRET_CAPTION).first()).toBeVisible();
});

test('Step 3 does NOT retry low storage (QuotaExceededError)', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const dir = testInfo.outputPath();
  await mkdir(dir, { recursive: true });
  const clip = await createAvSyncFixture(dir, 1920, 1080);

  const faults = await installWorkerTrackerAndFaults(page, () => 'quota');
  await setupEditorWithClip(page, clip);
  const downloadBtn = await selectExportOptions(page, '1080', '30', 'high');
  faults.armExportFaults();
  await downloadBtn.click();

  await expect(page.locator('.export-side-panel [role="alert"]')).toContainText(/storage|quota/i, { timeout: 30_000 });
  const { exportWorkers } = await readWorkerTelemetry(page);
  expect(exportWorkers).toHaveLength(1);
  expect(exportWorkers[0].terminated).toBe(true);
  expect(await listOpfsRenderFiles(page)).toHaveLength(0);
  await expect(page.getByText(SECRET_CAPTION).first()).toBeVisible();
});

test('Step 3 does NOT retry unreadable/corrupt source file', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const dir = testInfo.outputPath();
  await mkdir(dir, { recursive: true });
  const clip = await createAvSyncFixture(dir, 1920, 1080);

  const faults = await installWorkerTrackerAndFaults(page, () => 'unreadable');
  await setupEditorWithClip(page, clip);
  const downloadBtn = await selectExportOptions(page, '1080', '30', 'high');
  faults.armExportFaults();
  await downloadBtn.click();

  await expect(page.locator('.export-side-panel [role="alert"]')).toBeVisible({ timeout: 30_000 });
  const { exportWorkers } = await readWorkerTelemetry(page);
  expect(exportWorkers).toHaveLength(1);
  expect(exportWorkers[0].terminated).toBe(true);
  expect(await listOpfsRenderFiles(page)).toHaveLength(0);
  await expect(page.getByText(SECRET_CAPTION).first()).toBeVisible();
});

test('Step 3 does NOT retry user cancel and deletes partial OPFS file', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const dir = testInfo.outputPath();
  await mkdir(dir, { recursive: true });
  const clip = await createAvSyncFixture(dir, 1920, 1080);

  const faults = await installWorkerTrackerAndFaults(page, () => 'slow-for-cancel');
  await setupEditorWithClip(page, clip);
  const downloadBtn = await selectExportOptions(page, '1080', '30', 'high');
  faults.armExportFaults();
  await downloadBtn.click();

  const cancelBtn = page.getByRole('dialog').getByRole('button', { name: /Cancel/i });
  await expect(cancelBtn).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(350);
  await cancelBtn.click();
  await expect(page.getByRole('dialog')).toBeHidden({ timeout: 15_000 });

  const { exportWorkers } = await readWorkerTelemetry(page);
  expect(exportWorkers).toHaveLength(1);
  expect(exportWorkers[0].terminated).toBe(true);
  expect(await listOpfsRenderFiles(page)).toHaveLength(0);
  await expect(page.getByText(SECRET_CAPTION).first()).toBeVisible();
});
