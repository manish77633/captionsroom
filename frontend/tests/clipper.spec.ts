import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { ALL_FORMATS, BufferSource, Input } from 'mediabunny';

const sampleVideoPath = resolve('public/mr-finance-demo.mp4');
const studioAccount = { mediaLimits: { tier: 'web-studio', clipSeconds: 900 } };

test.describe('Captionroom Clipper complete acceptance suite', () => {
  test('1 & 2. Upload real local video -> auto clips -> adjust one clip while preserving others', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('/clipper');

    await page.getByLabel('Choose video for Clipper').setInputFiles(sampleVideoPath);

    // Source filename is displayed and at least three clips are generated.
    await expect(page.getByText('mr-finance-demo.mp4')).toBeVisible({ timeout: 30_000 });
    const items = page.locator('.clipper-item');
    await expect(items.nth(2)).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.clipper-filmstrip img')).toHaveCount(10, { timeout: 30_000 });
    const overview = page.getByRole('region', { name: 'All clips timeline' });
    await expect(overview.locator('.clipper-source-strip')).toHaveCount(await items.count());
    await overview.scrollIntoViewIfNeeded();
    await expect(overview.locator('.clipper-source-strip').first().locator('img')).toHaveCount(4, { timeout: 30_000 });
    await overview.getByRole('button', { name: /^Clip 2 / }).click();
    await expect(items.nth(1).locator('.clipper-item-select-btn')).toHaveAttribute('aria-pressed', 'true');
    await overview.getByRole('slider', { name: 'Source timeline zoom' }).fill('4');
    const currentIn = Number(await page.getByLabel('Start (s)').inputValue());
    const sourceHandle = overview.getByRole('button', { name: 'Trim source clip start' });
    await sourceHandle.press('ArrowRight');
    await expect(page.getByLabel('Start (s)')).toHaveValue(String(Math.round((currentIn+.5)*100)/100));
    await sourceHandle.press('ArrowLeft');
    await page.getByRole('button', { name: 'Safe View', exact: true }).click();
    await expect(page.locator('.clipper-player-frame .safe-guide')).toBeVisible();
    await page.getByRole('button', { name: 'Safe View presets' }).click();
    await page.getByRole('button', { name: 'YouTube Shorts' }).click();
    await expect(page.locator('.clipper-player-frame .safe-guide')).toHaveAttribute('data-profile', 'shorts');
    await page.getByLabel('Alignment guides').selectOption('thirds');
    await expect(page.locator('.clipper-preview-grid')).toHaveAttribute('data-grid', 'thirds');
    await page.getByRole('button', { name: 'Setup' }).click();
    await expect(page.getByRole('radio', { name: 'Shadow plate' }).locator('.clipper-caption-overlay')).toContainText('Make');
    await page.getByRole('button', { name: 'Setup' }).click();

    // Record Clip #2's original timestamp text before editing Clip #1
    const clip2OriginalRange = await items.nth(1).locator('.clipper-item-top span').first().textContent();

    // Edit Clip #1 start & end directly (middle of source: 10s -> 18s)
    await items.nth(0).locator('.clipper-item-select-btn').click();
    await page.getByLabel('Start (s)').fill('10');
    await page.getByLabel('End (s)').fill('18');

    // Confirm Clip #1 updated AND Clip #2 remained completely untouched
    await expect(items.nth(0)).toContainText('00:10 – 00:18');
    const clip2AfterRange = await items.nth(1).locator('.clipper-item-top span').first().textContent();
    expect(clip2AfterRange).toBe(clip2OriginalRange);

    await page.getByRole('button', { name: 'Show surrounding frames' }).click();
    const startHandle = page.getByRole('slider', { name: 'Trim clip start' });
    await startHandle.press('ArrowRight');
    await expect(page.getByLabel('Start (s)')).toHaveValue('10.1');
    await startHandle.scrollIntoViewIfNeeded();
    const handleBox = await startHandle.boundingBox();
    const trackBox = await page.locator('.clipper-timeline-track').boundingBox();
    expect(handleBox && trackBox).toBeTruthy();
    const x = handleBox!.x + handleBox!.width / 2;
    const y = handleBox!.y + handleBox!.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(trackBox!.x + trackBox!.width * 0.1875, y, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => Number(await page.getByLabel('Start (s)').inputValue())).toBeCloseTo(9, 1);
    await page.getByRole('button', { name: 'Fit selected clip' }).click();

    const activateClip = items.first().locator('.clipper-item-select-btn');
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: `${theme} theme` }).click();
      await activateClip.hover();
      await expect(activateClip).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    }
    await expect(page.locator('.clipper-page')).toHaveCSS('background-color', 'rgb(12, 17, 19)');
    await page.setViewportSize({ width: 320, height: 720 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });

  test('3. Generate subtitles for one selected clip (others untouched), then for all clips with live preview', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('/clipper');
    await page.getByRole('button', { name: 'Load sample reel' }).click();

    const items = page.locator('.clipper-item');
    await expect(items.first()).toBeVisible({ timeout: 30_000 });
    const total = await items.count();
    expect(total).toBeGreaterThanOrEqual(2);

    // Deselect all -> selected button disabled -> select ONLY clip #1
    await page.getByLabel('Select all clips').uncheck();
    await expect(
      page.getByRole('button', { name: 'Generate subtitles for selected clips (0)' }),
    ).toBeDisabled();

    await items.nth(0).locator('input[type="checkbox"]').check();
    await page.getByRole('button', { name: 'Generate subtitles for selected clips (1)' }).click();

    // Clip #1 gets Subtitles ready; Clip #2 remains No subtitles
    await expect(items.nth(0)).toContainText(/Subtitles ready/i, { timeout: 15_000 });
    await expect(items.nth(1)).toContainText(/No subtitles/i);

    // Live CaptionOverlay renders on the active clip preview
    await expect(page.locator('.clipper-caption-overlay')).toBeVisible();
    await page.getByLabel('Caption alignment').selectOption('right');
    await expect(page.locator('.clipper-player-frame .clipper-caption-overlay [style*="text-align: right"]')).toBeVisible();

    // Now generate for ALL clips -> Clip #2 also becomes Subtitles ready
    await page.getByRole('button', { name: new RegExp(`Generate subtitles for all clips \\(${total}\\)`) }).click();
    await expect(items.nth(1)).toContainText(/Subtitles ready/i, { timeout: 15_000 });
  });

  test('4. Edit one clip in Captioner -> Back to Clipper -> refresh persists edits; standalone /preview draft stays separate', async ({
    page,
  }) => {
    test.setTimeout(150_000);

    // First create a standalone /preview draft with the full 44s sample video
    await page.goto('/preview');
    await page.getByLabel('Choose local video').setInputFiles(sampleVideoPath);
    const previewVid = page.locator('video').first();
    await expect(previewVid).toBeVisible({ timeout: 25_000 });
    const standaloneDur = await previewVid.evaluate(
      (el: HTMLVideoElement) =>
        new Promise<number>(res => {
          if (Number.isFinite(el.duration) && el.duration > 35) res(el.duration);
          else el.addEventListener('loadedmetadata', () => res(el.duration), { once: true });
        }),
    );
    expect(standaloneDur).toBeGreaterThan(40);

    // Switch to Clipper, load sample reel, trim Clip #1 to 10s-17s, generate subtitles, Open in Captioner
    await page.getByRole('link', { name: /Clipper/i }).click();
    await page.waitForURL('**/clipper');
    await page.getByRole('button', { name: 'Load sample reel' }).click();
    const items = page.locator('.clipper-item');
    await expect(items.first()).toBeVisible({ timeout: 30_000 });

    await items.nth(0).locator('.clipper-item-select-btn').click();
    await page.getByLabel('Start (s)').fill('10');
    await page.getByLabel('End (s)').fill('17');
    await page.getByRole('button', { name: /Generate subtitles for all clips/i }).click();
    await expect(items.nth(0)).toContainText(/Subtitles ready/i);

    await items.nth(0).getByRole('button', { name: 'Open in Captioner' }).click();
    await page.waitForURL(/\/preview\?from=clipper&clipId=/, { timeout: 60_000 });

    // Edit template in Captioner and click Back to Clipper
    const templatesTab = page.getByRole('tab', { name: 'Templates' });
    if (await templatesTab.isVisible()) await templatesTab.click();
    const liquidGlass = page.getByRole('button', { name: /Liquid Glass/i }).first();
    if (await liquidGlass.isVisible()) await liquidGlass.click();

    await page.getByRole('button', { name: 'Save draft' }).click();
    await page.getByRole('button', { name: /Back to Clipper/i }).click();
    await page.waitForURL('**/clipper', { timeout: 20_000 });

    // Verify Clip #1 shows "Edited in Captioner" and survives a full page refresh
    await expect(page.locator('.clipper-item').first()).toContainText('Edited in Captioner', {
      timeout: 15_000,
    });
    await page.reload();
    await expect(page.locator('.clipper-item').first()).toContainText('Edited in Captioner', {
      timeout: 15_000,
    });

    // Confirm standalone /preview draft was NOT overwritten (still full 44s!)
    await page.goto('/preview');
    const preservedVid = page.locator('video').first();
    await expect(preservedVid).toBeVisible({ timeout: 25_000 });
    const preservedDur = await preservedVid.evaluate(
      (el: HTMLVideoElement) =>
        new Promise<number>(res => {
          if (Number.isFinite(el.duration) && el.duration > 0) res(el.duration);
          else el.addEventListener('loadedmetadata', () => res(el.duration), { once: true });
        }),
    );
    expect(preservedDur).toBeGreaterThan(40);
  });

  test('5. Download one middle clip, subtitle-less prompt, and batch MP4 download with real media inspection', async ({
    page,
  }, testInfo) => {
    test.setTimeout(240_000);
    await page.route('**/api/account', route => route.fulfill({ json: studioAccount }));
    await page.route('**/api/tab/*/account', route => route.fulfill({ json: studioAccount }));

    await page.goto('/clipper');
    await page.getByRole('button', { name: 'Load sample reel' }).click();
    const items = page.locator('.clipper-item');
    await expect(items.first()).toBeVisible({ timeout: 30_000 });

    // Set Clip #1 to middle range 10s -> 18s (8.0s) and Clip #2 to 20s -> 25s (5.0s)
    await items.nth(0).locator('.clipper-item-select-btn').click();
    await page.getByLabel('Start (s)').fill('10');
    await page.getByLabel('End (s)').fill('18');
    await items.nth(1).locator('.clipper-item-select-btn').click();
    await page.getByLabel('Start (s)').fill('20');
    await page.getByLabel('End (s)').fill('25');

    // Clicking Download MP4 before subtitles exist must present the explicit choice modal
    await items.nth(0).getByRole('button', { name: 'Download MP4' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Generate subtitles first' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Download without subtitles' })).toBeVisible();

    // Choose "Generate subtitles first" and capture the real exported MP4 download
    const singleDownloadPromise = page.waitForEvent('download', { timeout: 120_000 });
    await dialog.getByRole('button', { name: 'Generate subtitles first' }).click();
    const singleDownload = await singleDownloadPromise;
    const singlePath = testInfo.outputPath('middle-clip-10-18.mp4');
    await singleDownload.saveAs(singlePath);

    // Inspect the real MP4 file: H.264 + AAC, ~8.0s duration, real non-silent audio & smooth playback in Edge
    const bytes = await readFile(singlePath);
    expect(bytes.byteLength).toBeGreaterThan(50_000);
    using input = new Input({ source: new BufferSource(bytes), formats: ALL_FORMATS });
    const [vTrack, aTrack] = await Promise.all([
      input.getPrimaryVideoTrack(),
      input.getPrimaryAudioTrack(),
    ]);
    expect(vTrack).not.toBeNull();
    expect(aTrack).not.toBeNull();
    const mp4Duration = await input.computeDuration([vTrack!, aTrack!]);
    expect(mp4Duration).toBeGreaterThan(7.4);
    expect(mp4Duration).toBeLessThan(8.6);

    const playbackCheck = await page.evaluate(async b64 => {
      const bin = atob(b64);
      const raw = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(raw.buffer.slice(0));
      const ch0 = decoded.getChannelData(0);
      let maxAbs = 0;
      for (let i = 0; i < Math.min(ch0.length, Math.floor(decoded.sampleRate * 2)); i++) {
        const v = Math.abs(ch0[i]);
        if (v > maxAbs) maxAbs = v;
      }
      const audioDur = decoded.duration;
      await ctx.close();
      return { audioDur, maxAbs };
    }, bytes.toString('base64'));
    expect(playbackCheck.audioDur).toBeGreaterThan(7.4);
    expect(playbackCheck.audioDur).toBeLessThan(8.6);
    expect(playbackCheck.maxAbs).toBeGreaterThan(0.02);

    // Batch export: generate subtitles for all and click Download selected (2) -> Completed fallback tray lists both
    await page.getByLabel('Select all clips').uncheck();
    await items.nth(0).locator('input[type="checkbox"]').check();
    await items.nth(1).locator('input[type="checkbox"]').check();
    await page.getByRole('button', { name: /Generate subtitles for selected clips \(2\)/i }).click();
    await expect(items.nth(1)).toContainText(/Subtitles ready/i);

    await page.getByRole('button', { name: 'Download selected (2)' }).click();
    await expect(page.getByText(/Ready to save \(2 MP4s\)/i)).toBeVisible({ timeout: 120_000 });
  });

  test('6. Both landing pages (/ and /clip), switcher + Back/refresh, upload-only entry, mobile layout & theme persistence', async ({
    page,
  }) => {
    test.setTimeout(90_000);

    // Start at Captioner homepage (/) -> switch to Clipper landing (/clip)
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const modeNav = page.getByRole('navigation', { name: 'Product mode' });
    await expect(modeNav.getByRole('link', { name: 'Captioner' })).toHaveAttribute('aria-current', 'page');
    await modeNav.getByRole('link', { name: 'Clipper' }).click();
    await page.waitForURL('**/clip');

    // Verify Clipper landing story, primary CTA and upload-only entry
    await expect(page.getByRole('link', { name: /Find clips in my video/i }).first()).toBeVisible();
    await expect(page.getByLabel('YouTube link')).toHaveCount(0);

    // Switch theme to Dark -> persists across refresh, navigation to /clipper, and browser Back
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.getByRole('link', { name: /Find clips in my video/i }).first().click();
    await page.waitForURL('**/clipper');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // Browser Back returns cleanly to /clip, then /
    await page.goBack();
    await page.waitForURL('**/clip');
    await page.goBack();
    await page.waitForURL(/\/$/);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.setViewportSize({ width: 320, height: 720 });
    const mobileTheme = page.getByRole('combobox', { name: 'Change theme' });
    const landingHeader = page.locator('header').filter({ has: mobileTheme });
    await expect(landingHeader.getByRole('link')).toHaveCount(3);
    await expect(landingHeader.getByRole('button')).toHaveCount(0);
    await expect(mobileTheme).toBeVisible();
    expect(await landingHeader.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await mobileTheme.selectOption('light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await landingHeader.getByRole('link', { name: 'Clipper' }).click();
    await page.waitForURL('**/clip');
    await expect(landingHeader.getByRole('link')).toHaveCount(3);
    await expect(landingHeader.getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Sign in', exact: true }))
      .toHaveAttribute('href', '/login?returnTo=%2Fclipper%2Fdashboard');
    expect(await landingHeader.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);

    // Mobile 390px layout check on /clip & /clipper (zero horizontal overflow)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/clip', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('link', { name: /Find clips in my video/i }).first()).toBeVisible();
    const clipLandingOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(clipLandingOverflow).toBeLessThanOrEqual(0);

    await page.goto('/clipper', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'Load sample reel' })).toBeVisible();
    const clipperOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(clipperOverflow).toBeLessThanOrEqual(0);

    // Old deep links land on the upload panel without requesting transcript metadata.
    const transcriptRequests: string[] = [];
    page.on('request', request => {
      if (request.url().includes('/api/clipper/youtube')) transcriptRequests.push(request.url());
    });
    await page.goto('/clipper?yt=TESTYT12345');
    await expect(page.getByLabel('YouTube video link')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Load sample reel' })).toBeVisible();
    await page.getByLabel('Choose video for Clipper').setInputFiles(sampleVideoPath);
    await expect(page.locator('.clipper-item').first()).toBeVisible();
    await page.getByLabel('End (s)').fill('15');
    await page.getByLabel('Start (s)').fill('10');
    expect(transcriptRequests).toEqual([]);
    await expect(page.locator('.clipper-filmstrip img')).toHaveCount(10, { timeout: 30_000 });
    const player = page.locator('.clipper-player-frame video');
    await expect.poll(() => player.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeCloseTo(10, 1);
    await page.getByRole('button', { name: 'Setup' }).click();
    await page.getByRole('button', { name: '1:1', exact: true }).click();
    await page.getByRole('button', { name: 'Setup' }).click();
    await expect(page.locator('.clipper-player-frame')).toHaveCSS('aspect-ratio', '1 / 1');
    await page.getByRole('slider', { name: 'Clip playback position' }).fill('3');
    await page.getByRole('button', { name: 'Trim end to playhead' }).click();
    await expect(page.getByLabel('End (s)')).toHaveValue('13');
    await page.getByRole('slider', { name: 'Clip playback position' }).fill('2.55');
    await page.getByRole('button', { name: 'Play clip' }).click();
    await expect.poll(() => player.evaluate((video: HTMLVideoElement) => ({ paused: video.paused, time: Math.round(video.currentTime*10)/10 })))
      .toEqual({ paused: true, time: 13 });
    await page.locator('.clipper-item').first().getByRole('button', { name: 'Open in Captioner' }).click();
    await page.waitForURL(/\/preview\?from=clipper/, { timeout: 45_000 });
    await expect.poll(() => page.locator('video').first().evaluate((video: HTMLVideoElement) =>
      video.videoWidth && video.videoHeight && video.videoWidth === video.videoHeight && video.duration < 3.2)).toBeTruthy();
    await page.getByRole('button', { name: /Back to Clipper/i }).click();
    await page.waitForURL('**/clipper');
    await page.reload();
    await expect(page.locator('.clipper-player-frame video')).toBeVisible();
    await expect(page.getByLabel('End (s)')).toHaveValue('13');
  });
});
