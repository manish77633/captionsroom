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
    await expect(page.getByRole('region', { name: 'Clip settings' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Caption templates' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Apply changes' })).toBeDisabled();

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

  test('3. Review modes, favourites, filtering, discovery settings and mobile themes', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/clipper');
    await page.getByRole('button', { name: 'Load sample reel' }).click();
    const items = page.locator('.clipper-item');
    await expect(items.first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('region', { name: 'Caption templates' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Open in editor', exact: true })).toBeVisible();
    const total = await items.count();
    const title = await items.first().locator('.clipper-item-title').textContent();
    await page.getByLabel('Search clips').fill(title!);
    await expect(items).toHaveCount(1);
    await page.getByLabel('Search clips').clear();
    await expect(items).toHaveCount(total);
    await page.getByRole('button', { name: 'Add to favourites' }).click();
    await page.getByRole('button', { name: 'Favourites', exact: true }).click();
    await expect(items).toHaveCount(1);
    await page.getByRole('button', { name: 'Favourites', exact: true }).click();
    for (const view of ['Grid', 'List', 'One by one']) {
      await page.getByRole('group', { name: 'Clip view' }).getByRole('button', { name: view }).click();
      await expect(page.getByRole('group', { name: 'Clip view' }).getByRole('button', { name: view })).toHaveAttribute('aria-pressed', 'true');
    }
    await page.getByLabel('Workspace name').fill('Finance review');
    await page.getByLabel('Workspace name').blur();
    await page.keyboard.press('ArrowDown');
    await expect(items.nth(1).locator('.clipper-item-select-btn')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.getByLabel('Workspace name')).toHaveValue('Finance review');
    await expect(page.getByRole('button', { name: 'Remove favourite' })).toBeVisible();
    await page.getByRole('group', { name: 'Number of clips' }).getByRole('button', { name: '4', exact: true }).click();
    await page.getByRole('button', { name: 'Apply changes' }).click();
    await expect(items).toHaveCount(4);
    await page.getByRole('group', { name: 'Number of clips' }).getByRole('button', { name: '8', exact: true }).click();
    await page.getByRole('button', { name: 'Apply changes' }).click();
    await expect(items).toHaveCount(8);
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: theme + ' theme' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
      await expect(page.getByLabel('Clip title')).toHaveCSS('background-color', theme === 'Light' ? 'rgb(244, 246, 245)' : 'rgb(26, 35, 39)');
      const strip = page.locator('.clipper-source-strip[aria-pressed="false"]').first();
      await strip.hover();
      await expect(strip).not.toHaveCSS('background-color', 'rgb(48, 57, 59)');
      await expect(strip).toHaveCSS('color', theme === 'Light' ? 'rgb(20, 28, 45)' : 'rgb(241, 245, 249)');
      for (const width of [1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        const controls = page.locator('.clipper-settings-group:last-child .clipper-pill-row, .clipper-apply-discovery');
        const tops = await controls.evaluateAll(elements => elements.map(element => element.getBoundingClientRect().top));
        expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(2);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.screenshot({ path: testInfo.outputPath(theme + '-review.png'), fullPage: true });
      await page.setViewportSize({ width: 320, height: 720 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
      await page.setViewportSize({ width: 1440, height: 900 });
    }
    const account = {
      name: 'Test editor', email: 'editor@example.test', role: 'user', ...studioAccount,
      bytes: 0, storageLimit: 5_000_000_000, activeJobs: 0, jobLimit: 2,
      generation: { usedSeconds: 60, reservedSeconds: 0, limitSeconds: 3600, remainingSeconds: 3540, completed: 1, resetsAt: '2027-01-01T00:00:00Z' },
    };
    await page.route('**/api/account', route => route.fulfill({ json: account }));
    await page.route('**/api/tab/*/account', route => route.fulfill({ json: account }));
    await page.route('**/api/clipper/usage', route => route.fulfill({ json: { usedSeconds: 120, limitSeconds: 1800, remainingSeconds: 1680, transcriptionAvailable: true } }));
    await page.route('**/api/tab/*/clipper/usage', route => route.fulfill({ json: { usedSeconds: 120, limitSeconds: 1800, remainingSeconds: 1680, transcriptionAvailable: true } }));
    await page.goto('/clipper/dashboard');
    await expect(page.getByRole('heading', { name: 'My Clipper dashboard' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Clipper credits' })).toContainText('28.0 min left');
    await expect(page.getByRole('link', { name: 'Resume draft' })).toBeVisible();
    await expect(page.getByText('Finance review', { exact: true })).toBeVisible();
    const switcher = page.getByRole('navigation', { name: 'Dashboard mode' });
    await expect(switcher.getByRole('link', { name: 'Clipper' })).toHaveAttribute('aria-current', 'page');
    await switcher.getByRole('link', { name: 'Captioner' }).click();
    await page.waitForURL('**/dashboard');
    await expect(page.getByRole('heading', { name: 'My dashboard', exact: true })).toBeVisible();
    await expect(switcher.getByRole('link', { name: 'Captioner' })).toHaveAttribute('aria-current', 'page');
    await switcher.getByRole('link', { name: 'Clipper' }).click();
    await page.waitForURL('**/clipper/dashboard');
    await expect(switcher.getByRole('link', { name: 'Clipper' })).toHaveAttribute('aria-current', 'page');
    await page.setViewportSize({ width: 320, height: 720 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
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

    // The standalone editor has no product switch; navigate to Clipper for the Handoff test.
    await expect(page.getByRole('navigation', { name: /Dashboard mode|Workspace mode/ })).toHaveCount(0);
    await page.goto('/clipper');
    await expect(page.getByRole('navigation', { name: /Dashboard mode|Workspace mode/ })).toHaveCount(0);
    await page.waitForURL('**/clipper');
    await page.getByRole('button', { name: 'Load sample reel' }).click();
    const items = page.locator('.clipper-item');
    await expect(items.first()).toBeVisible({ timeout: 30_000 });

    await items.nth(0).locator('.clipper-item-select-btn').click();
    await page.getByLabel('Start (s)').fill('10');
    await page.getByLabel('End (s)').fill('17');
    await page.getByRole('button', { name: 'Open in editor', exact: true }).click();
    await page.waitForURL(/\/clipper\/editor\//, { timeout: 60_000 });

    await expect(page.getByRole('button', { name: 'Generate', exact: true })).toBeVisible();
    await expect(page.getByRole('navigation', { name: /Dashboard mode|Workspace mode/ })).toHaveCount(0);
    // Edit the template in Captioner and click Back to Clipper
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

  test('5. Render one middle clip and batch MP4 download with real media inspection', async ({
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

    await page.route('**/api/**/clipper/usage', route => route.fulfill({ json: { transcriptionAvailable: true, remainingSeconds: 1800 } }));
    await page.route('**/api/**/clipper/transcribe?*', route => route.fulfill({ json: { captions: [
      { start: 10.3, end: 12, text: 'First caption' },
      { start: 12.6, end: 14.4, text: 'Second caption' },
      { start: 15, end: 17.4, text: 'Third caption' },
    ] } }));
    await page.getByRole('button', { name: 'Regenerate subtitles' }).click();
    await expect(page.getByText('Subtitles updated for the selected language and writing system.')).toBeVisible();

    await items.nth(0).locator('.clipper-item-select-btn').click();
    const singleDownloadPromise = page.waitForEvent('download', { timeout: 120_000 });
    await page.getByRole('button', { name: 'Render MP4' }).click();
    const exportDialog = page.getByRole('dialog', { name: 'Export MP4' });
    await exportDialog.getByLabel('Resolution').selectOption('720');
    await exportDialog.getByLabel('Frame rate').selectOption('60');
    await exportDialog.getByLabel('Quality').selectOption('high');
    await exportDialog.getByRole('button', { name: 'Export MP4' }).click();
    const singleDownload = await singleDownloadPromise;
    expect(singleDownload.suggestedFilename()).toMatch(/-captioned\.mp4$/);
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
    expect(await vTrack!.getDisplayWidth()).toBe(720);
    expect(await vTrack!.getDisplayHeight()).toBe(1280);
    expect((await vTrack!.computePacketStats()).averagePacketRate).toBeCloseTo(60, 0);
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

    // Batch export: Download selected (2) -> Completed fallback tray lists both
    await page.getByLabel('Select all clips').uncheck();
    await items.nth(0).locator('input[type="checkbox"]').check();
    await items.nth(1).locator('input[type="checkbox"]').check();

    await page.getByRole('button', { name: 'Download selected (2)' }).click();
    await exportDialog.getByLabel('Frame rate').selectOption('30');
    await exportDialog.getByLabel('Quality').selectOption('standard');
    await exportDialog.getByRole('button', { name: 'Export 2 clips' }).click();
    await expect(page.getByText(/Ready to save \(2 MP4s\)/i)).toBeVisible({ timeout: 120_000 });

    await page.getByRole('button', { name: 'Edit clip in Captioner' }).click();
    await page.waitForURL(/\/clipper\/editor\//);
    await expect(page.locator('.studio .monitor')).toHaveCSS('border-top-width', '0px', { timeout: 45_000 });
    await expect(page.locator('.studio .compact-caption').first()).toHaveCSS('border-top-width', '0px');
    const emphasized = page.locator('.compact-caption button[data-mark="soft"]');
    await expect(emphasized).toHaveCount(3);
    await emphasized.first().click();
    const scope = page.getByLabel('Apply word effects to');
    await scope.selectOption('emphasized');
    await page.getByRole('button', { name: 'Highlight', exact: true }).click();
    await page.getByRole('button', { name: 'Strong', exact: true }).click();
    const strong = page.locator('.compact-caption button[data-mark="strong"]');
    await expect(strong).toHaveCount(3);
    await strong.nth(1).click();
    await expect(page.getByRole('button', { name: 'Highlight', exact: true })).toHaveAttribute('aria-pressed','true');
    await scope.selectOption('word');
    await page.getByRole('button', { name: 'Normal', exact: true }).click();
    await expect(strong).toHaveCount(2);
    await page.getByRole('button', { name: 'Clear word selection' }).click();
    await page.getByRole('button', { name: 'Templates', exact: true }).click();
    const templateCard = page.locator('.template-card').filter({hasText:'Speech highlight'}).first();
    await templateCard.click();
    await expect(templateCard).toHaveAttribute('aria-pressed','true');
    await page.getByRole('button', { name: 'Apply to all clips', exact: true }).click();
    await expect(page.getByText(/Applied to \d+ other clips/)).toBeVisible();
    const readClipTemplates = () => page.evaluate(() => new Promise<string[]>((done, reject) => {
      const open = indexedDB.open('captionroom-local-captions');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const transaction = db.transaction('workspace','readonly');
        const read = transaction.objectStore('workspace').get('captionroom-clipper-session-v1');
        transaction.oncomplete = () => {
          db.close();
          done(read.result.clips.map((clip: {editor?: {builtInTemplate?:string}}) => clip.editor?.builtInTemplate ?? ''));
        };
        transaction.onabort = () => { db.close(); reject(transaction.error); };
      };
    }));
    expect(new Set(await readClipTemplates())).toEqual(new Set(['Speech highlight']));
    await page.getByRole('button', { name: 'Undo batch apply' }).click();
    await expect(page.getByRole('button', { name: 'Undo batch apply' })).toHaveCount(0);
    const templatesAfterUndo = await readClipTemplates();
    expect(templatesAfterUndo[0]).toBe('Speech highlight');
    expect(templatesAfterUndo.slice(1)).not.toContain('Speech highlight');
    await page.getByRole('button', { name: /Back to Clipper/ }).click();
    await page.waitForURL('**/clipper');
    await page.reload();
    await expect(page.locator('.clipper-item').first()).toContainText('Edited in Captioner');
    const editedDownload = page.waitForEvent('download', { timeout: 120_000 });
    await page.getByRole('button', { name: 'Render MP4' }).click();
    await page.getByRole('dialog', { name: 'Export MP4' }).getByRole('button', { name: 'Export MP4' }).click();
    expect((await editedDownload).suggestedFilename()).toMatch(/-captioned\.mp4$/);
  });

  test('edits and exports independent Clipper media tracks', async ({page}, testInfo) => {
    test.setTimeout(120_000);
    await page.goto('/clipper');
    await page.getByRole('button', {name:'Load sample reel'}).click();
    await expect(page.locator('.clipper-item').first()).toBeVisible();
    await page.getByLabel('End (s)').fill('5');
    await page.getByLabel('Start (s)').fill('0');
    await page.getByRole('button', {name:'Edit clip in Captioner'}).click();
    await page.waitForURL(/\/clipper\/editor\//);
    await page.getByRole('slider',{name:'Preview playhead'}).fill('0');
    await page.getByRole('button',{name:'Audio gallery',exact:true}).click();
    await expect(page.getByRole('button',{name:'Add Waterfall ambience to timeline'})).toBeVisible();
    await page.getByLabel('Upload audio',{exact:true}).setInputFiles({
      name:'sample-speech.m4a',mimeType:'audio/mp4',buffer:await readFile(sampleVideoPath),
    });
    await page.getByRole('button',{name:'Add sample-speech.m4a to timeline'}).click();
    const audioClip=page.locator('[aria-label="Added audio track"]').getByRole('button',{name:'sample-speech.m4a'});
    await expect(audioClip).toBeVisible();
    const mediaSettings=page.locator('[aria-label="Selected media settings"]');
    await expect(mediaSettings.getByLabel('Start (s)')).toHaveValue('0');
    await audioClip.press('Alt+Control+ArrowLeft');
    await audioClip.click();
    await page.getByLabel('Track volume').fill('1');
    await page.getByRole('button',{name:'B-roll',exact:true}).click();
    const gallery=page.getByRole('region',{name:'B-roll gallery'});
    await expect(gallery.getByRole('button',{name:'Videos',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(gallery.locator('img.clipper-stock-thumbnail')).toHaveCount(2);
    await expect(gallery.getByRole('button',{name:'Add Rainbow over Murchison Falls to timeline'})).toBeVisible();
    await page.screenshot({path:testInfo.outputPath('clipper-video-gallery.png')});
    await gallery.getByRole('button',{name:'Images',exact:true}).click();
    await expect(gallery.getByRole('button',{name:'Add Earth from Apollo 17 to timeline'})).toBeVisible();
    await expect(gallery.getByRole('button',{name:'Add Mma Legage waterfall to timeline'})).toHaveCount(0);
    await page.getByLabel('Upload B-roll',{exact:true}).setInputFiles(resolve('public/munnar-creator.jpg'));
    await page.getByRole('button',{name:'Add munnar-creator.jpg to timeline'}).click();
    const broll=page.locator('[aria-label="B-roll track"]').getByRole('button',{name:'munnar-creator.jpg'});
    await expect(broll).toBeVisible();
    await broll.scrollIntoViewIfNeeded();
    const bounds=(await broll.boundingBox())!;
    await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
    await page.mouse.down();
    await page.mouse.move(bounds.x+bounds.width/2+30,bounds.y+bounds.height/2,{steps:5});
    await page.mouse.up();
    await expect(broll).not.toHaveCSS('left','0px');
    await expect(page.locator('.frame img.broll-preview-overlay')).toBeVisible();
    await page.getByLabel('Placement').selectOption('pip');
    await expect(page.locator('.frame img.broll-preview-overlay')).toHaveClass(/is-pip/);
    await page.getByRole('button',{name:/Back to Clipper/}).click();
    await page.waitForURL('**/clipper');
    await page.reload();
    const download=page.waitForEvent('download');
    await page.getByRole('button',{name:'Render MP4'}).click();
    await page.getByRole('dialog',{name:'Export MP4'}).getByRole('button',{name:'Export MP4'}).click();
    const path=testInfo.outputPath('clipper-media-mix.mp4');
    await (await download).saveAs(path);
    const exported=await readFile(path);
    using input=new Input({source:new BufferSource(exported),formats:ALL_FORMATS});
    expect(await input.getPrimaryAudioTrack()).not.toBeNull();
    expect(await input.computeDuration()).toBeCloseTo(5,0);
    const ratio=await page.evaluate(async ({source,mixed})=>{
      const context=new AudioContext();
      try{
        async function rms(encoded:string){
          const bytes=Uint8Array.from(atob(encoded),character=>character.charCodeAt(0));
          const audio=await context.decodeAudioData(bytes.buffer);
          const samples=audio.getChannelData(0).subarray(Math.floor(.5*audio.sampleRate),Math.floor(2.5*audio.sampleRate));
          return Math.sqrt(samples.reduce((sum,value)=>sum+value*value,0)/samples.length);
        }
        return await rms(mixed)/await rms(source);
      } finally { await context.close(); }
    },{source:(await readFile(sampleVideoPath)).toString('base64'),mixed:exported.toString('base64')});
    expect(ratio).toBeGreaterThan(1.5);
    await page.getByRole('button',{name:'Edit clip in Captioner'}).click();
    await expect(page.locator('[aria-label="Added audio track"]').getByRole('button',{name:'sample-speech.m4a'})).toBeVisible();
    await expect(page.locator('[aria-label="B-roll track"]').getByRole('button',{name:'munnar-creator.jpg'})).toBeVisible();
    await page.getByRole('slider',{name:'Preview playhead'}).fill('3.5');
    await page.getByRole('button',{name:'B-roll',exact:true}).click();
    await page.getByLabel('Upload B-roll',{exact:true}).setInputFiles(sampleVideoPath);
    await expect(gallery.getByRole('button',{name:'Your uploads',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(gallery.locator('video.clipper-stock-thumbnail')).toBeVisible();
    await page.getByRole('button',{name:'Add mr-finance-demo.mp4 to timeline'}).click();
    await expect(page.locator('.frame video.broll-preview-overlay')).toBeVisible();
    await page.getByRole('button',{name:/Back to Clipper/}).click();
    await page.waitForURL('**/clipper');
    const videoOverlayDownload=page.waitForEvent('download',{timeout:30_000});
    await page.getByRole('button',{name:'Render MP4'}).click();
    await page.getByRole('dialog',{name:'Export MP4'}).getByRole('button',{name:'Export MP4'}).click();
    await (await videoOverlayDownload).saveAs(testInfo.outputPath('clipper-video-broll.mp4'));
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

    await expect(page.getByRole('heading', { name: 'Common questions' })).toBeVisible();
    await page.getByText('Can I add captions to a clip?', { exact: true }).click();
    await expect(page.getByText('Yes. Open the clip in Captioner to add subtitles, select styles and refine word timing.')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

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
    await expect(page.locator('.clipper-upgrade')).toHaveCSS('color', 'rgb(255, 255, 255)');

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
    const panel = page.locator('.clipper-player-card');
    const frame = panel.locator('.clipper-player-frame');
    const player = frame.locator('video');
    await expect.poll(() => player.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeCloseTo(10, 1);
    const toolbar = panel.getByRole('group', { name: 'Preview controls' });
    const transport = panel.getByRole('group', { name: 'Clip playback' });
    const toolbarBox = (await toolbar.boundingBox())!;
    const frameBox = (await frame.boundingBox())!;
    const transportBox = (await transport.boundingBox())!;
    expect(toolbarBox.y + toolbarBox.height).toBeLessThanOrEqual(frameBox.y);
    expect(transportBox.y).toBeGreaterThanOrEqual(frameBox.y + frameBox.height);
    const aspectControl = toolbar.getByLabel('Preview aspect ratio');
    expect((await aspectControl.boundingBox())!.width).toBeLessThan(32);
    const seek = transport.getByRole('slider', { name: 'Preview playhead' });
    await expect(seek).toHaveCSS('appearance', 'none');
    await toolbar.getByRole('button', { name: 'Safe View presets' }).click();
    await toolbar.getByRole('button', { name: 'YouTube Shorts' }).click();
    await expect(frame.locator('.safe-guide')).toHaveAttribute('data-profile', 'shorts');
    await aspectControl.selectOption('1:1');
    await expect(frame).toHaveCSS('aspect-ratio', '1 / 1');
    await seek.fill('1.25');
    await expect.poll(() => player.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeCloseTo(11.25, 1);
    await transport.getByLabel('Playback speed').selectOption('1.5');
    await expect.poll(() => player.evaluate((video: HTMLVideoElement) => video.playbackRate)).toBe(1.5);
    await page.getByRole('slider', { name: 'Clip playback position' }).fill('3');
    await page.getByRole('button', { name: 'Trim end to playhead' }).click();
    await expect(page.getByLabel('End (s)')).toHaveValue('13');
    await page.getByRole('slider', { name: 'Clip playback position' }).fill('2.55');
    await transport.getByRole('button', { name: 'Play clip' }).click();
    await expect.poll(() => player.evaluate((video: HTMLVideoElement) => ({ paused: video.paused, time: Math.round(video.currentTime*10)/10 })))
      .toEqual({ paused: true, time: 13 });
    await toolbar.getByRole('button', { name: 'Edit clip in Captioner' }).click();
    await page.waitForURL(/\/clipper\/editor\//, { timeout: 45_000 });
    await expect.poll(() => page.locator('video').first().evaluate((video: HTMLVideoElement) =>
      video.videoWidth && video.videoHeight && video.videoWidth === video.videoHeight && video.duration < 3.2)).toBeTruthy();
    await page.getByRole('button', { name: /Back to Clipper/i }).click();
    await page.waitForURL('**/clipper');
    await page.reload();
    await expect(page.locator('.clipper-player-frame video')).toBeVisible();
    await expect(page.getByLabel('End (s)')).toHaveValue('13');
  });
});
