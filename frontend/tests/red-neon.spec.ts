import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { expect, test, type Page } from '@playwright/test';
import { editorSchema, templates, type Caption } from '../../shared/editor';
import { openAccountPreview } from './account-preview-fixture';

const ffmpeg = process.env.TEST_FFMPEG_PATH || 'ffmpeg';
const ffprobe = process.env.TEST_FFPROBE_PATH || 'ffprobe';
const execute = promisify(execFile);

const ff = (args: string[]) =>
  execute(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
    encoding: 'buffer',
    maxBuffer: 24 * 1024 * 1024,
  }).then(r => r.stdout);

const probeJson = async (file: string) =>
  JSON.parse(
    (
      await execute(ffprobe, ['-v', 'error', '-show_streams', '-of', 'json', file], {
        encoding: 'utf8',
        maxBuffer: 8 * 1024 * 1024,
      })
    ).stdout,
  );

const captions: Caption[] = editorSchema.shape.captions.parse([
  {
    id: 'rn-1',
    start: 0.2,
    end: 1.85,
    text: 'which would who would be a competitor',
    timingSource: 'manual',
    words: [
      { text: 'which', start: 0.2, end: 0.4 },
      { text: 'would', start: 0.4, end: 0.6 },
      { text: 'who', start: 0.6, end: 0.8 },
      { text: 'would', start: 0.8, end: 1.0 },
      { text: 'be', start: 1.0, end: 1.15 },
      { text: 'a', start: 1.15, end: 1.3 },
      { text: 'competitor', start: 1.3, end: 1.85 },
    ],
  },
  {
    id: 'rn-2',
    start: 1.95,
    end: 2.55,
    text: 'exactly',
    timingSource: 'manual',
    words: [
      { text: 'exactly', start: 1.95, end: 2.55 },
    ],
  },
  {
    id: 'rn-3',
    start: 2.75,
    end: 3.9,
    text: 'हमारा कोई प्रतिद्वंद्वी नहीं है',
    timingSource: 'manual',
    words: [
      { text: 'हमारा', start: 2.75, end: 2.95 },
      { text: 'कोई', start: 2.95, end: 3.15 },
      { text: 'प्रतिद्वंद्वी', start: 3.15, end: 3.45 },
      { text: 'नहीं', start: 3.45, end: 3.65 },
      { text: 'है', start: 3.65, end: 3.9 },
    ],
  },
]);

async function seekVideo(page: Page, seconds: number) {
  await page.evaluate(async t => {
    const v = document.querySelector<HTMLVideoElement>('.frame video');
    if (!v) throw new Error('Missing video');
    v.pause();
    await new Promise<void>(resolve => {
      if (Math.abs(v.currentTime - t) < 0.002) {
        resolve();
        return;
      }
      const done = () => {
        v.removeEventListener('seeked', done);
        resolve();
      };
      v.addEventListener('seeked', done, { once: true });
      v.currentTime = t;
    });
  }, seconds);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** Measure bright coral-red neon core/edge pixels, soft red glow halo pixels, and bright white second-line pixels. */
function neonStats(rgb: Buffer, width: number, height: number) {
  let coreRedPx = 0;
  let glowRedPx = 0;
  let whitePx = 0;
  let sumX = 0;
  let sumY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const r = rgb[i];
      const g = rgb[i + 1];
      const b = rgb[i + 2];
      if (r > 180 && r - g > 70 && r - b > 70) {
        coreRedPx++;
        sumX += x;
        sumY += y;
      } else if (r >= 24 && r <= 180 && r - g > 14 && r - b > 14) {
        glowRedPx++;
      } else if (r > 190 && g > 190 && b > 190) {
        whitePx++;
      }
    }
  }
  return {
    coreRedPx,
    glowRedPx,
    whitePx,
    cx: coreRedPx ? sumX / coreRedPx / width : 0,
    cy: coreRedPx ? sumY / coreRedPx / height : 0,
  };
}

test.describe('Red Neon preview, export parity, Hindi, red edge readability, and speed', () => {
  test.skip(process.env.TEST_RED_NEON !== '1', 'Opt-in live Chrome verification for Red Neon.');

  test('verifies preview/export parity, crisp H.264 red edges, Hindi shaping, and export speed', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 920 });
    const outDir = resolve('..', 'output', 'red-neon-verify');
    await mkdir(outDir, { recursive: true });

    // 4-second 1280x720 (16:9) 30fps dark background clip.
    const clipPath = join(outDir, 'dark-4s-16x9.mp4');
    await ff([
      '-f', 'lavfi', '-i', 'color=c=#050506:s=1280x720:r=30:d=4',
      '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
      '-t', '4',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k',
      clipPath,
    ]);

    const accountMock = { mediaLimits: { tier: 'web-studio', clipSeconds: 900 }, templates: [] };
    await page.route('**/api/template-order', route => route.fulfill({ status: 404, json: {} }));
    await page.route('**/api/local-preview/**', route => route.fulfill({ status: 404, json: {} }));
    await page.route('**/api/account/templates', route => route.fulfill({ json: [] }));
    await page.route('**/api/account', route => route.fulfill({ json: accountMock }));

    await openAccountPreview(page, captions, {
      style: templates['Red Neon'],
      builtInTemplate: 'Red Neon',
      captions,
    });

    await page.locator('input[type="file"][accept*="video"]').first().setInputFiles(clipPath);
    await page.waitForFunction(() => {
      const v = document.querySelector<HTMLVideoElement>('.frame video');
      return Boolean(v && v.readyState >= 2 && v.videoWidth > 0);
    }, { timeout: 25_000 });
    await page.evaluate(() => document.fonts.ready);

    const repeatBtn = page.getByRole('button', { name: /Repeat playback/i });
    if (await repeatBtn.isVisible() && (await repeatBtn.getAttribute('aria-pressed')) === 'true') {
      await repeatBtn.click();
    }

    // Verify Red Neon controls (Neon flicker off by default + Glow layers).
    await page.getByRole('button', { name: 'Text', exact: true }).first().click();
    await expect(page.getByLabel('Red Neon settings')).toBeVisible();
    await page.getByRole('group',{name:'Text categories'}).getByRole('button',{name:'Motion',exact:true}).click();
    await expect(page.getByRole('switch', { name: 'Neon flicker' })).not.toBeChecked();

    const samples = [
      { name: 't165-settled-two-line', time: 1.65, expectRed: true, expectWhite: true },
      { name: 't230-short-top-only', time: 2.3, expectRed: true, expectWhite: false },
      { name: 't265-hard-cut', time: 2.65, expectRed: false, expectWhite: false },
      { name: 't380-hindi-deva', time: 3.8, expectRed: true, expectWhite: true },
    ] as const;

    const previewStats: Record<string, ReturnType<typeof neonStats>> = {};
    for (const sample of samples) {
      await seekVideo(page, sample.time);
      const dataUrl = await page.evaluate(() => {
        const video = document.querySelector<HTMLVideoElement>('.frame video')!;
        const capCanvas = document.querySelector<HTMLCanvasElement>('.frame [data-hero-stack-canvas="1"]');
        const out = document.createElement('canvas');
        out.width = 1280;
        out.height = 720;
        const ctx = out.getContext('2d')!;
        ctx.drawImage(video, 0, 0, 1280, 720);
        if (capCanvas) ctx.drawImage(capCanvas, 0, 0, 1280, 720);
        return out.toDataURL('image/png');
      });
      const pngPath = join(outDir, `preview-${sample.name}.png`);
      await writeFile(pngPath, Buffer.from(dataUrl.split(',')[1], 'base64'));
      const rgb = await ff(['-i', pngPath, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
      previewStats[sample.name] = neonStats(rgb, 1280, 720);
    }

    // Export MP4 at 720p / 30fps / High and measure time.
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const panel = page.getByRole('region', { name: 'Export video' });
    await expect(panel).toBeVisible();
    for (const [label, option] of [['Resolution', '720p'], ['Frame rate', '30 fps'], ['Quality', 'High']] as const) {
      await panel.getByRole('button', { name: label, exact: true }).click();
      await page.locator('.editor-select-options').getByRole('button', { name: option, exact: true }).click();
    }
    const mp4Path = join(outDir, 'export-red-neon.mp4');
    const t0 = performance.now();
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 60_000 }),
      page.getByRole('button', { name: 'Download captioned MP4' }).click(),
    ]);
    await download.saveAs(mp4Path);
    const exportMs = Math.round(performance.now() - t0);

    const probed = await probeJson(mp4Path);
    const vStream = probed.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
    expect(vStream.codec_name).toBe('h264');
    expect(vStream.width).toBe(1280);
    expect(vStream.height).toBe(720);

    const rows: Array<Record<string, unknown>> = [];
    for (const sample of samples) {
      const expPng = join(outDir, `export-${sample.name}.png`);
      await ff(['-ss', String(sample.time), '-i', mp4Path, '-frames:v', '1', expPng]);
      const rgb = await ff(['-i', expPng, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
      const expStat = neonStats(rgb, 1280, 720);
      const prevStat = previewStats[sample.name];
      rows.push({
        sample: sample.name,
        previewRedPx: prevStat.coreRedPx,
        exportRedPx: expStat.coreRedPx,
        exportGlowPx: expStat.glowRedPx,
        exportWhitePx: expStat.whitePx,
        deltaCxPct: Number((Math.abs(prevStat.cx - expStat.cx) * 100).toFixed(2)),
        deltaCyPct: Number((Math.abs(prevStat.cy - expStat.cy) * 100).toFixed(2)),
      });
      if (sample.expectRed) {
        expect(expStat.coreRedPx, `${sample.name} core red px`).toBeGreaterThan(800);
        expect(expStat.glowRedPx, `${sample.name} red glow px`).toBeGreaterThan(3000);
        expect(Math.abs(prevStat.cx - expStat.cx)).toBeLessThan(0.02);
        expect(Math.abs(prevStat.cy - expStat.cy)).toBeLessThan(0.02);
      } else {
        expect(expStat.coreRedPx).toBe(0);
      }
      if (sample.expectWhite) {
        expect(expStat.whitePx, `${sample.name} white bottom line px`).toBeGreaterThan(400);
      } else {
        expect(expStat.whitePx).toBe(0);
      }
    }

    console.log('RED_NEON_REPORT:', JSON.stringify({ exportMs, rows }));
  });
});
