import { describe, expect, it } from 'vitest';
import { editorSchema } from './editor.ts';
import {
  buildClipEditorDraft,
  clampClipRange,
  formatClock,
  parseYouTubeVideoId,
  rebaseCaptionsForClip,
  suggestClipsFromAudioEnergy,
  suggestClipsFromTranscript,
  type TranscriptCue,
} from './clipper.ts';

describe('parseYouTubeVideoId', () => {
  it('parses standard watch, short, shorts, embed, live and bare IDs', () => {
    expect(parseYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeVideoId('https://youtube.com/shorts/abcDEF_1234')).toBe('abcDEF_1234');
    expect(parseYouTubeVideoId('https://www.youtube.com/embed/abcDEF_1234')).toBe('abcDEF_1234');
    expect(parseYouTubeVideoId('youtube.com/live/abcDEF_1234?feature=share')).toBe('abcDEF_1234');
    expect(parseYouTubeVideoId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('rejects invalid URLs and non-YouTube domains', () => {
    expect(parseYouTubeVideoId('')).toBeNull();
    expect(parseYouTubeVideoId('https://vimeo.com/123456789')).toBeNull();
    expect(parseYouTubeVideoId('https://youtube.com/watch?v=short')).toBeNull();
  });
});

describe('clampClipRange', () => {
  it('enforces minimum length and duration bounds', () => {
    expect(clampClipRange(-5, 1, 60, 2)).toEqual({ start: 0, end: 2 });
    expect(clampClipRange(59, 65, 60, 2)).toEqual({ start: 58, end: 60 });
    expect(clampClipRange(10, 45, 120, 2)).toEqual({ start: 10, end: 45 });
  });
});

describe('rebaseCaptionsForClip', () => {
  it('shifts overlapping cues and word timings to start cleanly at 0.00s', () => {
    const cues: TranscriptCue[] = [
      { start: 2, end: 8, text: 'Before the clip' },
      {
        start: 10,
        end: 14,
        text: 'Paisa sirf save mat karo',
        words: [
          { start: 10, end: 10.8, text: 'Paisa' },
          { start: 10.8, end: 11.5, text: 'sirf' },
          { start: 11.5, end: 12.4, text: 'save' },
          { start: 12.4, end: 13.1, text: 'mat' },
          { start: 13.1, end: 14, text: 'karo' },
        ],
      },
      { start: 14.5, end: 22, text: 'Second line spans clip end' },
      { start: 25, end: 30, text: 'After the clip' },
    ];

    const rebased = rebaseCaptionsForClip(cues, 10, 20);
    expect(rebased).toHaveLength(2);
    expect(rebased[0].start).toBe(0);
    expect(rebased[0].end).toBe(4);
    expect(rebased[0].words?.[0]).toEqual({ start: 0, end: 0.8, text: 'Paisa' });
    expect(rebased[0].words?.[4]).toEqual({ start: 3.1, end: 4, text: 'karo' });
    expect(rebased[1].start).toBe(4.5);
    expect(rebased[1].end).toBe(10);
  });

  it('builds a valid editor draft with rebased captions, template, and Roman script option', () => {
    const draft = buildClipEditorDraft(
      [{ start: 12, end: 16, text: 'अपना घर खरीदने का सपना' }],
      12,
      22,
      { templateName: 'Liquid Glass', writingSystem: 'roman' },
    );
    const parsed = editorSchema.parse(draft);
    expect(parsed.builtInTemplate).toBe('Liquid Glass');
    expect(parsed.style.appearance).toBe('liquidGlass');
    expect(parsed.captions).toHaveLength(1);
    expect(parsed.captions[0].start).toBe(0);
    expect(parsed.captions[0].end).toBe(4);
    expect(parsed.captions[0].timingSource).toBe('estimated');
    expect(parsed.captions[0].text).not.toMatch(/\p{Script=Devanagari}/u);
  });
});

describe('suggestClipsFromTranscript', () => {
  it('returns 3 to 5 non-overlapping suggested clips for a multi-minute transcript', () => {
    const cues: TranscriptCue[] = Array.from({ length: 40 }, (_, i) => ({
      start: i * 6,
      end: i * 6 + 5.5,
      text: i % 5 === 0
        ? `Why do 90% of people make this money mistake number ${i}?`
        : `Here is the real breakdown of step ${i} for creators building daily reels.`,
    }));

    const clips = suggestClipsFromTranscript(cues, 240, 5);
    expect(clips.length).toBeGreaterThanOrEqual(3);
    expect(clips.length).toBeLessThanOrEqual(5);
    for (let i = 1; i < clips.length; i++) {
      expect(clips[i].start).toBeGreaterThanOrEqual(clips[i - 1].end);
    }
    expect(clips.every(c => c.source === 'suggested' && c.end > c.start)).toBe(true);
  });
});

describe('suggestClipsFromAudioEnergy', () => {
  it('picks multiple non-overlapping high-energy clips and snaps to pause boundaries', () => {
    // 120s video sampled every 0.5s (240 bins) with 4 distinct high-energy speech blocks separated by pauses.
    const bins = Array.from({ length: 240 }, (_, i) => {
      const sec = i * 0.5;
      const inBurst =
        (sec >= 6 && sec <= 28) ||
        (sec >= 36 && sec <= 60) ||
        (sec >= 68 && sec <= 90) ||
        (sec >= 96 && sec <= 116);
      if (!inBurst) return 0.01;
      return 0.35 + ((i * 7) % 10) * 0.06;
    });

    const clips = suggestClipsFromAudioEnergy(bins, 0.5, 120, 5);
    expect(clips.length).toBeGreaterThanOrEqual(3);
    expect(clips.length).toBeLessThanOrEqual(4);
    for (let i = 1; i < clips.length; i++) {
      expect(clips[i].start).toBeGreaterThanOrEqual(clips[i - 1].end - 2.5);
    }
    expect(clips.every(c => c.source === 'suggested' && c.score && c.score >= 6.5 && c.end > c.start)).toBe(true);
  });

  it('produces 3 clips on a 44s reel and falls back gracefully on silent videos', () => {
    const shortBins = Array.from({ length: 88 }, (_, i) => (i % 9 === 0 ? 0.02 : 0.4 + (i % 5) * 0.1));
    const shortClips = suggestClipsFromAudioEnergy(shortBins, 0.5, 44, 5);
    expect(shortClips.length).toBe(3);

    const silentClips = suggestClipsFromAudioEnergy([], 0.5, 90, 5);
    expect(silentClips.length).toBeGreaterThanOrEqual(3);
    expect(silentClips.every(clip => clip.source === 'manual' && clip.score === undefined)).toBe(true);
  });
});

describe('formatClock', () => {
  it('formats mm:ss and h:mm:ss cleanly', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(65)).toBe('01:05');
    expect(formatClock(3665)).toBe('1:01:05');
  });
});
