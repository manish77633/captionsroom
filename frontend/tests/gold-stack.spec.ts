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
    id: 'gs-1',
    start: 0.2,
    end: 1.85,
    text: 'will not be able to go far',
    timingSource: 'manual',
    words: [
      { text: 'will', start: 0.2, end: 0.4 },
      { text: 'not', start: 0.4, end: 0.6 },
      { text: 'be', start: 0.6, end: 0.8 },
      { text: 'able', start: 0.8, end: 1.0 },
      { text: 'to', start: 1.0, end: 1.15 },
      { text: 'go', start: 1.15, end: 1.3 },
      { text: 'far', start: 1.3, end: 1.85 },
    ],
  },
  {
    id: 'gs-2',
    start: 1.95,
    end: 2.55,
    text: 'and that wall',
    timingSource: 'manual',
    words: [
      { text: 'and', start: 1.95, end: 2.1 },
      { text: 'that', start: 2.1, end: 2.3 },
      { text: 'wall', start: 2.3, end: 2.55 },
    ],
  },
  {
    id: 'gs-3',
    start: 2.75,
    end: 3.9,
    text: 'जब तक तुम्हारे पास अंदरूनी ज्ञान नहीं',
    timingSource: 'manual',
    words: [
      { text: 'जब', start: 2.75, end: 2.9 },
      { text: 'तक', start: 2.9, end: 3.05 },
      { text: 'तुम्हारे', start: 3.05, end: 3.2 },
      { text: 'पास', start: 3.2, end: 3.35 },
      { text: 'अंदरूनी', start: 3.35, end: 3.55 },
      { text: 'ज्ञान', start: 3.55, end: 3.72 },
      { text: 'नहीं', start: 3.72, end: 3.9 },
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
    v.dispatchEvent(new Event('timeupdate'));
    await new Promise(r => setTimeout(r, 80));
  }, seconds);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** Measure gold gradient pixels (bottom line), white pixels (top line), and left-vs-right gold brightness gradient. */
function goldStats(rgb: Buffer, width: number, height: number) {
  let goldPx = 0;
  let whitePx = 0;
  let goldSumX = 0;
  let goldSumY = 0;
  let whiteSumX = 0;
  let whiteSumY = 0;
  let minGoldX = width;
  let maxGoldX = 0;
  const goldSamples: Array<{ x: number; g: number }> = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const r = rgb[i];
      const g = rgb[i + 1];
      const b = rgb[i + 2];
      if (r > 155 && g > 110 && r - b > 65 && g - b > 35) {
        goldPx++;
        goldSumX += x;
        goldSumY += y;
        if (x < minGoldX) minGoldX = x;
        if (x > maxGoldX) maxGoldX = x;
        goldSamples.push({ x, g });
      } else if (r > 190 && g > 190 && b > 190 && Math.abs(r - b) < 25) {
        whitePx++;
        whiteSumX += x;
        whiteSumY += y;
      }
    }
  }

  // Verify whole-line horizontal gradient: right third of gold pixels has higher green channel (#F5F06A) than left third (#D89A1E).
  const span = Math.max(1, maxGoldX - minGoldX);
  let leftG = 0;
  let leftN = 0;
  let rightG = 0;
  let rightN = 0;
  for (const s of goldSamples) {
    const t = (s.x - minGoldX) / span;
    if (t < 0.25) { leftG += s.g; leftN++; }
    else if (t > 0.75) { rightG += s.g; rightN++; }
  }

  return {
    goldPx,
    whitePx,
    goldCx: goldPx ? goldSumX / goldPx / width : 0,
    goldCy: goldPx ? goldSumY / goldPx / height : 0,
    whiteCx: whitePx ? whiteSumX / whitePx / width : 0,
    whiteCy: whitePx ? whiteSumY / whitePx / height : 0,
    leftAvgG: leftN ? Math.round(leftG / leftN) : 0,
    rightAvgG: rightN ? Math.round(rightG / rightN) : 0,
  };
}

test.describe('Gold Stack preview, export parity, Hindi, stagger, gradient, and speed', () => {
  test.skip(process.env.TEST_GOLD_STACK !== '1', 'Opt-in live Chrome verification for Gold Stack.');

  test('verifies preview/export parity, whole-line gold gradient, stagger, Hindi shaping, and export speed', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 920 });
    const outDir = resolve('..', 'output', 'gold-stack-verify');
    await mkdir(outDir, { recursive: true });

    const clipPath = join(outDir, 'dark-4s-16x9.mp4');
    await ff([
      '-f', 'lavfi', '-i', 'color=c=#070709:s=1280x720:r=30:d=4',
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
      style: templates['Gold Stack'],
      builtInTemplate: 'Gold Stack',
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

    // Verify Gold Stack controls (stagger + gradient angle + glow off by default).
    await page.getByRole('button', { name: 'Text', exact: true }).first().click();
    await expect(page.getByLabel('Gold Stack settings')).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Hero glow' })).not.toBeChecked();

    const samples = [
      { name: 't165-settled-stagger', time: 1.65, expectGold: true, expectWhite: true },
      { name: 't245-short-top-only', time: 2.45, expectGold: false, expectWhite: true },
      { name: 't265-hard-cut', time: 2.65, expectGold: false, expectWhite: false },
      { name: 't385-hindi-deva', time: 3.85, expectGold: true, expectWhite: true },
    ] as const;

    const previewStats: Record<string, ReturnType<typeof goldStats>> = {};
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
      previewStats[sample.name] = goldStats(rgb, 1280, 720);
    }

    // Export MP4 at 720p / 30fps / High and measure time.
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const panel = page.getByRole('region', { name: 'Export video' });
    await expect(panel).toBeVisible();
    for (const [label, option] of [['Resolution', '720p'], ['Frame rate', '30 fps'], ['Quality', 'High']] as const) {
      await panel.getByRole('button', { name: label, exact: true }).click();
      await page.locator('.editor-select-options').getByRole('button', { name: option, exact: true }).click();
    }
    const mp4Path = join(outDir, 'export-gold-stack.mp4');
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
      const expStat = goldStats(rgb, 1280, 720);
      const prevStat = previewStats[sample.name];
      const deltaCxPct = sample.expectGold
        ? Number((Math.abs(prevStat.goldCx - expStat.goldCx) * 100).toFixed(2))
        : sample.expectWhite
          ? Number((Math.abs(prevStat.whiteCx - expStat.whiteCx) * 100).toFixed(2))
          : 0;
      const deltaCyPct = sample.expectGold
        ? Number((Math.abs(prevStat.goldCy - expStat.goldCy) * 100).toFixed(2))
        : sample.expectWhite
          ? Number((Math.abs(prevStat.whiteCy - expStat.whiteCy) * 100).toFixed(2))
          : 0;
      rows.push({
        sample: sample.name,
        previewGoldPx: prevStat.goldPx,
        exportGoldPx: expStat.goldPx,
        exportWhitePx: expStat.whitePx,
        whiteCx: Number(expStat.whiteCx.toFixed(3)),
        goldCx: Number(expStat.goldCx.toFixed(3)),
        leftAvgG: expStat.leftAvgG,
        rightAvgG: expStat.rightAvgG,
        deltaCxPct,
        deltaCyPct,
      });

      if (sample.expectGold) {
        expect(expStat.goldPx, `${sample.name} gold px`).toBeGreaterThan(1000);
        expect(Math.abs(prevStat.goldCx - expStat.goldCx)).toBeLessThan(0.02);
        expect(Math.abs(prevStat.goldCy - expStat.goldCy)).toBeLessThan(0.02);
        // Whole-line gradient: right side of gold line (#F5F06A) is noticeably greener/brighter than left (#D89A1E).
        expect(expStat.rightAvgG - expStat.leftAvgG, `${sample.name} horizontal gold gradient`).toBeGreaterThan(25);
        // Stagger: white top line shifted right of gold bottom line.
        expect(expStat.whiteCx, `${sample.name} top shifted right of bottom`).toBeGreaterThan(expStat.goldCx + 0.015);
      } else {
        expect(expStat.goldPx).toBe(0);
      }
      if (sample.expectWhite) {
        expect(expStat.whitePx, `${sample.name} white px`).toBeGreaterThan(400);
        expect(Math.abs(prevStat.whiteCx - expStat.whiteCx)).toBeLessThan(0.02);
      } else {
        expect(expStat.whitePx).toBe(0);
      }
    }

    console.log('GOLD_STACK_REPORT:', JSON.stringify({ exportMs, rows }));
  });
});
