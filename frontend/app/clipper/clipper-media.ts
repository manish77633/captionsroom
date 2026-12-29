'use client';

import {
  buildClipEditorDraft,
  clampClipRange,
  type ClipperSetupConfig,
  type TranscriptCue,
} from '../../../shared/clipper';
import { defaultStyle, editorSchema, type Editor } from '../../../shared/editor';
import { type ExportOptions, type MediaLimits } from '../../../shared/export-policy';
import { accountRequest, ApiError } from '../api';
import type { PreviewExportProgress } from '../editor/studio';
import {
  browserExport,
  browserExportIssue,
  browserMedia,
  browserTrimClip,
} from '../preview/browser-export/client';
import { loadClipperMediaFiles, type PersistedClipperClip } from '../preview/saved-captions';
import { readVideoMetadata } from '../preview/video-metadata';
import { loadAllCustomFonts } from '../editor/custom-fonts';

/**
 * Extracts a lightweight JPEG thumbnail from a local video object URL at the requested timestamp.
 */
export async function captureVideoThumbnail(
  videoUrl: string,
  atSeconds: number,
  maxWidth = 280,
): Promise<string | undefined> {
  if (typeof document === 'undefined') return undefined;
  return new Promise(resolve => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = videoUrl;

    let done = false;
    const finish = (result: string | undefined) => {
      if (done) return;
      done = true;
      video.removeAttribute('src');
      video.load();
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(undefined), 6000);

    video.onerror = () => {
      window.clearTimeout(timer);
      finish(undefined);
    };

    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      const target = dur > 0 ? Math.max(0, Math.min(dur - 0.05, atSeconds)) : 0;
      video.currentTime = target;
    };

    video.onseeked = () => {
      window.clearTimeout(timer);
      try {
        const vw = video.videoWidth || 320;
        const vh = video.videoHeight || 180;
        const scale = Math.min(1, maxWidth / Math.max(vw, vh));
        const w = Math.max(2, Math.round(vw * scale));
        const h = Math.max(2, Math.round(vh * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(undefined);
          return;
        }
        ctx.drawImage(video, 0, 0, w, h);
        finish(canvas.toDataURL('image/jpeg', 0.72));
      } catch {
        finish(undefined);
      }
    };
  });
}

function mapSetupToTranscribeParams(setup: ClipperSetupConfig): { spoken: string; script: string } {
  const spoken = setup.language === 'en' ? 'English' : setup.language === 'hi' ? 'Hindi' : 'auto';
  const script = setup.writingSystem === 'devanagari' ? 'Devanagari' : 'Roman Hindi';
  return { spoken, script };
}

/**
 * Attempts single-pass server-side audio transcription using the existing Captionroom pipeline
 * (compressed mono Ogg/Opus extracted in browser — full video stays on the device).
 * Surfaces authentication, availability, and quota errors to explicit regeneration.
 */
export async function transcribeSourceVideoOnce(
  file: File,
  setup: ClipperSetupConfig,
  signal: AbortSignal,

): Promise<TranscriptCue[] | null> {
  const { spoken, script } = mapSetupToTranscribeParams(setup);
  const query = new URLSearchParams({ spoken, script });

  const usage = await accountRequest<{ transcriptionAvailable: boolean; remainingSeconds: number }>('/clipper/usage', { signal })
    .catch(error => {
      if (error instanceof ApiError && error.status === 401) throw new Error('Sign in to regenerate subtitles.');
      throw error;
    });
  if (!usage.transcriptionAvailable) throw new Error('Clipper transcription is unavailable on this server.');
  if (usage.remainingSeconds < 1) throw new Error('Monthly Clipper allowance exceeded');
  const endpoint = `/clipper/transcribe?${query}`;
  const ogg = await browserMedia('transcription', file, signal);
  signal.throwIfAborted();

  type Captions = Array<{
    start: number;
    end: number;
    text: string;
    words?: Array<{ start: number; end: number; text: string }>;
  }>;

  const { captions } = await accountRequest<{ captions?: Captions }>(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'audio/ogg' },
    body: ogg,
    signal,
  });
  if (!Array.isArray(captions) || !captions.length) return null;
  return captions.map(c => ({
    start: c.start,
    end: c.end,
    text: c.text,
    words: c.words?.map(w => ({ start: w.start, end: w.end, text: w.text })),
  }));
}

/**
 * Clamps an existing Editor's captions safely inside [0, maxDuration] so editorSchema and
 * browserExport never fail due to sub-frame encoding rounding.
 */
export function clampEditorToDuration(editor: Editor, maxDuration: number): Editor {
  const safeMax = Math.max(0.2, Number((maxDuration - 0.01).toFixed(3)));
  const clamped = [];
  let prevEnd = 0;
  for (const cue of editor.captions) {
    const start = Number(Math.max(prevEnd, cue.start).toFixed(3));
    const end = Number(Math.min(safeMax, cue.end).toFixed(3));
    if (end - start < 0.05) continue;
    let words = cue.words;
    if (words?.length) {
      let cursor = start;
      const fixedWords = words.map(w => {
        const ws = Number(Math.max(cursor, Math.min(end - 0.01, w.start)).toFixed(3));
        const we = Number(Math.min(end, Math.max(ws + 0.01, w.end)).toFixed(3));
        cursor = we;
        return { ...w, start: ws, end: we };
      });
      if (fixedWords.every(w => w.end > w.start && w.end <= end)) {
        words = fixedWords;
      } else {
        words = undefined;
      }
    }
    clamped.push({
      ...cue,
      start,
      end,
      ...(words ? { words, timingSource: cue.timingSource ?? 'estimated' } : { words: undefined, timingSource: undefined }),
    });
    prevEnd = end;
  }
  const candidate = { ...editor, captions: clamped };
  const parsed = editorSchema.safeParse(candidate);
  return parsed.success ? parsed.data : { style: editor.style, builtInTemplate: editor.builtInTemplate, captions: [] };
}

export function rebaseClipperMedia(clip:PersistedClipperClip,start:number,duration:number){
  const offset=(clip.mediaStart??clip.subtitleRange?.start??clip.start)-start;
  return clip.editor?.clipperMedia?.flatMap(item=>{
    const shiftedStart=item.start+offset;
    const from=Math.max(0,shiftedStart),to=Math.min(duration,item.end+offset);
    return to-from>=.05?[{...item,start:from,end:to,offset:item.offset+from-shiftedStart}]:[];
  });
}

/**
 * Trims one clip to 00:00 and exports a real H.264/AAC MP4 through the existing browser WebCodecs worker,
 * honoring account plan limits and preview-matching caption rendering.
 */
export async function exportClipMp4InBrowser(params: {
  sourceFile: File;
  sourceDuration: number;
  clip: PersistedClipperClip;
  sourceCues: TranscriptCue[];
  setup: ClipperSetupConfig;
  includeSubtitles: boolean;
  settings: ExportOptions;
  framing?: import('../../../shared/clipper-framing').ClipperFraming;
  limits: MediaLimits;
  signal: AbortSignal;
  onProgress: (progress: PreviewExportProgress) => void;
}): Promise<{ blob: Blob; filename: string; release: () => void; notice?: string }> {
  const {
    sourceFile,
    sourceDuration,
    clip,
    sourceCues,
    setup,
    includeSubtitles,
    settings,
    limits,
    signal,
    onProgress,
  } = params;

  const safeRange = clampClipRange(clip.start, clip.end, sourceDuration, 0.5, limits.clipSeconds);

  // Validate plan permissions BEFORE spending work trimming.
  const precheckEditor: Editor = includeSubtitles && clip.editor
    ? clip.editor
    : { style: { ...defaultStyle }, captions: [] };
  const issue = browserExportIssue(precheckEditor, settings, limits);
  if (issue) throw new Error(issue);

  onProgress({ stage: 'preparing', percent: 5 });
  const trimmedBlob = await browserTrimClip(
    sourceFile,
    safeRange.start,
    safeRange.end,
    signal,
    p => onProgress({ stage: 'preparing', percent: Math.min(35, Math.round((p.percent ?? 0) * 0.35)) }),
    params.framing,
  );
  signal.throwIfAborted();

  const safeSlug =
    clip.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 44) || 'clip';
  const trimmedFile = new File([trimmedBlob], `${safeSlug}.mp4`, { type: 'video/mp4' });

  const url = URL.createObjectURL(trimmedFile);
  let trimmedDuration = safeRange.end - safeRange.start;
  let trimmedWidth = 0;
  let trimmedHeight = 0;
  try {
    const info = await readVideoMetadata(url);
    if (Number.isFinite(info.duration) && info.duration > 0) trimmedDuration = info.duration;
    if (info.width > 0 && info.height > 0) {
      trimmedWidth = info.width;
      trimmedHeight = info.height;
    }
  } finally {
    URL.revokeObjectURL(url);
  }

  let exportEditor: Editor;
  if (!includeSubtitles) {
    exportEditor = { ...clip.editor, style: clip.editor?.style??{ ...defaultStyle }, captions: [] };
  } else if (clip.editor && clip.editor.captions.length) {
    const offset = (clip.subtitleRange?.start ?? clip.start) - safeRange.start;
    exportEditor = clampEditorToDuration({
      ...clip.editor,
      captions: clip.editor.captions.map(cue => ({
        ...cue, start: cue.start + offset, end: cue.end + offset,
        words: cue.words?.map(word => ({ ...word, start: word.start + offset, end: word.end + offset })),
      })),
    }, trimmedDuration);
  } else {
    const effectiveEnd = Math.min(safeRange.end, safeRange.start + Math.max(0.2, trimmedDuration - 0.01));
    exportEditor = buildClipEditorDraft(sourceCues, safeRange.start, effectiveEnd, {
      templateName: setup.templateName,
      writingSystem: setup.writingSystem,
    });
  }

  exportEditor={...exportEditor,clipperMedia:rebaseClipperMedia(clip,safeRange.start,trimmedDuration)};
  const finalIssue = browserExportIssue(exportEditor, settings, limits);
  if (finalIssue) throw new Error(finalIssue);
  const fontFamilies = new Set(exportEditor.customFonts?.map(font => font.family));
  const customFonts = fontFamilies.size
    ? (await loadAllCustomFonts()).filter(font => fontFamilies.has(font.family)).map(({ family, bytes }) => ({ family, bytes }))
    : undefined;

  const result = await browserExport(
    {
      kind: 'export',
      file: trimmedBlob,
      editor: exportEditor,
      settings,
      maxSeconds: limits.clipSeconds,
      tier: limits.tier,
      customFonts,
      clipperAssets:exportEditor.clipperMedia?.length?await loadClipperMediaFiles(exportEditor):undefined,
      mediaHint: trimmedWidth > 0 && trimmedHeight > 0
        ? { width: trimmedWidth, height: trimmedHeight, duration: trimmedDuration }
        : undefined,
    },
    p => onProgress({
      stage: p.stage,
      percent: 35 + Math.round((p.percent ?? 0) * 0.65),
    }),
    signal,
  );

  return {
    blob: result.video,
    filename: `${safeSlug}-${includeSubtitles ? 'captioned' : 'clip'}.mp4`,
    release: result.release,
    notice: result.notice,
  };
}
