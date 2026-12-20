import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { defaultStyle, estimateWordTimings, type Caption, type Editor } from '../../shared/editor';

const storageKey = 'captionroom-editor-mr-finance-demo-v2';

const sampleCaptions: Caption[] = [
  { id: 'c1', start: 0, end: 2.8, text: 'Save paisa for your ghar' },
  { id: 'c2', start: 2.8, end: 5.5, text: 'Make viral video fast' },
  { id: 'c3', start: 5.5, end: 8.0, text: 'Share this secret tip' },
].map(cue => ({ ...cue, words: estimateWordTimings(cue), timingSource: 'estimated' }));

async function seedPreview(page: import('@playwright/test').Page, editor: Editor = { style: defaultStyle, captions: sampleCaptions }) {
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
  }, { key: storageKey, value: editor });
  await page.goto('/preview');
  await expect(page.locator('.frame .video-caption')).toBeVisible();
}

const readSaved = (page: import('@playwright/test').Page) =>
  page.evaluate(key => JSON.parse(localStorage.getItem(key)!) as Editor, storageKey);

test('quick on-word click popover edits word text, emphasis, spotlight, and resets cleanly', async ({ page }) => {
  await seedPreview(page);
  await page.locator('.frame video').evaluate((v: HTMLVideoElement) => { v.pause(); v.currentTime = 0.6; });
  const targetWord = page.locator('.frame .caption-preview-word', { hasText: 'paisa' }).first();
  await expect(targetWord).toBeVisible();
  await targetWord.click();

  const popover = page.getByRole('dialog', { name: /Quick edit word/i });
  await expect(popover).toBeVisible();
  await popover.getByLabel('Word text').fill('rupees');
  await popover.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(async () => (await readSaved(page)).captions[0].text).toBe('Save rupees for your ghar');

  await popover.getByRole('button', { name: 'Strong', exact: true }).click();
  await popover.getByRole('button', { name: /Spotlight/i }).click();
  await expect.poll(async () => {
    const cue = (await readSaved(page)).captions[0];
    return { em: cue.words?.[1].emphasis, scale: cue.words?.[1].style?.scale };
  }).toEqual({ em: 'strong', scale: 1.25 });

  await popover.getByRole('button', { name: 'Reset word', exact: true }).click();
  await expect.poll(async () => {
    const cue = (await readSaved(page)).captions[0];
    return { em: cue.words?.[1].emphasis, style: cue.words?.[1].style };
  }).toEqual({ em: undefined, style: undefined });

  await page.keyboard.press('Escape');
  await expect(popover).toHaveCount(0);
});

test('per-line colors and copy-paste style propagate to next and all lines', async ({ page }) => {
  await seedPreview(page);
  const first = page.locator('.caption-item').first();
  await first.getByRole('button', { name: 'Edit line or word style', exact: true }).click();

  const lineColor = first.getByLabel('Line text color');
  const hiColor = first.getByLabel('Line highlight color');
  await lineColor.fill('#ff3366');
  await hiColor.fill('#00ffcc');

  await expect.poll(async () => (await readSaved(page)).captions[0].style?.color).toBe('#ff3366');
  await expect.poll(async () => (await readSaved(page)).captions[0].style?.highlightColor).toBe('#00ffcc');

  await first.getByRole('button', { name: 'To next', exact: true }).click();
  await expect.poll(async () => (await readSaved(page)).captions[1].style?.color).toBe('#ff3366');
  expect((await readSaved(page)).captions[2].style?.color).toBeUndefined();

  await first.getByRole('button', { name: 'To all', exact: true }).click();
  await expect.poll(async () => (await readSaved(page)).captions[2].style?.highlightColor).toBe('#00ffcc');
});

test('one-click emoji add and one-click remove work globally and per word', async ({ page }) => {
  await seedPreview(page);
  await page.locator('.frame video').evaluate((v: HTMLVideoElement) => { v.pause(); v.currentTime = 0.6; });

  await page.getByRole('button', { name: 'Add emojis', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Remove emojis', exact: true })).toBeVisible();
  await expect(page.locator('.frame .caption-word-emoji').first()).toBeVisible();

  const removeOne = page.getByRole('button', { name: /Remove emoji from/i }).first();
  await removeOne.click({ force: true });
  await expect.poll(async () => (await readSaved(page)).captions[0].words?.filter(w => w.style?.emoji).length).toBeLessThan(2);

  await page.getByRole('button', { name: 'Remove emojis', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Remove emojis', exact: true })).toHaveCount(0);
  await expect.poll(async () => (await readSaved(page)).captions.some(c => c.words?.some(w => w.style?.emoji))).toBe(false);
});

test('custom font upload adds font to My fonts and removes it with fallback', async ({ page }) => {
  await seedPreview(page);
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  const fontInput = page.locator('.custom-font-controls input[type="file"]');
  await fontInput.setInputFiles(resolve('public/caption-fonts/Poppins-Regular.ttf'));

  await expect(page.locator('.custom-font-item', { hasText: /poppins/i })).toBeVisible();
  await expect.poll(async () => (await readSaved(page)).customFonts?.[0]?.id).toMatch(/^cf-/);

  await page.getByRole('button', { name: /Remove font/i }).first().click();
  await expect(page.locator('.custom-font-item')).toHaveCount(0);
});

test('Behind Subject template sets behind layer and resets cleanly when switching templates', async ({ page }) => {
  await seedPreview(page);
  await page.getByRole('button', { name: 'Behind Subject', exact: true }).click();
  await expect.poll(async () => (await readSaved(page)).style.layer).toBe('behind');

  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await expect(page.getByLabel('Caption layer')).toHaveValue('behind');
  await expect(page.getByRole('button', { name: 'Generate subject mask', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Templates', exact: true }).click();
  await page.getByRole('button', { name: 'Shadow plate', exact: true }).click();
  await expect.poll(async () => (await readSaved(page)).style.layer).toBe('front');
});
