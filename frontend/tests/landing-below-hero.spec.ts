import { expect, test } from '@playwright/test';

const artifactDir =
  'C:/Users/thasa/.gemini/antigravity/brain/74862c00-75bf-4b23-9b40-c070280e3924';

test.describe('Landing below-hero sections & responsive audit', () => {
  test('Desktop 1440px: hero preserved, all 6 interactive sections, keyboard modal Escape + focus return, zero overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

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
    await page.getByRole('button', { name: 'L', exact: true }).click();

    // Section 2: Follow one clip through the workflow (keyboard & click, stationary video frame)
    const wfHeading = page.getByRole('heading', { name: 'From raw footage to a finished reel.' });
    await wfHeading.scrollIntoViewIfNeeded();
    // Wait for section reveal transition to settle before measuring stationary video frame coordinates
    await page.waitForTimeout(450);
    const frameLocator = page.locator('#workflow img[alt="Sample creator reel preview"]');
    const frameBox1 = await frameLocator.boundingBox();
    const findTab = page.getByRole('tab', { name: /Find the moment/i });
    await findTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: /Refine the captions/i })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Trimmed clip · starts at 00:00')).toBeVisible();
    const frameBox2 = await frameLocator.boundingBox();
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

    // Section 4: YouTube link split card (available + unavailable states & export note)
    const ytHeading = page.getByRole('heading', { name: 'Start with a YouTube link.' });
    await ytHeading.scrollIntoViewIfNeeded();
    await expect(
      page.getByText('For MP4 export, open the selected range with your original video file.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Hindi', exact: true }).click();
    await expect(page.getByText(/अपना घर खरीदने का सपना/)).toBeVisible();
    await page.getByRole('button', { name: /00:24 – 00:36/ }).click();
    await expect(page.getByText('Start: 00:24')).toBeVisible();
    await page.getByRole('button', { name: 'Transcript unavailable' }).click();
    await expect(page.getByText(/Transcript unavailable — preview stays open/i)).toBeVisible();

    // Section 5: Export and delivery (4 formats selectable)
    const deliveryHeading = page.getByRole('heading', { name: 'Ready for the next cut.' });
    await deliveryHeading.scrollIntoViewIfNeeded();
    await page.getByRole('radio', { name: /SRT/i }).click();
    await expect(page.getByRole('link', { name: /Export SRT in sample editor/i })).toBeVisible();
    await page.getByRole('radio', { name: /ASS/i }).click();
    await expect(page.getByRole('link', { name: /Export ASS in sample editor/i })).toBeVisible();

    // Section 6: 4 FAQs + Closing CTA + Compact footer
    const faqHeading = page.getByRole('heading', { name: 'Common questions' });
    await faqHeading.scrollIntoViewIfNeeded();
    await expect(page.locator('#faq button[aria-expanded]')).toHaveCount(4);
    await page.getByRole('button', { name: 'What if a transcript is unavailable?' }).click();
    await expect(page.getByText(/switches cleanly to manual selection/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your next reel starts here.' })).toBeVisible();
    const footerNav = page.getByRole('navigation', { name: 'Footer navigation' });
    for (const label of ['Studio', 'Clipper', 'Templates', 'FAQ']) {
      await expect(footerNav.getByRole('link', { name: label })).toBeVisible();
    }

    // Zero horizontal overflow
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    // Save desktop visual review screenshot (below-hero focus)
    await page.screenshot({ path: `${artifactDir}/landing_desktop_1440.png`, fullPage: true });
  });

  test('Tablet 1024px: 2-column template gallery and zero horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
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
    await page.goto('/', { waitUntil: 'networkidle' });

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
