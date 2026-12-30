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
    id: 'sg-1',
    start: 0.2,
    end: 2.2,
    text: 'we have no competitor',
    timingSource: 'manual',
    heroWord: 3,
    words: [
      { text: 'we', start: 0.2, end: 0.55 },
      { text: 'have', start: 0.55, end: 0.85 },
      { text: 'no', start: 0.85, end: 1.15 },
      { text: 'competitor', start: 1.15, end: 2.2 },
    ],
  },
  {
    id: 'sg-2',
    start: 2.4,
    end: 3.9,
    text: 'हमारा कोई प्रतिद्वंद्वी नहीं',
    timingSource: 'manual',
    heroWord: 2,
    words: [
      { text: 'हमारा', start: 2.4, end: 2.7 },
      { text: 'कोई', start: 2.7, end: 3.0 },
      { text: 'प्रतिद्वंद्वी', start: 3.0, end: 3.55 },
      { text: 'नहीं', start: 3.55, end: 3.9 },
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

/** Measure bright green hero pixels (G significantly above R and B) and ambient green halo pixels. */
function greenStats(rgb: Buffer, width: number, height: number) {
  let heroPx = 0;
  let haloPx = 0;
  let sumX = 0;
  let sumY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const r = rgb[i];
      const g = rgb[i + 1];
      const b = rgb[i + 2];
      if (g > 140 && g - r > 40 && g - b > 15) {
        heroPx++;
        sumX += x;
        sumY += y;
      } else if (g >= 8 && g <= 95 && g > r + 4 && g >= b) {
        haloPx++;
      }
    }
  }
  return {
    heroPx,
    haloPx,
    cx: heroPx ? sumX / heroPx / width : 0,
    cy: heroPx ? sumY / heroPx / height : 0,
  };
}

/** Check smoothness along a horizontal slice through the outer halo (no sharp step jumps = no banding). */
function maxHaloStep(rgb: Buffer, width: number, height: number) {
  // Sample horizontal row ~18% below vertical center (pure outer radial halo region, below text).
  const y = Math.round(height * 0.72);
  let maxJump = 0;
  for (let x = Math.round(width * 0.15); x < Math.round(width * 0.85) - 2; x++) {
    const i1 = (y * width + x) * 3;
    const i2 = (y * width + x + 2) * 3;
    const l1 = 0.299 * rgb[i1] + 0.587 * rgb[i1 + 1] + 0.114 * rgb[i1 + 2];
    const l2 = 0.299 * rgb[i2] + 0.587 * rgb[i2 + 1] + 0.114 * rgb[i2 + 2];
    const diff = Math.abs(l2 - l1);
    if (diff > maxJump) maxJump = diff;
  }
  return Number(maxJump.toFixed(2));
}

test.describe('Serif Glow preview, export parity, Hindi, banding, and speed', () => {
  test.skip(process.env.TEST_SERIF_GLOW !== '1', 'Opt-in live Chrome verification for Serif Glow.');

  test('verifies preview/export parity, Hindi shaping, smooth H.264 halo, and export speed', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 920 });
    const outDir = resolve('..', 'output', 'serif-glow-verify');
    await mkdir(outDir, { recursive: true });

    // 4-second 1280x720 (16:9) 30fps dark background clip (ideal for inspecting halo smoothness & banding!).
    const clipPath = join(outDir, 'dark-4s-16x9.mp4');
    await ff([
      '-f', 'lavfi', '-i', 'color=c=#050706:s=1280x720:r=30:d=4',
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
      style: templates['Serif Glow'],
      builtInTemplate: 'Serif Glow',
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

    // Verify Halo controls are visible in Text tab.
    await page.getByRole('button', { name: 'Text', exact: true }).first().click();
    await expect(page.getByLabel('Serif Glow settings')).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Ambient halo' })).toBeChecked();

    // Capture preview frames at 4 key moments (halo growth, settled hero+overlap, hard cut, Hindi Devanagari).
    const samples = [
      { name: 't070-small-growing', time: 0.7, expectHero: false },
      { name: 't180-settled-hero', time: 1.8, expectHero: true },
      { name: 't230-hard-cut', time: 2.3, expectHero: false },
      { name: 't375-hindi-deva', time: 3.75, expectHero: true },
    ] as const;

    const previewStats: Record<string, ReturnType<typeof greenStats>> = {};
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
      previewStats[sample.name] = greenStats(rgb, 1280, 720);
    }

    // Export MP4 at 720p / 30fps / High and measure time.
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const panel = page.getByRole('region', { name: 'Export video' });
    await expect(panel).toBeVisible();
    for (const [label, option] of [['Resolution', '720p'], ['Frame rate', '30 fps'], ['Quality', 'High']] as const) {
      await panel.getByRole('button', { name: label, exact: true }).click();
      await page.locator('.editor-select-options').getByRole('button', { name: option, exact: true }).click();
    }
    const mp4Path = join(outDir, 'export-serif-glow.mp4');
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
    let haloMaxJump = 0;
    for (const sample of samples) {
      const expPng = join(outDir, `export-${sample.name}.png`);
      await ff(['-ss', String(sample.time), '-i', mp4Path, '-frames:v', '1', expPng]);
      const rgb = await ff(['-i', expPng, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
      const expStat = greenStats(rgb, 1280, 720);
      const prevStat = previewStats[sample.name];
      if (sample.name === 't180-settled-hero') {
        haloMaxJump = maxHaloStep(rgb, 1280, 720);
      }
      rows.push({
        sample: sample.name,
        previewHeroPx: prevStat.heroPx,
        exportHeroPx: expStat.heroPx,
        exportHaloPx: expStat.haloPx,
        deltaCxPct: Number((Math.abs(prevStat.cx - expStat.cx) * 100).toFixed(2)),
        deltaCyPct: Number((Math.abs(prevStat.cy - expStat.cy) * 100).toFixed(2)),
      });
      if (sample.expectHero) {
        expect(expStat.heroPx, `${sample.name} green hero px`).toBeGreaterThan(1000);
        expect(expStat.haloPx, `${sample.name} green halo px`).toBeGreaterThan(5000);
        expect(Math.abs(prevStat.cx - expStat.cx)).toBeLessThan(0.02);
        expect(Math.abs(prevStat.cy - expStat.cy)).toBeLessThan(0.02);
      } else {
        expect(expStat.heroPx).toBe(0);
      }
    }

    // Smooth dithered halo should have tiny adjacent-pixel luminance step (no hard banding rings).
    expect(haloMaxJump).toBeLessThan(6);

    console.log('SERIF_GLOW_REPORT:', JSON.stringify({ exportMs, haloMaxJump, rows }));
  });
});
