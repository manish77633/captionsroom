import { z } from 'zod';
import {
  defaultStyle,
  estimateWordTimings,
  templates,
  tokenizeCaption,
  type BuiltInTemplate,
  type Caption,
  type Editor,
} from './editor.ts';
import { romanizeHindi } from './roman-hindi.ts';
import { addClipperEmphasis } from './caption-emphasis.ts';

export const transcriptWordSchema = z.object({
  start: z.number().min(0),
  end: z.number().min(0),
  text: z.string(),
});

export const transcriptCueSchema = z.object({
  start: z.number().min(0),
  end: z.number().min(0),
  text: z.string(),
  words: z.array(transcriptWordSchema).optional(),
});

export type TranscriptCue = z.infer<typeof transcriptCueSchema>;

export const clipSegmentSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(140),
  start: z.number().min(0),
  end: z.number().min(0),
  score: z.number().min(0).max(10).optional(),
  reason: z.string().max(240).optional(),
  source: z.enum(['suggested', 'manual']),
});

export type ClipSegment = z.infer<typeof clipSegmentSchema>;

export type ClipperTranscriptLang = 'auto' | 'en' | 'hi';
export type ClipperWritingSystem = 'roman' | 'devanagari';
export type ClipperLengthPreset = 'auto' | 'under30' | '30to60' | '60to90';
export type ClipperCountOption = 'auto' | 3 | 4 | 5 | 8;
export type ClipperAspectRatio = '9:16' | '1:1' | '16:9';

export interface ClipperSetupConfig {
  language: ClipperTranscriptLang;
  writingSystem: ClipperWritingSystem;
  clipLength: ClipperLengthPreset;
  clipCount: ClipperCountOption;
  aspectRatio: ClipperAspectRatio;
  templateName: BuiltInTemplate | 'none';
}

export const defaultClipperSetup: ClipperSetupConfig = {
  language: 'auto',
  writingSystem: 'roman',
  clipLength: 'auto',
  clipCount: 'auto',
  aspectRatio: '9:16',
  templateName: 'none',
};

export interface ClipDetectionOptions {
  clipLength?: ClipperLengthPreset;
  clipCount?: ClipperCountOption;
}

function resolveLengthBounds(
  totalDuration: number,
  preset: ClipperLengthPreset = 'auto',
  desiredCount = 3,
): { minLen: number; targetLen: number; maxLen: number } {
  const maxPerClip = Math.max(3, Math.floor((totalDuration * 0.82) / Math.max(1, desiredCount)));
  if (preset === 'under30') {
    const targetLen = Math.min(22, maxPerClip, Math.max(5, Math.floor(totalDuration * 0.45)));
    const minLen = Math.min(8, Math.max(3, Math.floor(targetLen * 0.65)));
    const maxLen = Math.min(29, Math.max(targetLen + 3, minLen + 2));
    return { minLen, targetLen, maxLen };
  }
  if (preset === '30to60') {
    const targetLen = Math.min(45, Math.max(8, Math.min(maxPerClip, Math.floor(totalDuration * 0.7))));
    const minLen = Math.min(30, Math.max(6, Math.floor(targetLen * 0.7)));
    const maxLen = Math.min(60, Math.max(targetLen + 5, minLen + 2));
    return { minLen, targetLen, maxLen };
  }
  if (preset === '60to90') {
    const targetLen = Math.min(75, Math.max(12, Math.min(maxPerClip, Math.floor(totalDuration * 0.8))));
    const minLen = Math.min(55, Math.max(8, Math.floor(targetLen * 0.7)));
    const maxLen = Math.min(90, Math.max(targetLen + 8, minLen + 2));
    return { minLen, targetLen, maxLen };
  }
  // Auto
  const baseTarget =
    totalDuration < 16 ? Math.floor(totalDuration * 0.45) :
    totalDuration <= 70 ? Math.min(18, Math.floor(totalDuration / 3.4)) :
    totalDuration <= 180 ? 28 : 38;
  const targetLen = Math.max(4, Math.min(baseTarget, maxPerClip));
  const minLen = Math.max(3, Math.min(targetLen - 1, Math.floor(targetLen * 0.65)));
  const maxLen = Math.min(58, Math.max(targetLen + 6, minLen + 4));
  return { minLen, targetLen, maxLen };
}

function resolveDesiredClipCount(totalDuration: number, countOption: ClipperCountOption = 'auto'): number {
  if (countOption !== 'auto') return countOption;
  if (totalDuration < 16) return 2;
  if (totalDuration <= 70) return 3;
  if (totalDuration <= 180) return 4;
  return 5;
}

export interface YouTubeClipperPayload {
  videoId: string;
  title: string;
  author: string;
  thumbnailUrl: string;
  duration: number | null;
  transcriptAvailable: boolean;
  transcriptLanguage?: string;
  availableLanguages?: string[];
  cues: TranscriptCue[];
  clips: ClipSegment[];
  note?: string;
}

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/**
 * Extracts a canonical 11-character YouTube video ID from common watch/short/embed/share URLs or a bare ID.
 */
export function parseYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_RE.test(trimmed)) return trimmed;

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  if (host === 'youtu.be') {
    const candidate = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    return YOUTUBE_ID_RE.test(candidate) ? candidate : null;
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
    const v = parsed.searchParams.get('v');
    if (v && YOUTUBE_ID_RE.test(v)) return v;
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && ['shorts', 'embed', 'live', 'v'].includes(parts[0])) {
      return YOUTUBE_ID_RE.test(parts[1]) ? parts[1] : null;
    }
  }
  return null;
}

export function clampClipRange(
  start: number,
  end: number,
  duration: number,
  minLength = 2,
  maxLength = 900,
): { start: number; end: number } {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  if (safeDuration <= 0) return { start: 0, end: 0 };
  const effectiveMin = Math.min(minLength, safeDuration);
  const clampedStart = Math.max(0, Math.min(start, Math.max(0, safeDuration - effectiveMin)));
  const maxEnd = Math.min(safeDuration, clampedStart + maxLength);
  const clampedEnd = Math.max(clampedStart + effectiveMin, Math.min(end, maxEnd));
  return {
    start: Number(clampedStart.toFixed(2)),
    end: Number(Math.min(safeDuration, clampedEnd).toFixed(2)),
  };
}

/**
 * Slices transcript cues overlapping [clipStart, clipEnd] and rebases both cue and word
 * timestamps to start cleanly at 0.00s for the trimmed clip.
 */
export function rebaseCaptionsForClip(
  cues: TranscriptCue[],
  clipStart: number,
  clipEnd: number,
): Caption[] {
  const clipDuration = Math.max(0, clipEnd - clipStart);
  if (clipDuration <= 0.05 || !cues.length) return [];

  const result: Caption[] = [];
  let prevEnd = 0;
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    const rawText = cue.text.replace(/\s+/g, ' ').trim();
    if (!rawText) continue;
    if (cue.end <= clipStart + 0.02 || cue.start >= clipEnd - 0.02) continue;

    const start = Number(Math.max(prevEnd, Math.max(0, cue.start - clipStart)).toFixed(3));
    const end = Number(Math.min(clipDuration, cue.end - clipStart).toFixed(3));
    if (end - start < 0.05) continue;

    let cleanText = rawText;
    let words: Caption['words'];

    if (cue.words?.length) {
      const kept = cue.words.filter(w => w.text.trim() && w.end > clipStart + 0.01 && w.start < clipEnd - 0.01);
      if (kept.length) {
        const joined = kept.map(w => w.text.trim()).join(' ');
        const tokens = tokenizeCaption(joined);
        if (tokens.length === kept.length) {
          let cursor = start;
          const mapped: NonNullable<Caption['words']> = [];
          let valid = true;
          for (let k = 0; k < kept.length; k++) {
            const ws = Number(Math.max(cursor, kept[k].start - clipStart).toFixed(3));
            const we = Number(Math.min(end, kept[k].end - clipStart).toFixed(3));
            if (we <= ws || kept[k].text.trim() !== tokens[k]) {
              valid = false;
              break;
            }
            mapped.push({ start: ws, end: we, text: tokens[k] });
            cursor = we;
          }
          if (valid) {
            cleanText = joined;
            words = mapped;
          }
        }
      }
    }

    if (!words) {
      words = estimateWordTimings({ start, end, text: cleanText });
    }

    result.push({
      id: `clip-cue-${result.length + 1}`,
      start,
      end,
      text: cleanText,
      words,
      timingSource: 'estimated',
    });
    prevEnd = end;
  }
  return result;
}

function convertCueScript(text: string, writingSystem?: ClipperWritingSystem): string {
  if (writingSystem !== 'roman') return text;
  if (!/\p{Script=Devanagari}/u.test(text)) return text;
  return text
    .replace(/\p{Script=Devanagari}+/gu, word => romanizeHindi(word))
    .replace(/।/g, '.');
}

/**
 * Builds a valid Captionroom Editor draft for a trimmed clip using rebased captions,
 * optionally applying the selected built-in template and Roman Hinglish script conversion.
 */
export function buildClipEditorDraft(
  cues: TranscriptCue[],
  clipStart: number,
  clipEnd: number,
  options?: { templateName?: BuiltInTemplate | 'none'; writingSystem?: ClipperWritingSystem },
): Editor {
  const normalizedCues =
    options?.writingSystem === 'roman'
      ? cues.map(cue => ({
          ...cue,
          text: convertCueScript(cue.text, 'roman'),
          words: cue.words?.map(w => ({ ...w, text: convertCueScript(w.text, 'roman') })),
        }))
      : cues;
  const captions = rebaseCaptionsForClip(normalizedCues, clipStart, clipEnd).map(addClipperEmphasis);
  const chosenTemplate =
    options?.templateName && options.templateName !== 'none' && options.templateName in templates
      ? options.templateName
      : undefined;
  return {
    style: chosenTemplate ? { ...templates[chosenTemplate] } : { ...defaultStyle },
    ...(chosenTemplate ? { builtInTemplate: chosenTemplate } : {}),
    captions,
  };
}

const HOOK_KEYWORDS = [
  'secret', 'mistake', 'never', 'always', 'truth', 'why', 'how', 'stop', 'money', 'paisa',
  'galti', 'sach', 'kaise', 'kyun', 'best', 'worst', 'tip', 'rule', 'actually', 'fact',
  'important', 'problem', 'solution', 'growth', 'viral', 'story', 'lesson', 'first',
];

function scoreWindowText(text: string, duration: number): { score: number; reason: string } {
  const words = text.split(/\s+/).filter(Boolean);
  const wps = words.length / Math.max(1, duration);
  const lower = text.toLowerCase();
  const hasQuestion = text.includes('?');
  const hasNumber = /\d/.test(text);
  const keywordHits = HOOK_KEYWORDS.filter(k => lower.includes(k)).length;

  let score = 6.8;
  const reasons: string[] = [];
  if (wps >= 2.0 && wps <= 3.8) {
    score += 0.9;
    reasons.push('Strong speaking pace');
  } else if (wps >= 1.4) {
    score += 0.4;
  }
  if (hasQuestion) {
    score += 0.6;
    reasons.push('Curiosity hook');
  }
  if (hasNumber) {
    score += 0.5;
    reasons.push('Concrete numbers');
  }
  if (keywordHits > 0) {
    score += Math.min(1.0, keywordHits * 0.4);
    reasons.push('High-retention phrasing');
  }
  if (duration >= 22 && duration <= 50) {
    score += 0.3;
  }
  const bounded = Number(Math.min(9.8, Math.max(6.2, score)).toFixed(1));
  return {
    score: bounded,
    reason: reasons.slice(0, 2).join(' · ') || 'Transcript segment',
  };
}

function makeClipTitle(text: string, fallbackIndex: number): string {
  const cleaned = text.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return `Clip ${fallbackIndex}`;
  const firstSentence = cleaned.split(/[.!?।]+/).find(s => s.trim().length >= 8)?.trim() ?? cleaned;
  const words = firstSentence.split(/\s+/).slice(0, 9).join(' ');
  const trimmed = words.length > 68 ? `${words.slice(0, 65).trim()}…` : words;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Deterministically picks non-overlapping suggested clips from transcript cues respecting length & count presets.
 */
export function suggestClipsFromTranscript(
  cues: TranscriptCue[],
  durationHint?: number | null,
  maxClipsOrOptions: number | ClipDetectionOptions = 5,
): ClipSegment[] {
  const opts: ClipDetectionOptions =
    typeof maxClipsOrOptions === 'number'
      ? { clipCount: maxClipsOrOptions === 3 || maxClipsOrOptions === 5 || maxClipsOrOptions === 8 ? maxClipsOrOptions : 'auto' }
      : maxClipsOrOptions;
  const validCues = cues
    .filter(c => c.text.trim() && Number.isFinite(c.start) && Number.isFinite(c.end) && c.end > c.start)
    .sort((a, b) => a.start - b.start);
  if (!validCues.length) return [];

  const totalDuration = Math.max(durationHint ?? 0, validCues[validCues.length - 1].end);
  if (totalDuration < 8) {
    return [{
      id: 'suggested-1',
      title: makeClipTitle(validCues.map(c => c.text).join(' '), 1),
      start: Number(validCues[0].start.toFixed(2)),
      end: Number(totalDuration.toFixed(2)),
      reason: 'Full short segment',
      source: 'suggested',
    }];
  }

  const maxClips = typeof maxClipsOrOptions === 'number'
    ? maxClipsOrOptions
    : resolveDesiredClipCount(totalDuration, opts.clipCount);
  const { minLen, targetLen, maxLen } = resolveLengthBounds(totalDuration, opts.clipLength, maxClips);

  type Candidate = { start: number; end: number; text: string; score: number; reason: string };
  const candidates: Candidate[] = [];

  for (let i = 0; i < validCues.length; i++) {
    const start = validCues[i].start;
    const parts: string[] = [];
    for (let j = i; j < validCues.length; j++) {
      const cue = validCues[j];
      const len = cue.end - start;
      if (len > maxLen || (j > i && cue.start - validCues[j-1].end > 3)) break;
      parts.push(cue.text.trim());
      if (len < minLen) continue;
      const text = parts.join(' ');
      const complete = /[.!?।][”"']?$/.test(text);
      const standalone = !/^(and|but|so|because|also|aur|toh|kyunki|और|लेकिन|तो|क्योंकि)\s/i.test(parts[0]);
      const {score,reason} = scoreWindowText(text,len);
      const ranked = score + (complete ? 0.45 : 0) + (standalone ? 0.3 : -0.5) - 0.5*Math.abs(len-targetLen)/maxLen;
      candidates.push({start,end:cue.end,text,score:Math.min(10,Math.round(ranked*10)/10),
        reason:complete ? `${reason} · Complete ending` : reason});
    }
  }

  if (!candidates.length) {
    const start = validCues[0].start;
    const end = Math.min(totalDuration, start + Math.min(45, totalDuration));
    const text = validCues.filter(c => c.start < end).map(c => c.text).join(' ');
    return [{
      id: 'suggested-1',
      title: makeClipTitle(text, 1),
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
      reason: 'No complete segment at this length · manual review',
      source: 'manual',
    }];
  }

  candidates.sort((a, b) => b.score - a.score || a.start - b.start);
  const picked: Candidate[] = [];
  for (const candidate of candidates) {
    if (picked.length >= maxClips) break;
    const overlaps = picked.some(p => candidate.start < p.end && candidate.end > p.start);
    if (!overlaps) picked.push(candidate);
  }

  picked.sort((a, b) => a.start - b.start);
  return picked.map((item, idx) => ({
    id: `suggested-${idx + 1}`,
    title: makeClipTitle(item.text, idx + 1),
    start: Number(item.start.toFixed(2)),
    end: Number(item.end.toFixed(2)),
    score: item.score,
    reason: item.reason,
    source: 'suggested',
  }));
}

/**
 * Finds 3–5 non-overlapping best-moment clips directly from browser-computed audio RMS energy bins,
 * snapping clip boundaries to nearby low-energy pauses so cuts avoid mid-word chops.
 * Falls back cleanly to evenly spaced highlights if a video has no audio track.
 */
export function suggestClipsFromAudioEnergy(
  bins: number[],
  binSeconds: number,
  totalDuration: number,
  maxClipsOrOptions: number | ClipDetectionOptions = 5,
): ClipSegment[] {
  const opts: ClipDetectionOptions =
    typeof maxClipsOrOptions === 'number'
      ? { clipCount: 'auto' }
      : maxClipsOrOptions;
  const safeDuration = Number.isFinite(totalDuration) && totalDuration > 0 ? totalDuration : 0;
  if (safeDuration < 4) {
    return safeDuration > 0
      ? [{
          id: 'suggested-1',
          title: 'Highlight 1',
          start: 0,
          end: Number(safeDuration.toFixed(2)),
          score: 8.0,
          reason: 'Full short clip',
          source: 'suggested',
        }]
      : [];
  }

  const desiredCount =
    typeof maxClipsOrOptions === 'number'
      ? Math.min(maxClipsOrOptions, resolveDesiredClipCount(safeDuration, 'auto'))
      : resolveDesiredClipCount(safeDuration, opts.clipCount);
  const { minLen, targetLen, maxLen } = resolveLengthBounds(safeDuration, opts.clipLength, desiredCount);

  const validBins = bins.filter(v => Number.isFinite(v) && v >= 0);
  const maxEnergy = validBins.reduce((m, v) => (v > m ? v : m), 0);

  // Silent video fallback: return evenly spaced non-overlapping segments across the video.
  if (!bins.length || binSeconds <= 0 || maxEnergy < 1e-4) {
    const count = Math.max(1, Math.min(desiredCount, Math.floor(safeDuration / Math.max(2, minLen))));
    const span = safeDuration / count;
    return Array.from({ length: count }, (_, idx) => {
      const start = Number((idx * span).toFixed(2));
      const end = Number(Math.min(safeDuration, start + Math.min(targetLen, span - 0.25)).toFixed(2));
      return {
        id: `suggested-${idx + 1}`,
        title: `Review range ${idx + 1}`,
        start,
        end: Math.max(start + 1, end),
        reason: 'No speech detected · manual review',
        source: 'manual',
      };
    });
  }

  // Normalize energy bins to [0, 1] and compute an adaptive speech activity threshold.
  const norm = bins.map(v => Math.max(0, v) / maxEnergy);
  const sorted = [...norm].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length * 0.5)] ?? 0.15;
  const p75 = sorted[Math.floor(sorted.length * 0.75)] ?? 0.35;
  const speechFloor = Math.max(0.06, Math.min(0.28, median * 0.65));

  const snapToPause = (approxSec: number, radiusSec: number): number => {
    const center = Math.round(approxSec / binSeconds);
    const radius = Math.max(1, Math.round(radiusSec / binSeconds));
    const lo = Math.max(0, center - radius);
    const hi = Math.min(norm.length - 1, center + radius);
    let bestIdx = Math.max(0, Math.min(norm.length - 1, center));
    let bestVal = norm[bestIdx] ?? 1;
    for (let i = lo; i <= hi; i++) {
      if (norm[i] < bestVal) {
        bestVal = norm[i];
        bestIdx = i;
      }
    }
    return Number(Math.max(0, Math.min(safeDuration, bestIdx * binSeconds)).toFixed(2));
  };

  const stepBins = Math.max(1, Math.round(Math.max(1.5, targetLen / 6) / binSeconds));
  const winBins = Math.max(2, Math.round(targetLen / binSeconds));
  const snapRadius = Math.min(2.5, targetLen * 0.18);

  type Candidate = { start: number; end: number; score: number; reason: string; label: string };
  const candidates: Candidate[] = [];

  for (let i = 0; i + Math.max(2, Math.round(minLen / binSeconds)) <= norm.length; i += stepBins) {
    const rawStart = i * binSeconds;
    const rawEnd = Math.min(safeDuration, rawStart + winBins * binSeconds);
    if (rawEnd - rawStart < minLen) continue;

    const snappedStart = rawStart < 1.5 ? 0 : snapToPause(rawStart, snapRadius);
    const snappedEnd = rawEnd > safeDuration - 1.5 ? safeDuration : snapToPause(rawEnd, snapRadius);
    const finalEnd = Math.min(safeDuration, Math.max(snappedStart + minLen, Math.min(snappedStart + maxLen, snappedEnd)));
    if (finalEnd - snappedStart < minLen) continue;

    const sIdx = Math.max(0, Math.floor(snappedStart / binSeconds));
    const eIdx = Math.min(norm.length, Math.ceil(finalEnd / binSeconds));
    if (eIdx <= sIdx) continue;

    let sum = 0;
    let peak = 0;
    let activeCount = 0;
    let highEnergyCount = 0;
    const openingEnd = Math.min(eIdx, sIdx + Math.max(2, Math.round(3 / binSeconds)));
    let openingSum = 0;

    for (let k = sIdx; k < eIdx; k++) {
      const v = norm[k];
      sum += v;
      if (v > peak) peak = v;
      if (v >= speechFloor) activeCount++;
      if (v >= p75) highEnergyCount++;
      if (k < openingEnd) openingSum += v;
    }

    const lenBins = eIdx - sIdx;
    const mean = sum / lenBins;
    const activityRatio = activeCount / lenBins;
    const punchRatio = highEnergyCount / lenBins;
    const openingMean = openingSum / Math.max(1, openingEnd - sIdx);

    // Variance captures dynamic delivery (rising/falling emphasis rather than flat drone).
    let varianceSum = 0;
    for (let k = sIdx; k < eIdx; k++) {
      const d = norm[k] - mean;
      varianceSum += d * d;
    }
    const dynamics = Math.sqrt(varianceSum / lenBins);

    // Clean pause at edges boosts score.
    const edgeQuiet = ((norm[sIdx] ?? 0.5) < speechFloor * 1.1 ? 0.25 : 0) +
      ((norm[Math.min(norm.length - 1, eIdx - 1)] ?? 0.5) < speechFloor * 1.1 ? 0.25 : 0);

    const rawScore =
      6.4 +
      activityRatio * 1.2 +
      Math.min(1.0, punchRatio * 1.6) +
      Math.min(0.8, dynamics * 2.2) +
      Math.min(0.5, openingMean * 0.9) +
      edgeQuiet;
    const score = Number(Math.min(9.7, Math.max(6.5, rawScore)).toFixed(1));

    const reasons: string[] = [];
    let label = 'Best moment';
    if (openingMean >= p75) {
      reasons.push('Strong vocal hook');
      label = 'High-energy hook';
    } else if (dynamics >= 0.18) {
      reasons.push('Dynamic delivery peak');
      label = 'Emphasis peak';
    } else if (activityRatio >= 0.75) {
      reasons.push('Dense continuous speech');
      label = 'Core takeaway';
    } else {
      reasons.push('Active speech highlight');
      label = 'Key moment';
    }
    if (edgeQuiet >= 0.25) reasons.push('Clean pause cut');

    candidates.push({
      start: Number(snappedStart.toFixed(2)),
      end: Number(finalEnd.toFixed(2)),
      score,
      reason: reasons.slice(0, 2).join(' · '),
      label,
    });
  }

  candidates.sort((a, b) => b.score - a.score || a.start - b.start);
  const picked: Candidate[] = [];
  const allowedOverlap = Math.min(2.5, minLen * 0.2);

  for (const candidate of candidates) {
    if (picked.length >= desiredCount) break;
    const overlaps = picked.some(
      p => Math.min(p.end, candidate.end) - Math.max(p.start, candidate.start) > allowedOverlap,
    );
    if (!overlaps) picked.push(candidate);
  }

  // If greedy selection still fell short of desiredCount, fill remaining uncovered gaps >= minLen.
  if (picked.length < desiredCount) {
    const sortedPicked = [...picked].sort((a, b) => a.start - b.start);
    const gaps: Array<{ start: number; end: number }> = [];
    let cursor = 0;
    for (const p of sortedPicked) {
      if (p.start - cursor >= minLen) gaps.push({ start: cursor, end: p.start });
      cursor = Math.max(cursor, p.end);
    }
    if (safeDuration - cursor >= minLen) gaps.push({ start: cursor, end: safeDuration });
    for (const gap of gaps) {
      if (picked.length >= desiredCount) break;
      const gStart = Number(gap.start.toFixed(2));
      const gEnd = Number(Math.min(gap.end, gStart + maxLen).toFixed(2));
      if (gEnd - gStart < minLen) continue;
      picked.push({
        start: gStart,
        end: gEnd,
        score: 7.9,
        reason: 'Active speech segment',
        label: 'Key moment',
      });
    }
  }

  picked.sort((a, b) => a.start - b.start);
  return picked.map((item, idx) => ({
    id: `suggested-${idx + 1}`,
    title: `${item.label} #${idx + 1} (${formatClock(item.start)}–${formatClock(item.end)})`,
    start: item.start,
    end: item.end,
    score: item.score,
    reason: item.reason,
    source: 'suggested',
  }));
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const whole = Math.floor(safe);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatPreciseClock(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const whole = Math.floor(safe);
  const tenths = Math.floor((safe - whole) * 10);
  return `${formatClock(whole)}.${tenths}`;
}
