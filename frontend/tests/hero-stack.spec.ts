import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { expect, test, type Page } from '@playwright/test';
import { editorSchema, templates, type Caption } from '../../shared/editor';
import { defaultHeroStackSettings } from '../../shared/hero-stack';
import { openAccountPreview } from './account-preview-fixture';

const ffmpeg = process.env.TEST_FFMPEG_PATH || 'ffmpeg';
const ffprobe = process.env.TEST_FFPROBE_PATH || 'ffprobe';
const sourceDemo = resolve('public/mr-finance-demo.mp4');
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

const testCaptions: Caption[] = editorSchema.shape.captions.parse([
  {
    id: 'hs-1',
    start: 0.4,
    end: 2.6,
    text: 'MR Finance lekar aaya hai',
    timingSource: 'manual',
    words: [
      { text: 'MR', start: 0.4, end: 0.8 },
      { text: 'Finance', start: 0.8, end: 1.4 },
      { text: 'lekar', start: 1.4, end: 1.8 },
      { text: 'aaya', start: 1.8, end: 2.2 },
      { text: 'hai', start: 2.2, end: 2.6 },
    ],
  },
  {
    id: 'hs-2',
    start: 2.6,
    end: 4.4,
    text: 'aapke liye home purchase',
    timingSource: 'manual',
    words: [
      { text: 'aapke', start: 2.6, end: 3.0 },
      { text: 'liye', start: 3.0, end: 3.4 },
      { text: 'home', start: 3.4, end: 3.9 },
      { text: 'purchase', start: 3.9, end: 4.4 },
    ],
  },
  {
    id: 'hs-3',
    start: 4.4,
    end: 6.4,
    text: 'CHAHE aap flat kharidna chahte',
    timingSource: 'manual',
    heroWord: 0,
    words: [
      { text: 'CHAHE', start: 4.4, end: 4.9 },
      { text: 'aap', start: 4.9, end: 5.2 },
      { text: 'flat', start: 5.2, end: 5.6 },
      { text: 'kharidna', start: 5.6, end: 6.0 },
      { text: 'chahte', start: 6.0, end: 6.4 },
    ],
  },
  {
    id: 'hs-4',
    start: 6.4,
    end: 7.9,
    text: 'अपना घर खरीदने का सपना',
    timingSource: 'manual',
    heroWord: 2,
    words: [
      { text: 'अपना', start: 6.4, end: 6.7 },
      { text: 'घर', start: 6.7, end: 7.0 },
      { text: 'खरीदने', start: 7.0, end: 7.35 },
      { text: 'का', start: 7.35, end: 7.6 },
      { text: 'सपना', start: 7.6, end: 7.9 },
    ],
  },
]);

async function loadLocalClip(page: Page, clipPath: string) {
  const input = page.locator('input[type="file"][accept*="video"]').first();
  await input.setInputFiles(clipPath);
  const video = page.locator('video').first();
  await expect(video).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => {
    const v = document.querySelector('video');
    return Boolean(v && v.readyState >= 2 && v.videoWidth > 0);
  }, { timeout: 30_000 });
}

async function seekVideo(page: Page, seconds: number) {
  await page.evaluate(async t => {
    const v = document.querySelector<HTMLVideoElement>('.frame video');
    if (!v) throw new Error('Missing video element');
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
  // Let React + Canvas2D paint twice.
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function runExport(page: Page, outPath: string, resolution = '720', fps = '30', quality = 'high') {
  const exportBtn = page.getByRole('button', { name: 'Export', exact: true });
  await exportBtn.click();
  const panel = page.getByRole('region', { name: 'Export video' });
  await expect(panel).toBeVisible({ timeout: 15_000 });

  const resolutionLabel = resolution === 'original' ? /^Match source/ : resolution === '4k' ? '4K' : resolution + 'p';
  const fpsLabel = fps === 'source' ? /^Match source/ : fps + ' fps';
  for (const [label, option] of [
    ['Resolution', resolutionLabel],
    ['Frame rate', fpsLabel],
    ['Quality', quality[0].toUpperCase() + quality.slice(1)],
  ] as const) {
    await panel.getByRole('button', { name: label, exact: true }).click();
    await page.locator('.editor-select-options').getByRole('button', { name: option, exact: true }).click();
  }

  const downloadBtn = page.getByRole('button', { name: 'Download captioned MP4' });
  const t0 = performance.now();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 120_000 }),
    downloadBtn.click(),
  ]);
  await download.saveAs(outPath);
  const elapsedMs = Math.round(performance.now() - t0);
  await panel.getByRole('button', { name: 'Close export' }).click();
  return elapsedMs;
}

/** Analyze raw RGB24 buffer to locate bright orange hero pixels (R > 170, G 55..175, B < 65). */
function orangePixelStats(rgb: Buffer, width: number, height: number) {
  let count = 0;
  let sumX = 0;
  let sumY = 0;
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const r = rgb[i];
      const g = rgb[i + 1];
      const b = rgb[i + 2];
      if (r > 180 && g > 55 && g < 175 && b < 55 && r - b > 140) {
        count++;
        sumX += x;
        sumY += y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return {
    count,
    cx: count ? sumX / count / width : 0,
    cy: count ? sumY / count / height : 0,
    minX: count ? minX / width : 0,
    maxX: count ? maxX / width : 0,
    minY: count ? minY / height : 0,
    maxY: count ? maxY / height : 0,
  };
}

test.describe('Hero Stack template live preview, export parity, and benchmark', () => {
  test.skip(process.env.TEST_HERO_STACK !== '1', 'Opt-in live browser export and parity verification.');

  test('manual click pick, customization, custom preset save/reset, preview-vs-export frame parity, and speed vs Kinetic Glow', async ({ page }, testInfo) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1440, height: 920 });

    const outDir = resolve('..', 'output', 'hero-stack-parity');
    await mkdir(outDir, { recursive: true });

    // Create a crisp 8-second 720x1280 30fps H.264/AAC fixture clip from the bundled mr-finance-demo.mp4.
    const clipPath = join(outDir, 'clip-8s.mp4');
    await ff([
      '-i', sourceDemo,
      '-t', '8',
      '-vf', 'scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,setsar=1',
      '-r', '30',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k',
      clipPath,
    ]);

    const accountMock = { mediaLimits: { tier: 'web-studio', clipSeconds: 900 }, templates: [] };
    await page.route('**/api/template-order', route => route.fulfill({ status: 404, json: {} }));
    await page.route('**/api/local-preview/**', route => route.fulfill({ status: 404, json: {} }));
    await page.route('**/api/account/templates', route => route.fulfill({ json: [] }));
    await page.route('**/api/account', route => route.fulfill({ json: accountMock }));
    const getSaved = await openAccountPreview(page, testCaptions, {
      style: templates['Hero Stack'],
      builtInTemplate: 'Hero Stack',
      captions: testCaptions,
    });

    await loadLocalClip(page, clipPath);

    // Wait for Montserrat & Noto Sans Devanagari fonts in browser.
    await page.evaluate(() => document.fonts.ready);

    // Disable auto-loop playback so seeking stays deterministically paused on our chosen timestamps.
    const repeatBtn = page.getByRole('button', { name: /Repeat playback/i });
    if (await repeatBtn.isVisible() && (await repeatBtn.getAttribute('aria-pressed')) === 'true') {
      await repeatBtn.click();
    }

    // --- 1. Live Preview + Manual Hero Word Pick + Customization + Save Preset + Reset ---
    await seekVideo(page, 2.0);
    const overlay = page.locator('.frame [data-hero-stack="1"]');
    await expect(overlay).toBeVisible({ timeout: 10_000 });
    await expect(overlay).toHaveAttribute('data-hero-index', '1'); // auto-picked "Finance"

    // Click word "lekar" (index 2) directly on the video preview -> manual pick wins!
    const lekarHit = overlay.locator('.hero-stack-word-hit[data-word-index="2"]');
    await expect(lekarHit).toBeVisible();
    await lekarHit.click();
    await expect(overlay).toHaveAttribute('data-hero-index', '2');
    await expect.poll(() => getSaved().captions[0].heroWord).toBe(2);

    // Switch to Text tab -> verify Hero Stack Controls are rendered and let us switch to None / Auto.
    await page.getByRole('button', { name: 'Text', exact: true }).first().click();
    const controls = page.getByLabel('Hero Stack settings');
    await expect(controls).toBeVisible();

    await page.getByRole('group',{name:'Text categories'}).getByRole('button',{name:'Words',exact:true}).click();
    await controls.getByRole('group', { name: 'Pick hero word' }).getByRole('button', { name: 'None', exact: true }).click();
    await expect(overlay).toHaveAttribute('data-hero-index', 'none');
    await expect.poll(() => getSaved().captions[0].heroWord).toBeNull();

    await controls.getByRole('group', { name: 'Pick hero word' }).getByRole('button', { name: 'Auto', exact: true }).click();
    await expect(overlay).toHaveAttribute('data-hero-index', '1');

    // Customize a setting (Upper line alignment -> Center) and verify saved + reset to default.
    await page.getByRole('group',{name:'Text categories'}).getByRole('button',{name:'Layout',exact:true}).click();
    await controls.getByRole('button', { name: 'Align upper line center' }).click();
    await expect.poll(() => getSaved().style.heroStack?.upperAlign).toBe('center');

    // Save as custom preset.
    await controls.getByRole('button', { name: 'Save as preset' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.locator('input').fill('My Hero Custom');
    await dialog.getByRole('button', { name: 'Save preset', exact: true }).click();
    await expect(dialog).toBeHidden();

    // Reset to default and confirm upperAlign returns to 'left'.
    await controls.getByRole('button', { name: 'Reset to default' }).click();
    await expect.poll(() => getSaved().style.heroStack?.upperAlign).toBe(defaultHeroStackSettings.upperAlign);

    // Clear caption frame selection by switching panel + clicking caption row 4, then seeking to each timestamp
    // so editing=false and preview reveals words strictly by timestamp (exact match to export!).
    await page.locator('#caption-row-hs-4 .caption-time-link').click();
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await seekVideo(page, 0.1);

    // --- 2. Capture Preview Frames (composite of video + Hero Stack canvas) at 5 key timestamps ---
    const samples = [
      { name: 't115-partial-hero', time: 1.15, expectHero: true },
      { name: 't235-full-cue', time: 2.35, expectHero: true },
      { name: 't405-no-hero', time: 4.05, expectHero: false },
      { name: 't615-wrapped-lower', time: 6.15, expectHero: true },
      { name: 't775-devanagari', time: 7.75, expectHero: true },
    ] as const;

    const previewStats: Record<string, ReturnType<typeof orangePixelStats>> = {};
    for (const sample of samples) {
      await seekVideo(page, sample.time);
      // Composite live video frame + preview Hero Stack canvas at 720x1280 for exact visual & pixel comparison.
      const dataUrl = await page.evaluate(() => {
        const video = document.querySelector<HTMLVideoElement>('.frame video')!;
        const capCanvas = document.querySelector<HTMLCanvasElement>('.frame [data-hero-stack-canvas="1"]');
        const out = document.createElement('canvas');
        out.width = 720;
        out.height = 1280;
        const ctx = out.getContext('2d')!;
        ctx.drawImage(video, 0, 0, 720, 1280);
        if (capCanvas) ctx.drawImage(capCanvas, 0, 0, 720, 1280);
        return out.toDataURL('image/png');
      });
      const pngBuf = Buffer.from(dataUrl.split(',')[1], 'base64');
      const previewPngPath = join(outDir, `preview-${sample.name}.png`);
      await writeFile(previewPngPath, pngBuf);

      const rgb = await ff(['-i', previewPngPath, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
      previewStats[sample.name] = orangePixelStats(rgb, 720, 1280);
    }

    // Zero-shift check between t=1.15s (before lower line) and t=2.35s (after lower line): hero centroid must match!
    expect(previewStats['t115-partial-hero'].count).toBeGreaterThan(2000);
    expect(previewStats['t235-full-cue'].count).toBeGreaterThan(2000);
    expect(Math.abs(previewStats['t115-partial-hero'].cx - previewStats['t235-full-cue'].cx)).toBeLessThan(0.005);
    expect(Math.abs(previewStats['t115-partial-hero'].cy - previewStats['t235-full-cue'].cy)).toBeLessThan(0.005);
    // No-hero cue must have no orange hero block!
    expect(previewStats['t405-no-hero'].count).toBeLessThan(300);

    // --- 3. Export MP4 with Hero Stack ---
    const heroMp4 = join(outDir, 'export-hero-stack.mp4');
    const heroExportMs = await runExport(page, heroMp4, '720', '30', 'high');

    const heroProbe = await probeJson(heroMp4);
    const vStream = heroProbe.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
    const aStream = heroProbe.streams.find((s: { codec_type: string }) => s.codec_type === 'audio');
    expect(vStream.codec_name).toBe('h264');
    expect(vStream.width).toBe(720);
    expect(vStream.height).toBe(1280);
    expect(aStream.codec_name).toBe('aac');

    // Extract exported frames at exact same timestamps and compare against preview!
    const comparisonRows: Array<Record<string, unknown>> = [];
    for (const sample of samples) {
      const exportPngPath = join(outDir, `export-${sample.name}.png`);
      await ff(['-ss', String(sample.time), '-i', heroMp4, '-frames:v', '1', exportPngPath]);
      const rgb = await ff(['-i', exportPngPath, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
      const expStat = orangePixelStats(rgb, 720, 1280);
      const prevStat = previewStats[sample.name];

      comparisonRows.push({
        sample: sample.name,
        time: sample.time,
        previewOrangePx: prevStat.count,
        exportOrangePx: expStat.count,
        deltaCxPct: Number((Math.abs(prevStat.cx - expStat.cx) * 100).toFixed(2)),
        deltaCyPct: Number((Math.abs(prevStat.cy - expStat.cy) * 100).toFixed(2)),
      });

      if (sample.expectHero) {
        expect(expStat.count, `${sample.name} export orange hero pixels`).toBeGreaterThan(2000);
        expect(Math.abs(prevStat.cx - expStat.cx), `${sample.name} hero X parity`).toBeLessThan(0.02);
        expect(Math.abs(prevStat.cy - expStat.cy), `${sample.name} hero Y parity`).toBeLessThan(0.02);
      } else {
        expect(expStat.count, `${sample.name} no-hero export`).toBeLessThan(300);
      }
    }

    // --- 4. Benchmark against existing kinetic template ("Kinetic Glow") on the exact same clip ---
    await page.getByRole('button', { name: 'Templates', exact: true }).first().click();
    // Save preset switched the view to "My presets"; verify our saved preset is there, then switch back to "Built-in".
    await expect(page.locator('.template-card', { hasText: 'My Hero Custom' }).first()).toBeVisible({ timeout: 5_000 });
    await page.getByRole('button', { name: 'Built-in', exact: true }).click();
    await page.locator('.template-card', { hasText: 'Kinetic Glow' }).first().click();
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

    const kineticGlowMp4 = join(outDir, 'export-kinetic-glow.mp4');
    const kineticGlowMs = await runExport(page, kineticGlowMp4, '720', '30', 'high');

    // Run a warmed Hero Stack export too (slightly tweaked outline so repeat-export cache doesn't shortcut)
    // so we compare warmed worker time apples-to-apples as well as cold time!
    await page.locator('.template-card', { hasText: 'Hero Stack' }).first().click();
    await page.getByRole('button', { name: 'Text', exact: true }).first().click();
    await page.getByRole('group',{name:'Text categories'}).getByRole('button',{name:'Effects',exact:true}).click();
    await page.getByRole('spinbutton', { name: 'Hero outline (px)' }).fill('0.5');
    await page.getByRole('spinbutton', { name: 'Hero outline (px)' }).blur();
    const heroWarmMp4 = join(outDir, 'export-hero-stack-warm.mp4');
    const heroWarmMs = await runExport(page, heroWarmMp4, '720', '30', 'high');

    const report = {
      clipDurationSec: 8,
      resolution: '720x1280',
      fps: 30,
      quality: 'high',
      heroStackColdMs: heroExportMs,
      heroStackWarmMs: heroWarmMs,
      kineticGlowMs,
      comparisonRows,
    };
    await writeFile(join(outDir, 'benchmark-report.json'), JSON.stringify(report, null, 2));
    console.log('HERO_STACK_REPORT:', JSON.stringify(report));
    await testInfo.attach('hero-stack-report', { body: JSON.stringify(report, null, 2), contentType: 'application/json' });
  });
});
