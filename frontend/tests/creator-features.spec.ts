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

test('video word edits inline and left word opens its docked inspector edits word text, emphasis, spotlight, and resets cleanly', async ({ page }) => {
  await seedPreview(page);
  await page.locator('.frame video').evaluate((v: HTMLVideoElement) => { v.pause(); v.currentTime = 0.6; });
  const targetWord = page.locator('.frame .caption-preview-word', { hasText: 'paisa' }).first();
  await expect(targetWord).toBeVisible();
  await targetWord.click();
  await expect(page.getByLabel('Edit caption on video')).toBeVisible();
  await expect(page.getByRole('region',{name:/Quick edit word/i})).toHaveCount(0);
  await page.locator('.frame-caption-editor').getByText('Cancel').click();
  await page.locator('.compact-caption').first().getByRole('group',{name:'Words in caption'}).getByRole('button',{name:'paisa',exact:true}).click();

  const popover = page.getByRole('region', { name: /Quick edit word/i });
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

  const settings = page.getByRole('region',{name:'Caption settings'});
  const lineColor = settings.getByLabel('Line text color');
  const hiColor = settings.getByLabel('Line highlight color');
  await lineColor.fill('#ff3366');
  await hiColor.fill('#00ffcc');

  await expect.poll(async () => (await readSaved(page)).captions[0].style?.color).toBe('#ff3366');
  await expect.poll(async () => (await readSaved(page)).captions[0].style?.highlightColor).toBe('#00ffcc');

  await settings.getByRole('button', { name: 'To next', exact: true }).click();
  await expect.poll(async () => (await readSaved(page)).captions[1].style?.color).toBe('#ff3366');
  expect((await readSaved(page)).captions[2].style?.color).toBeUndefined();

  await settings.getByRole('button', { name: 'To all', exact: true }).click();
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

test('Head Accent command keeps the whole line and stores a separate word placement',async({page})=>{
  await page.route('**/api/local-preview/subject-mask',route=>route.fulfill({status:422,json:{error:'Mask fixture'}}));
  await seedPreview(page);
  await page.getByRole('button',{name:'Head Accent',exact:true}).click();
  await page.getByRole('button',{name:'Text',exact:true}).click();
  await expect(page.getByLabel('Caption layer')).toHaveValue('subjectAccent');
  await page.locator('.caption-time-link').first().click();
  await page.getByLabel('Accent command').fill('paisa top left 12%');
  await page.getByRole('button',{name:'Apply command'}).click();
  await expect.poll(async()=>(await readSaved(page)).captions[0].subjectAccent).toEqual({word:1,x:.27,y:.22,size:12});
  await expect(page.locator('.frame .video-caption')).toContainText('Save paisa');
  await expect(page.locator('.frame .video-caption')).toContainText('ghar');
});

test('caption row masks a word or whole line and reopens from the preview',async({page})=>{
  await page.route('**/api/local-preview/subject-mask',route=>route.fulfill({
    path:resolve(import.meta.dirname,'../public/mr-finance-demo.mp4'),contentType:'video/mp4',
  }));
  await seedPreview(page);
  const row=page.locator('.caption-item').first();
  await row.getByRole('button',{name:'Mask caption',exact:true}).click();
  const mask=page.getByRole('group',{name:'Caption masking'});
  await mask.getByLabel('Mask target').selectOption('1');
  await expect(row.getByRole('button',{name:'Masked word · paisa'})).toBeVisible();
  await mask.getByLabel('Mask template').selectOption('Shadow plate');
  await mask.getByRole('button',{name:'Generate subject mask'}).click();
  const target=page.getByRole('button',{name:'Edit masked text: paisa'});
  await target.click();
  await expect(mask.getByLabel('Mask target')).toBeFocused();
  await expect.poll(()=>page.locator('.frame video').first().evaluate((video:HTMLVideoElement)=>video.paused)).toBe(true);
  await mask.getByLabel('Mask target').selectOption('line');
  await expect.poll(async()=>(await readSaved(page)).captions[0].subjectAccent).toMatchObject({word:null,manual:true,look:{font:'Poppins'}});
  await expect(page.getByRole('button',{name:'Edit masked text: Save paisa for your ghar'})).toBeVisible();
});

test('caption actions stay visible and words edit in the inspector',async({page})=>{
  await seedPreview(page);
  const row=page.locator('.caption-item').first();
  await expect(row.getByRole('group',{name:'Caption actions'})).toBeVisible();
  await expect(row).not.toHaveCSS('background-color','rgb(32, 39, 26)');
  await row.getByRole('button',{name:'Line template',exact:true}).click();
  await expect(page.getByLabel('Apply styles to')).toHaveValue('selected');
  await page.getByLabel('Playback layout').selectOption('stack4');
  await row.getByRole('group',{name:'Words in caption'}).getByRole('button',{name:'paisa',exact:true}).click();
  const effects=page.getByRole('region',{name:'Selected word effects'});
  await effects.getByRole('button',{name:'Fade',exact:true}).click();
  const wordPanel=page.getByRole('region',{name:'Quick edit word paisa'});
  await wordPanel.getByRole('button',{name:'Spotlight'}).click();
  await expect(page.locator('.frame .word-inspector-dock')).toHaveCount(0);
  await expect(row.locator('textarea')).toHaveCount(0);
  await expect.poll(async()=>(await readSaved(page)).captions[0].words?.[1].style).toMatchObject({motionIn:'fade',spotlight:true});
  expect((await readSaved(page)).captions[0].style?.displayLayout).toBe('stack4');
});

test('word actions move an edge word and split at its original timing',async({page})=>{
  await seedPreview(page);
  await page.locator('.compact-caption').first().getByRole('button',{name:'ghar',exact:true}).click();
  let dock=page.getByRole('region',{name:'Quick edit word ghar'});
  await dock.getByRole('button',{name:'Next line',exact:true}).click();
  await expect.poll(async()=>(await readSaved(page)).captions[1].words?.[0]).toMatchObject(sampleCaptions[0].words!.at(-1)!);
  await page.locator('.compact-caption').nth(1).getByRole('button',{name:'Make',exact:true}).click();
  dock=page.getByRole('region',{name:'Quick edit word Make'});
  await dock.getByRole('button',{name:'Split here',exact:true}).click();
  await expect.poll(async()=>(await readSaved(page)).captions[2].words?.[0]).toMatchObject(sampleCaptions[1].words![0]);
});
