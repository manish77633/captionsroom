import { expect, test } from '@playwright/test';

test.describe('Landing below-hero sections & responsive audit', () => {
  test('Desktop 1440px: hero preserved, all 5 interactive sections, keyboard modal Escape + focus return, zero overflow', async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Hero untouched
    await expect(page.getByRole('heading', { level: 1, name: /Good captions change the cut/i })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Interactive Captionroom editor' })).toBeVisible();

    // Section 1: Choose your starting point (equal-height side-by-side cards)
    await expect(page.getByRole('heading', { name: 'Start with a clip or a full video.' })).toBeVisible();
    const startCards = page.locator('#starting-point article');
    await expect(startCards).toHaveCount(2);
    const [boxA, boxB] = await Promise.all([startCards.nth(0).boundingBox(), startCards.nth(1).boundingBox()]);
    expect(boxA && boxB).toBeTruthy();
    expect(Math.abs(boxA!.height - boxB!.height)).toBeLessThanOrEqual(2);
    expect(Math.abs(boxA!.y - boxB!.y)).toBeLessThanOrEqual(2);

    // Interactive style control inside Captioner card
    await page.getByLabel('Captioner demo font').selectOption('Poppins');
    const clipDemo = page.getByRole('group', { name: 'Clipper demo clips' });
    await clipDemo.getByRole('button', { name: /Plan your home loan/ }).click();
    await expect(clipDemo.getByRole('button', { name: /Plan your home loan/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByLabel('Source clip timeline')).toContainText('11s selected');
    await clipDemo.getByRole('button', { name: /Get in touch/ }).click();
    await expect(page.getByLabel('Source clip timeline')).toContainText('10s selected');
    await page.getByRole('button', { name: 'L', exact: true }).click();

    // Section 2: Follow one clip through the workflow (keyboard & click, stationary video frame)
    const wfHeading = page.getByRole('heading', { name: 'From raw footage to a finished reel.' });
    await wfHeading.scrollIntoViewIfNeeded();
    // Wait for section reveal transition to settle before measuring stationary video frame coordinates
    await page.waitForTimeout(450);
    const frameLocator = page.locator('#workflow img[alt="Sample creator reel preview"]');
    const findTab = page.getByRole('tab', { name: /Find the moment/i });
    await findTab.scrollIntoViewIfNeeded();
    await findTab.focus();
    const framePosition = () => frameLocator.evaluate(frame => {
      const box = frame.getBoundingClientRect();
      const section = frame.closest('#workflow')!.getBoundingClientRect();
      return { x: box.x - section.x, y: box.y - section.y };
    });
    const frameBox1 = await framePosition();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: /Refine the captions/i })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Trimmed clip · starts at 00:00')).toBeVisible();
    const frameBox2 = await framePosition();
    expect(Math.abs(frameBox1!.x - frameBox2!.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(frameBox1!.y - frameBox2!.y)).toBeLessThanOrEqual(2);

    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: /Export the reel/i })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Rendering captioned MP4')).toBeVisible();

    // Section 3: Animated template gallery (4 cards, click modal, Escape closes & returns focus)
    const galleryHeading = page.getByRole('heading', { name: 'Find your caption style.' });
    await galleryHeading.scrollIntoViewIfNeeded();
    const templateTrigger = page.getByRole('button', { name: 'Preview Liquid Glass template' });
    await templateTrigger.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('link', { name: /Try sample editor/i })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(templateTrigger).toBeFocused();

    // Section 4: Export and delivery (4 formats selectable)
    const deliveryHeading = page.getByRole('heading', { name: 'Ready for the next cut.' });
    await deliveryHeading.scrollIntoViewIfNeeded();
    await page.getByRole('radio', { name: /SRT/i }).click();
    await expect(page.getByRole('link', { name: /Export SRT in sample editor/i })).toBeVisible();
    await page.getByRole('radio', { name: /ASS/i }).click();
    await expect(page.getByRole('link', { name: /Export ASS in sample editor/i })).toBeVisible();

    // Section 5: 4 FAQs + Closing CTA + Compact footer
    const faqHeading = page.getByRole('heading', { name: 'Common questions' });
    await faqHeading.scrollIntoViewIfNeeded();
    await expect(page.locator('#faq button[aria-expanded]')).toHaveCount(4);
    await page.getByRole('button', { name: 'What if a transcript is unavailable?' }).click();
    await expect(page.getByText(/suggest ranges using audio activity/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your next reel starts here.' })).toBeVisible();
    const footerNav = page.getByRole('navigation', { name: 'Footer navigation' });
    for (const label of ['Studio', 'Clipper', 'Templates', 'FAQ']) {
      await expect(footerNav.getByRole('link', { name: label })).toBeVisible();
    }

    // Zero horizontal overflow
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    // Save desktop visual review screenshot (below-hero focus)
    await page.screenshot({ path: testInfo.outputPath('landing_desktop_1440.png'), fullPage: true });
  });

  test('Tablet 1024px: 2-column template gallery and zero horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const cards = page.locator('#templates button[aria-label^="Preview "]');
    await expect(cards).toHaveCount(4);
    const [c0, c1, c2] = await Promise.all([
      cards.nth(0).boundingBox(),
      cards.nth(1).boundingBox(),
      cards.nth(2).boundingBox(),
    ]);
    // 2 columns: c0 and c1 share a row; c2 is on the second row
    expect(Math.abs(c0!.y - c1!.y)).toBeLessThanOrEqual(4);
    expect(c2!.y).toBeGreaterThan(c0!.y + 100);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('Mobile 390px + prefers-reduced-motion: stacked cards, completed states, >=44px tap targets, zero overflow', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const startCards = page.locator('#starting-point article');
    const [m0, m1] = await Promise.all([startCards.nth(0).boundingBox(), startCards.nth(1).boundingBox()]);
    expect(m1!.y).toBeGreaterThan(m0!.y + 100);

    // Reduced-motion immediately renders completed visible sections
    const opacity = await page.locator('#starting-point').evaluate(el => Number(getComputedStyle(el).opacity));
    expect(opacity).toBe(1);

    // Check tap targets >= 44px on mobile CTA and FAQ triggers
    const ctaBox = await page.getByRole('link', { name: /Try sample editor/i }).last().boundingBox();
    expect(ctaBox!.height).toBeGreaterThanOrEqual(44);
    const faqBox = await page.getByRole('button', { name: 'Can I try without an account?' }).boundingBox();
    expect(faqBox!.height).toBeGreaterThanOrEqual(44);

    // Zero horizontal overflow on 390px phone
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test('Landing control hover colors, swatches and navigation in both themes', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const theme of ['Light', 'Dark']) {
    await page.goto('/');
    await page.getByRole('button', { name: theme + ' theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
    const nav = page.getByRole('navigation', { name: 'Product mode' });
    for (const name of ['Captioner', 'Clipper']) {
      const link = nav.getByRole('link', { name });
      expect((await link.boundingBox())!.width).toBeGreaterThanOrEqual(100);
      await link.hover();
      await expect(link).toHaveCSS('color', 'rgb(255, 255, 255)');
    }
    await page.locator('header').first().screenshot({ path: testInfo.outputPath(theme + '-captioner-navbar.png') });
    const swatches = page.getByRole('group', { name: 'Captioner demo accent' });
    const teal = swatches.getByRole('button', { name: 'Teal' });
    await teal.hover();
    await expect(teal).toHaveCSS('background-color', 'rgb(14, 116, 144)');
    await expect(teal).toHaveCSS('width', '30px');
    await expect(teal).toHaveCSS('height', '30px');
    await teal.click();
    await expect(teal).toHaveAttribute('aria-pressed', 'true');
    await swatches.screenshot({ path: testInfo.outputPath(theme + '-accent.png') });
    const step = page.getByRole('tab', { name: /Refine the captions/i });
    await step.hover();
    await expect(step.locator('strong')).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(step.locator('small')).toHaveCSS('color', 'rgb(255, 255, 255)');
    expect(await step.evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy();
    await page.getByRole('tablist', { name: 'Clip workflow steps' }).screenshot({ path: testInfo.outputPath(theme + '-workflow.png') });
    const format = page.getByRole('radio', { name: /SRT/i });
    await format.hover();
    await expect(format).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(format.getByText('.srt')).toHaveCSS('color', 'rgb(255, 255, 255)');
    await page.getByRole('radiogroup').screenshot({ path: testInfo.outputPath(theme + '-formats.png') });
    await format.click();
    await expect(format).toHaveAttribute('aria-checked', 'true');
    await page.goto('/clip');
    const open = page.getByRole('link', { name: 'Open Clipper', exact: true });
    await expect(open).toHaveCSS('color', 'rgb(255, 255, 255)');
    await open.hover();
    await expect(open).toHaveCSS('color', 'rgb(255, 255, 255)');
    await page.locator('header').first().screenshot({ path: testInfo.outputPath(theme + '-clipper-navbar.png') });
    await page.getByRole('navigation', { name: 'Product mode' }).getByRole('link', { name: 'Captioner' }).hover();
    await expect(page.getByRole('navigation', { name: 'Product mode' }).getByRole('link', { name: 'Captioner' })).toHaveCSS('color', 'rgb(255, 255, 255)');
    await page.setViewportSize({ width: 320, height: 720 });
    for (const route of ['/clip', '/']) {
      await page.goto(route);
      await expect(page.getByRole('combobox', { name: 'Change theme' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
      await page.locator('header').first().screenshot({ path: testInfo.outputPath(theme + (route === '/' ? '-captioner-mobile.png' : '-clipper-mobile.png')) });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  }
});
