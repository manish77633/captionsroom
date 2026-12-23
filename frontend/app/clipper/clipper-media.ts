'use client';

import {
  buildClipEditorDraft,
  clampClipRange,
  type ClipperSetupConfig,
  type TranscriptCue,
} from '../../../shared/clipper';
import { defaultStyle, editorSchema, type Editor } from '../../../shared/editor';
import { exportPolicies, type MediaLimits } from '../../../shared/export-policy';
import { accountRequest } from '../api';
import type { PreviewExportProgress } from '../editor/studio';
import {
  browserExport,
  browserExportIssue,
  browserMedia,
  browserTrimClip,
} from '../preview/browser-export/client';
import type { PersistedClipperClip } from '../preview/saved-captions';
import { readVideoMetadata } from '../preview/video-metadata';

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
  const spoken = setup.language === 'en' ? 'en' : setup.language === 'hi' ? 'hi' : 'hi-en';
  const script = setup.writingSystem === 'devanagari' ? 'devanagari' : 'roman';
  return { spoken, script };
}

/**
 * Attempts single-pass server-side audio transcription using the existing Captionroom pipeline
 * (compressed mono Ogg/Opus extracted in browser — full video stays on the device).
 * Returns null cleanly when anonymous / unconfigured so Clipper falls back gracefully.
 */
export async function transcribeSourceVideoOnce(
  file: File,
  setup: ClipperSetupConfig,
  signal: AbortSignal,
  projectScope?: string,
): Promise<TranscriptCue[] | null> {
  const { spoken, script } = mapSetupToTranscribeParams(setup);
  const query = new URLSearchParams({ spoken, script });

  // Determine an active project scope if signed in.
  let targetProjectId = projectScope;
  if (!targetProjectId) {
    try {
      const list = await accountRequest<{ projects?: Array<{ id?: string; _id?: string }> }>(
        '/projects',
        { signal },
      );
      const first = list?.projects?.[0];
      targetProjectId = first?.id || first?._id;
    } catch {
      targetProjectId = undefined;
    }
  }

  let endpoint: string | null = null;
  let useAccountClient = false;
  if (targetProjectId) {
    endpoint = `/projects/${encodeURIComponent(targetProjectId)}/local-transcribe?${query}`;
    useAccountClient = true;
  } else if (process.env.NODE_ENV === 'development') {
    const localHealthy = await fetch('/api/local-preview/health', { signal })
      .then(async r => r.ok && (await r.json()).available === true, () => false)
      .catch(() => false);
    if (localHealthy) {
      endpoint = `/api/local-preview/transcribe?${query}`;
    }
  }

  if (!endpoint) return null;

  const ogg = await browserMedia('transcription', file, signal);
  signal.throwIfAborted();

  let captions: Array<{
    start: number;
    end: number;
    text: string;
    words?: Array<{ start: number; end: number; text: string }>;
  }> | undefined;

  if (useAccountClient) {
    const result = await accountRequest<{ captions?: typeof captions }>(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'audio/ogg' },
      body: ogg,
      signal,
    });
    captions = result?.captions;
  } else {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'audio/ogg' },
      body: ogg,
      signal,
    });
    if (!response.ok) return null;
    const result = (await response.json().catch(() => null)) as { captions?: typeof captions } | null;
    captions = result?.captions;
  }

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

/**
 * Checks current account export limits cleanly (respecting plan gating).
 */
export async function resolveExportMediaLimits(signal: AbortSignal): Promise<MediaLimits> {
  try {
    const account = await accountRequest<{ mediaLimits?: MediaLimits }>('/account', { signal });
    if (account?.mediaLimits) return account.mediaLimits;
  } catch {
    // Fall back to free browser-beta limits when anonymous.
  }
  return { tier: 'free', clipSeconds: exportPolicies.free.clipSeconds };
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
  limits: MediaLimits;
  signal: AbortSignal;
  onProgress: (progress: PreviewExportProgress) => void;
}): Promise<{ blob: Blob; filename: string; release: () => void }> {
  const {
    sourceFile,
    sourceDuration,
    clip,
    sourceCues,
    setup,
    includeSubtitles,
    limits,
    signal,
    onProgress,
  } = params;

  const safeRange = clampClipRange(clip.start, clip.end, sourceDuration, 0.5, limits.clipSeconds);
  const settings = { resolution: '720' as const, quality: 'standard' as const, fps: '30' as const };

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
  try {
    const info = await readVideoMetadata(url);
    if (Number.isFinite(info.duration) && info.duration > 0) trimmedDuration = info.duration;
  } finally {
    URL.revokeObjectURL(url);
  }

  let exportEditor: Editor;
  if (!includeSubtitles) {
    exportEditor = { style: { ...defaultStyle }, captions: [] };
  } else if (clip.editor && clip.editor.captions.length) {
    exportEditor = clampEditorToDuration(clip.editor, trimmedDuration);
  } else {
    const effectiveEnd = Math.min(safeRange.end, safeRange.start + Math.max(0.2, trimmedDuration - 0.01));
    exportEditor = buildClipEditorDraft(sourceCues, safeRange.start, effectiveEnd, {
      templateName: setup.templateName,
      writingSystem: setup.writingSystem,
    });
  }

  const finalIssue = browserExportIssue(exportEditor, settings, limits);
  if (finalIssue) throw new Error(finalIssue);

  const result = await browserExport(
    {
      kind: 'export',
      file: trimmedFile,
      editor: exportEditor,
      settings,
      maxSeconds: limits.clipSeconds,
      tier: limits.tier,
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
  };
}
