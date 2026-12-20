import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { autoApplyEmojis, clearAllEmojis, clearCaptionEmojis, suggestBrollKeywords, suggestEmojiForWord } from './caption-emoji.js';
import { parseCustomFont } from './custom-font.js';
import { editorSchema, templates, type Caption } from './editor.js';
import { emojiOverlays, hasBehindSubjectCaptions, subtitleFile, subtitleLayerFile } from './subtitles.js';

describe('caption emojis and b-roll ideas', () => {
  it('suggests emojis for English, Hindi, and Hinglish words', () => {
    expect(suggestEmojiForWord('money!')).toBe('💰');
    expect(suggestEmojiForWord('paisa')).toBe('💰');
    expect(suggestEmojiForWord('पैसा')).toBe('💰');
    expect(suggestEmojiForWord('ghar')).toBe('🏠');
    expect(suggestEmojiForWord('video')).toBe('🎥');
    expect(suggestEmojiForWord('unknownword')).toBeUndefined();
  });

  it('supports one-click auto-add and one-click remove without clobbering other word styles', () => {
    const captions: Caption[] = [
      {
        id: 'c1',
        start: 0,
        end: 2,
        text: 'Save paisa for your ghar',
        words: [
          { text: 'Save', start: 0, end: 0.4 },
          { text: 'paisa', start: 0.4, end: 0.8, style: { color: '#ff0000' } },
          { text: 'for', start: 0.8, end: 1.1 },
          { text: 'your', start: 1.1, end: 1.4 },
          { text: 'ghar', start: 1.4, end: 2.0 },
        ],
      },
      { id: 'c2', start: 2, end: 4, text: 'Grow your video fast' },
    ];
    const applied = autoApplyEmojis(captions);
    expect(applied.added).toBeGreaterThanOrEqual(3);
    expect(applied.captions[0].words?.[1].style).toMatchObject({ color: '#ff0000', emoji: '💰' });
    expect(applied.captions[0].words?.[4].style?.emoji).toBe('🏠');
    expect(applied.captions[1].untimedWordStyles?.some(m => m.style.emoji === '🎥')).toBe(true);

    const clearedLine = clearCaptionEmojis(applied.captions[0]);
    expect(clearedLine.words?.[1].style).toEqual({ color: '#ff0000' });
    expect(clearedLine.words?.some(w => w.style?.emoji)).toBe(false);

    const clearedAll = clearAllEmojis(applied.captions);
    expect(clearedAll.removed).toBe(applied.added);
    expect(clearedAll.captions.every(c => !c.words?.some(w => w.style?.emoji) && !c.untimedWordStyles?.length)).toBe(true);
  });

  it('extracts contextual B-Roll keyword ideas from captions', () => {
    const ideas = suggestBrollKeywords({ text: 'Munnar trip ke liye paisa kaise bachaye' });
    expect(ideas.map(i => i.keyword)).toEqual(expect.arrayContaining(['finance-money', 'travel-hills']));
  });
});

describe('custom font parser', () => {
  it('parses real bundled Poppins-Regular.ttf metrics and rejects invalid headers', async () => {
    const fontBytes = new Uint8Array(await readFile(resolve('frontend/public/caption-fonts/Poppins-Regular.ttf')));
    const meta = parseCustomFont(fontBytes, 'Poppins-Regular.ttf');
    expect(meta.family.toLowerCase()).toContain('poppins');
    expect(meta.ext).toBe('ttf');
    expect(meta.assScale).toBeGreaterThan(0.8);
    expect(meta.assScale).toBeLessThan(2.0);
    expect(() => parseCustomFont(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), 'bad.ttf')).toThrow();
  });
});

describe('behind-subject layers, per-word colors, emojis, and custom fonts in ASS', () => {
  it('splits Behind Subject template into behind/front ASS layers and emits word colors + emoji overlays', () => {
    const behindPreset = templates['Behind Subject'];
    expect(behindPreset.layer).toBe('behind');
    const editor = editorSchema.parse({
      style: { ...behindPreset, font: 'Brand Sans' },
      customFonts: [{ id: 'cf-brand1', family: 'Brand Sans', ext: 'ttf', assScale: 1.5 }],
      captions: [
        {
          id: 'b1',
          start: 0,
          end: 2,
          text: 'Make money now',
          timingSource: 'manual',
          style: { appearance: 'phrase' },
          words: [
            { text: 'Make', start: 0, end: 0.6, style: { color: '#ff3366' } },
            { text: 'money', start: 0.6, end: 1.3, style: { highlightColor: '#00ffcc', emoji: '💰' } },
            { text: 'now', start: 1.3, end: 2.0 },
          ],
        },
        {
          id: 'f1',
          start: 2,
          end: 4,
          text: 'Front caption',
          style: { layer: 'front', size: 5, textCase: 'original', appearance: 'phrase' },
        },
      ],
    });
    expect(hasBehindSubjectCaptions(editor)).toBe(true);
    const behindAss = subtitleLayerFile('behind', editor, 720, 1280);
    const frontAss = subtitleLayerFile('front', editor, 720, 1280);
    expect(behindAss).toContain('MAKE');
    expect(behindAss).not.toContain('Front caption');
    expect(frontAss).toContain('Front caption');
    expect(frontAss).not.toContain('MAKE');
    expect(behindAss).toContain('Brand Sans');
    // BGR for #ff3366 -> 6633FF; BGR for #00ffcc -> CCFF00
    expect(behindAss).toContain('6633FF');
    expect(behindAss).toContain('CCFF00');

    const fullAss = subtitleFile('ass', editor, 720, 1280);
    expect(fullAss).toContain('Brand Sans');
    const overlays = emojiOverlays(editor, 720, 1280);
    expect(overlays).toHaveLength(1);
    expect(overlays[0]).toMatchObject({ emoji: '💰', start: 0.6, end: 1.3 });
    expect(overlays[0].x).toBeGreaterThan(0);
    expect(overlays[0].y).toBeGreaterThan(0);
  });
});
