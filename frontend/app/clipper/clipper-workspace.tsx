'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Film,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Subtitles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Brand } from '../brand';
import { ThemeToggle } from '../theme';
import { clipperCrop } from '../../../shared/clipper-framing';
import { trackClipperFaces } from './clipper-frames';
import { ClipperTrimTimeline } from './clipper-trim-timeline';
import { ClipperSourceTimeline } from './clipper-source-timeline';
import { PreviewVolume, SafeViewControl, SafeViewGuide, type SafeProfile } from '../editor/preview-controls';
import { ClipperTemplatePreview } from './clipper-template-preview';
import {
  buildClipEditorDraft,
  clampClipRange,
  defaultClipperSetup,
  formatClock,
  formatPreciseClock,
  suggestClipsFromAudioEnergy,
  suggestClipsFromTranscript,
  type ClipSegment,
  type ClipperAspectRatio,
  type ClipperCountOption,
  type ClipperLengthPreset,
  type ClipperSetupConfig,
  type ClipperTranscriptLang,
  type ClipperWritingSystem,
  type TranscriptCue,
} from '../../../shared/clipper';
import { templates, type BuiltInTemplate } from '../../../shared/editor';
import { CaptionOverlay } from '../editor/caption-tools';
import { demoEditor, demoMedia } from '../preview/demo';
import { readVideoMetadata } from '../preview/video-metadata';
import {
  loadClipperSession,
  loadSavedCaptions,
  saveCaptions,
  saveClipperSession,
  savePreviewVideo,
  videoFingerprint,
  type PersistedClipperClip,
  type PersistedClipperSession,
} from '../preview/saved-captions';
import { browserAnalyzeAudioEnergy, browserTrimClip } from '../preview/browser-export/client';
import type { PreviewExportProgress } from '../editor/studio';
import {
  captureVideoThumbnail,
  clampEditorToDuration,
  exportClipMp4InBrowser,
  resolveExportMediaLimits,
  transcribeSourceVideoOnce,
} from './clipper-media';
import './clipper.css';

type LocalSource = {
  file: File;
  url: string;
  name: string;
  duration: number;
  width: number;
  height: number;
  thumbnail?: string;
};

type DiscoveryStage = 'idle' | 'reading' | 'transcribing' | 'finding' | 'error';

type ExportJobState = {
  status: 'queued' | 'exporting' | 'done' | 'error';
  percent?: number;
  error?: string;
  filename?: string;
  url?: string;
  release?: () => void;
};

const MIN_CLIP_SECONDS = 2;

const TEMPLATE_CHOICES: Array<{ id: BuiltInTemplate | 'none'; label: string }> = [
  { id: 'none', label: 'No template' },
  { id: 'Shadow plate', label: 'Shadow plate' },
  { id: 'Editorial Word Rise', label: 'Editorial Rise' },
  { id: 'Rising Words, 2 lines', label: 'Rising 2 lines' },
  { id: 'Liquid Glass', label: 'Liquid Glass' },
  { id: 'Jade spotlight', label: 'Jade spotlight' },
];

function segmentsToClipStates(segments: ClipSegment[]): PersistedClipperClip[] {
  return segments.map(seg => ({
    ...seg,
    subtitleStatus: 'none',
  }));
}

function triggerDownloadUrl(url: string, filename: string) {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

export function ClipperWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnScope = searchParams.get('scope') || undefined;
  const captionerHref = returnScope ? `/editor/${encodeURIComponent(returnScope)}` : '/preview';

  const [source, setSource] = useState<LocalSource | null>(null);
  const [tracking, setTracking] = useState(false);
  const faceAbort = useRef<AbortController | null>(null);
  useEffect(() => () => faceAbort.current?.abort(), [source]);
  const [cues, setCues] = useState<TranscriptCue[]>([]);
  const [clips, setClips] = useState<PersistedClipperClip[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const [setupConfig, setSetupConfig] = useState<ClipperSetupConfig>(defaultClipperSetup);
  const [setupExpanded, setSetupExpanded] = useState(false);
  const ratio = setupConfig.aspectRatio === '9:16' ? 9/16 : setupConfig.aspectRatio === '1:1' ? 1 : 16/9;

  const [stage, setStage] = useState<DiscoveryStage>('idle');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [playing, setPlaying] = useState(false);
  const [safeVisible, setSafeVisible] = useState(false);
  const [safeProfile, setSafeProfile] = useState<SafeProfile>('reels');
  const [guideOpacity, setGuideOpacity] = useState(70);
  const [grid, setGrid] = useState<'off' | 'center' | 'thirds'>('off');
  const [volume, setVolume] = useState(100);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playerBox, setPlayerBox] = useState({ width: 480, height: 270 });

  const [subtitling, setSubtitling] = useState(false);
  const [handoffClipId, setHandoffClipId] = useState<string | null>(null);
  const [handoffProgress, setHandoffProgress] = useState<PreviewExportProgress | null>(null);

  // Bounded-concurrency export queue state
  const [exportStates, setExportStates] = useState<Record<string, ExportJobState>>({});
  const [exportQueueRunning, setExportQueueRunning] = useState(false);
  const [pendingExportModal, setPendingExportModal] = useState<{
    clipIds: string[];
    missingCount: number;
  } | null>(null);

  const [restoredSession, setRestoredSession] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerFrameRef = useRef<HTMLDivElement>(null);
  const discoverAbortRef = useRef<AbortController | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const handoffAbortRef = useRef<AbortController | null>(null);
  const exportStatesRef = useRef<Record<string, ExportJobState>>({});

  exportStatesRef.current = exportStates;

  const activeClip = useMemo(
    () => clips.find(c => c.id === activeId) ?? clips[0] ?? null,
    [clips, activeId],
  );
  function selectClip(clip: PersistedClipperClip) {
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = clip.start;
    }
    setActiveId(clip.id);
    setCurrentTime(clip.start);
    setPlaying(false);
  }
  const totalDuration = source?.duration ?? 0;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allSelected = clips.length > 0 && selectedIds.length === clips.length;

  // Measure player stage for exact CaptionOverlay sizing
  useEffect(() => {
    const node = playerFrameRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setPlayerBox({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, [source]);

  // Revoke local object URL and release completed export blobs on unmount
  useEffect(() => {
    return () => {
      discoverAbortRef.current?.abort();
      exportAbortRef.current?.abort();
      handoffAbortRef.current?.abort();
      for (const job of Object.values(exportStatesRef.current)) {
        if (job.url) URL.revokeObjectURL(job.url);
        job.release?.();
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (source) URL.revokeObjectURL(source.url);
    };
  }, [source]);

  // Populate per-clip thumbnails lazily in the background for local videos
  const populateThumbnails = useCallback(
    async (videoUrl: string, targetClips: PersistedClipperClip[], signal: AbortSignal) => {
      for (const clip of targetClips) {
        if (signal.aborted) return;
        if (clip.thumbnailDataUrl) continue;
        const thumb = await captureVideoThumbnail(
          videoUrl,
          Math.min(clip.end - 0.1, clip.start + 0.6),
          220,
        );
        if (signal.aborted || !thumb) continue;
        setClips(prev =>
          prev.map(item => (item.id === clip.id && !item.thumbnailDataUrl ? { ...item, thumbnailDataUrl: thumb } : item)),
        );
      }
    },
    [],
  );

  // Persist Clipper session automatically so refresh & returning from Captioner keep everything intact.
  useEffect(() => {
    if (!restoredSession || !source) return;
    const timer = window.setTimeout(() => {
      const record: PersistedClipperSession = {
        version: 1,
        updatedAt: Date.now(),
        sourceKind: 'local',
        localFile: source.file,
        localName: source.name,
        localDuration: source.duration,
        localWidth: source.width,
        localHeight: source.height,
        sourceThumbnail: source.thumbnail,
        cues,
        clips,
        selectedIds,
        activeId,
        setup: setupConfig,
      };
      void saveClipperSession(record).catch(() => {});
    }, 220);
    return () => window.clearTimeout(timer);
  }, [restoredSession, source, cues, clips, selectedIds, activeId, setupConfig]);

  // Run automatic clip discovery pipeline for a local video
  const runLocalDiscovery = useCallback(
    async (
      localSrc: LocalSource,
      initialCues: TranscriptCue[],
      config: ClipperSetupConfig,
    ) => {
      discoverAbortRef.current?.abort();
      const controller = new AbortController();
      discoverAbortRef.current = controller;
      setError('');
      setNotice('');

      const opts = { clipLength: config.clipLength, clipCount: config.clipCount };
      let workingCues = initialCues;

      try {
        if (!workingCues.length) {
          setStage('transcribing');
          try {
            const transcribed = await transcribeSourceVideoOnce(
              localSrc.file,
              config,
              controller.signal,
            );
            if (transcribed?.length) {
              workingCues = transcribed;
              setCues(transcribed);
            }
          } catch (err) {
            if (controller.signal.aborted) return;
            // Non-fatal: continue with browser audio peak discovery when transcription isn't signed in or fails.
            void err;
          }
        }

        if (controller.signal.aborted) return;
        setStage('finding');

        let segments: ClipSegment[] = [];
        if (workingCues.length) {
          segments = suggestClipsFromTranscript(workingCues, localSrc.duration, opts);
        }

        if (!segments.length) {
          const analysis = await browserAnalyzeAudioEnergy(localSrc.file, controller.signal, 0.5);
          if (controller.signal.aborted) return;
          segments = suggestClipsFromAudioEnergy(
            analysis.bins,
            analysis.binSeconds,
            localSrc.duration,
            opts,
          );
        }

        const validated: ClipSegment[] = segments.map(seg => {
          const clamped = clampClipRange(seg.start, seg.end, localSrc.duration, MIN_CLIP_SECONDS, 900);
          return { ...seg, start: clamped.start, end: clamped.end };
        });

        const nextClips = segmentsToClipStates(validated);
        setClips(nextClips);
        setSelectedIds(nextClips.map(c => c.id));
        setActiveId(nextClips[0]?.id ?? null);
        setCurrentTime(nextClips[0]?.start ?? 0);
        setStage('idle');
        setNotice(
          workingCues.length
            ? `Found ${nextClips.length} suggested clips from your timed transcript.`
            : `Found ${nextClips.length} candidates from audio energy and pauses. Review for context before exporting.`,
        );
        void populateThumbnails(localSrc.url, nextClips, controller.signal);
      } catch (err) {
        if (controller.signal.aborted) return;
        setStage('error');
        // Keep the video loaded and give a clean manual clip so the user can always continue.
        const fallbackEnd = Number(Math.min(localSrc.duration, 30).toFixed(2));
        const manual: PersistedClipperClip = {
          id: 'manual-1',
          title: `${localSrc.name.replace(/\.[^./\\]+$/, '')} — Clip 1`,
          start: 0,
          end: fallbackEnd,
          source: 'manual',
          subtitleStatus: 'none',
        };
        setClips([manual]);
        setSelectedIds([manual.id]);
        setActiveId(manual.id);
        setError(
          err instanceof Error
            ? `${err.message} Your video is still loaded — adjust the trim handles manually or retry.`
            : 'Automatic clip suggestions failed. Your video is still loaded for manual trimming.',
        );
      }
    },
    [populateThumbnails],
  );

  const loadLocalFile = useCallback(
    async (file: File, presetCues?: TranscriptCue[]) => {
      discoverAbortRef.current?.abort();
      setError('');
      setNotice('');
      setStage('reading');
      const url = URL.createObjectURL(file);
      try {
        const info = await readVideoMetadata(url);
        if (!Number.isFinite(info.duration) || info.duration < MIN_CLIP_SECONDS) {
          throw new Error('Choose a video at least 2 seconds long.');
        }

        const thumb = await captureVideoThumbnail(url, Math.min(1, info.duration * 0.2), 240);

        let loadedCues: TranscriptCue[] = presetCues ?? [];
        if (!loadedCues.length) {
          try {
            const scopeKey = returnScope || 'captionroom-browser-beta';
            const fp = await videoFingerprint(file);
            const savedDraft = await loadSavedCaptions(`${scopeKey}:${fp}`, info.duration);
            if (savedDraft?.captions.length) {
              loadedCues = savedDraft.captions.map(c => ({
                start: c.start,
                end: c.end,
                text: c.text,
                words: c.words?.map(w => ({ start: w.start, end: w.end, text: w.text })),
              }));
            }
          } catch {
            // Continue cleanly without saved captions.
          }
        }

        const localSrc: LocalSource = {
          file,
          url,
          name: file.name,
          duration: info.duration,
          width: info.width,
          height: info.height,
          thumbnail: thumb,
        };

        setSource(localSrc);
        setCues(loadedCues);
        setClips([]);
        setSelectedIds([]);
        setActiveId(null);
        setExportStates({});
        setPlaying(false);
        setCurrentTime(0);

        await runLocalDiscovery(localSrc, loadedCues, setupConfig);
      } catch (err) {
        URL.revokeObjectURL(url);
        setStage('idle');
        setError(err instanceof Error ? err.message : 'Could not open this video file.');
      }
    },
    [returnScope, runLocalDiscovery, setupConfig],
  );

  const loadSampleVideo = useCallback(async () => {
    setError('');
    setNotice('');
    setStage('reading');
    try {
      const res = await fetch(demoMedia.video);
      if (!res.ok) throw new Error('Could not load the sample video.');
      const blob = await res.blob();
      const sampleFile = new File([blob], 'sample-reel.mp4', { type: 'video/mp4' });
      const sampleCues: TranscriptCue[] = demoEditor.captions.map(c => ({
        start: c.start,
        end: c.end,
        text: c.text,
        words: c.words?.map(w => ({ start: w.start, end: w.end, text: w.text })),
      }));
      await loadLocalFile(sampleFile, sampleCues);
    } catch (err) {
      setStage('idle');
      setError(err instanceof Error ? err.message : 'Could not load the sample video.');
    }
  }, [loadLocalFile]);

  // Restore saved local media and edits on mount.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const saved = await loadClipperSession();
        if (cancelled) return;
        if (saved?.sourceKind !== 'local' || !saved.localFile || !saved.localDuration) {
          setRestoredSession(true);
          return;
        }
        const safeSetup: ClipperSetupConfig = {
          language: saved.setup.language,
          writingSystem: saved.setup.writingSystem,
          clipLength: saved.setup.clipLength,
          clipCount: saved.setup.clipCount,
          aspectRatio: saved.setup.aspectRatio,
          templateName:
            saved.setup.templateName === 'none' || saved.setup.templateName in templates
              ? (saved.setup.templateName as ClipperSetupConfig['templateName'])
              : 'Shadow plate',
        };
        setSetupConfig(safeSetup);
        setCues(saved.cues ?? []);
        setClips(saved.clips ?? []);
        setSelectedIds(saved.selectedIds ?? []);
        setActiveId(saved.activeId ?? saved.clips?.[0]?.id ?? null);

        const url = URL.createObjectURL(saved.localFile);
        setSource({
          file: saved.localFile,
          url,
          name: saved.localName || saved.localFile.name,
          duration: saved.localDuration,
          width: saved.localWidth || 1080,
          height: saved.localHeight || 1920,
          thumbnail: saved.sourceThumbnail,
        });
      } catch {
        // Start fresh if IndexedDB cannot be read.
      } finally {
        if (!cancelled) setRestoredSession(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const clipStart = activeClip?.start;
  const clipEnd = activeClip?.end;
  const seekClip = useCallback((time: number) => {
    const video = videoRef.current;
    if (!video || clipStart === undefined || clipEnd === undefined) return;
    const target = Math.max(clipStart, Math.min(clipEnd, time));
    video.pause();
    video.currentTime = target;
    setCurrentTime(target);
  }, [clipStart, clipEnd]);

  useEffect(() => {
    if (!source || clipStart === undefined || clipEnd === undefined) return;
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    if (video.currentTime < clipStart || video.currentTime >= clipEnd) video.currentTime = clipStart;
    setCurrentTime(Math.max(clipStart, video.currentTime));
  }, [source, activeClip?.id, clipStart, clipEnd]);

  const syncPlayback = useCallback(() => {
    const video = videoRef.current;
    if (!video || clipStart === undefined || clipEnd === undefined) return;
    if (video.currentTime >= clipEnd) {
      video.pause();
      if (video.currentTime > clipEnd + 0.01) video.currentTime = clipEnd;
    }
    setCurrentTime(Math.max(clipStart, Math.min(clipEnd, video.currentTime)));
  }, [clipStart, clipEnd]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      syncPlayback();
      if (videoRef.current && !videoRef.current.paused) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, syncPlayback]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video || !activeClip) return;
    if (video.paused) {
      if (video.currentTime < activeClip.start || video.currentTime >= activeClip.end - 0.05) {
        video.currentTime = activeClip.start;
      }
      void video.play().then(() => setPlaying(true), () => setPlaying(false));
    } else {
      video.pause();
      setPlaying(false);
    }
  }, [activeClip]);

  // Adjust one clip without touching other clips, selections, or generated subtitles
  const updateActiveClip = useCallback(
    (patch: Partial<PersistedClipperClip>) => {
      if (!activeClip || !totalDuration) return;
      setClips(prev =>
        prev.map(clip => {
          if (clip.id !== activeClip.id) return clip;
          const nextStart = patch.start ?? clip.start;
          const nextEnd = patch.end ?? clip.end;
          const range = clampClipRange(nextStart, nextEnd, totalDuration, MIN_CLIP_SECONDS, 900);
          const rangeChanged =
            Math.abs(range.start - clip.start) > 0.01 || Math.abs(range.end - clip.end) > 0.01;

          let nextSubStatus = clip.subtitleStatus;
          let nextEditor = patch.editor ?? clip.editor;
          let nextSubRange = clip.subtitleRange;

          if (rangeChanged && clip.subtitleStatus === 'ready') {
            if (clip.editedInCaptioner) {
              // Preserve manually edited wording; flag clearly so user can regenerate explicitly.
              nextSubStatus = 'stale';
            } else if (cues.length) {
              // Refresh rebased subtitles automatically from source transcript.
              nextEditor = buildClipEditorDraft(cues, range.start, range.end, {
                templateName: clip.editor?.builtInTemplate ?? setupConfig.templateName,
                writingSystem: setupConfig.writingSystem,
              });
              if (clip.editor) nextEditor.style = { ...clip.editor.style };
              nextSubRange = { start: range.start, end: range.end };
            } else {
              nextSubStatus = 'stale';
            }
          }

          return {
            ...clip,
            ...patch,
            start: range.start,
            end: range.end,
            subtitleStatus: nextSubStatus,
            editor: nextEditor,
            subtitleRange: nextSubRange,
          };
        }),
      );
    },
    [activeClip, totalDuration, cues, setupConfig.templateName, setupConfig.writingSystem],
  );

  const toggleSelectClip = useCallback((id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  }, []);

  const toggleSelectAll = useCallback(() => {
    setSelectedIds(prev => (prev.length === clips.length ? [] : clips.map(c => c.id)));
  }, [clips]);

  const addManualClip = useCallback(() => {
    if (!totalDuration) return;
    const lastEnd = clips.length ? Math.max(...clips.map(c => c.end)) : 0;
    const start = lastEnd + 2 < totalDuration ? lastEnd : 0;
    const range = clampClipRange(start, start + 15, totalDuration, MIN_CLIP_SECONDS, 900);
    const next: PersistedClipperClip = {
      id: `manual-${crypto.randomUUID().slice(0, 8)}`,
      title: `Clip ${clips.length + 1}`,
      start: range.start,
      end: range.end,
      source: 'manual',
      subtitleStatus: 'none',
    };
    setClips(prev => [...prev, next]);
    setSelectedIds(prev => [...prev, next.id]);
    setActiveId(next.id);
    setCurrentTime(next.start);
  }, [clips, totalDuration]);

  const deleteActiveClip = useCallback(() => {
    if (!activeClip || clips.length <= 1) return;
    const remaining = clips.filter(c => c.id !== activeClip.id);
    setClips(remaining);
    setSelectedIds(prev => prev.filter(id => id !== activeClip.id));
    setActiveId(remaining[0]?.id ?? null);
  }, [activeClip, clips]);

  // Generate subtitles for target clip IDs (reusing the single source transcript or transcribing once)
  const generateSubtitlesForClips = useCallback(
    async (targetIds: string[]): Promise<PersistedClipperClip[]> => {
      if (!source || !targetIds.length) return clips;
      setError('');
      setSubtitling(true);

      const targetSet = new Set(targetIds);
      setClips(prev =>
        prev.map(c =>
          targetSet.has(c.id) ? { ...c, subtitleStatus: 'generating', subtitleError: undefined } : c,
        ),
      );

      let workingCues = cues;
      const controller = new AbortController();

      try {
        if (!workingCues.length) {
          const transcribed = await transcribeSourceVideoOnce(
            source.file,
            setupConfig,
            controller.signal,
          );
          if (transcribed?.length) {
            workingCues = transcribed;
            setCues(transcribed);
          }
        }

        const updatedList = clips.map(clip => {
          if (!targetSet.has(clip.id)) return clip;
          if (!workingCues.length) {
            return {
              ...clip,
              subtitleStatus: 'error' as const,
              subtitleError: 'Sign in (or load a video with saved captions) to generate speech subtitles automatically.',
            };
          }
          const draft = buildClipEditorDraft(workingCues, clip.start, clip.end, {
            templateName: setupConfig.templateName,
            writingSystem: setupConfig.writingSystem,
          });
          if (!draft.captions.length) {
            return {
              ...clip,
              subtitleStatus: 'error' as const,
              subtitleError: 'No speech transcript cues overlap this trim range.',
            };
          }
          return {
            ...clip,
            editor: draft,
            editedInCaptioner: false,
            subtitleStatus: 'ready' as const,
            subtitleError: undefined,
            subtitleRange: { start: clip.start, end: clip.end },
          };
        });

        setClips(updatedList);
        const readyCount = updatedList.filter(c => targetSet.has(c.id) && c.subtitleStatus === 'ready').length;
        if (readyCount > 0) {
          setNotice(
            `Subtitles ready for ${readyCount} clip${readyCount === 1 ? '' : 's'} with ${
              setupConfig.templateName === 'none' ? 'default style' : setupConfig.templateName
            }.`,
          );
        }
        return updatedList;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Subtitle generation failed.';
        setClips(prev =>
          prev.map(c =>
            targetSet.has(c.id) && c.subtitleStatus === 'generating'
              ? { ...c, subtitleStatus: 'error', subtitleError: msg }
              : c,
          ),
        );
        setError(msg);
        return clips;
      } finally {
        setSubtitling(false);
      }
    },
    [source, clips, cues, setupConfig],
  );

  // Open clip in Captioner (isolated handoff + clipId for round-trip sync)
  const handoffClipToCaptioner = useCallback(
    async (mediaFile: File, clip: PersistedClipperClip) => {
      handoffAbortRef.current?.abort();
      const controller = new AbortController();
      handoffAbortRef.current = controller;
      setError('');
      setHandoffClipId(clip.id);
      setHandoffProgress({ stage: 'preparing', percent: 0 });

      try {
        const checkUrl = URL.createObjectURL(mediaFile);
        let sourceInfo: { duration: number; width: number; height: number };
        try {
          sourceInfo = await readVideoMetadata(checkUrl);
        } finally {
          URL.revokeObjectURL(checkUrl);
        }

        if (clip.start >= sourceInfo.duration - 0.5) {
          throw new Error(
            `Selected clip starts at ${formatClock(clip.start)}, but this video is only ${formatClock(sourceInfo.duration)} long.`,
          );
        }

        const safeRange = clampClipRange(clip.start, clip.end, sourceInfo.duration, 0.5, 900);
        const trimmedBlob = await browserTrimClip(
          mediaFile,
          safeRange.start,
          safeRange.end,
          controller.signal,
          setHandoffProgress,
          {
            ratio,
            points: clip.faceFollow && clip.start === clip.faceFollow.start && clip.end === clip.faceFollow.end
              ? clip.faceFollow.points : [],
          },
        );

        const safeName =
          clip.title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 40) || 'clip';
        const trimmedFile = new File([trimmedBlob], `${safeName}.mp4`, { type: 'video/mp4' });

        const trimmedUrl = URL.createObjectURL(trimmedFile);
        let trimmedInfo: { duration: number; width: number; height: number };
        try {
          trimmedInfo = await readVideoMetadata(trimmedUrl);
        } finally {
          URL.revokeObjectURL(trimmedUrl);
        }

        // Flush latest Clipper session first so Captioner can sync edits back to this exact clip ID.
        if (source) {
          await saveClipperSession({
            version: 1,
            updatedAt: Date.now(),
            sourceKind: 'local',
            localFile: source.file,
            localName: source.name,
            localDuration: source.duration,
            localWidth: source.width,
            localHeight: source.height,
            sourceThumbnail: source.thumbnail,
            cues,
            clips,
            selectedIds,
            activeId: clip.id,
            setup: setupConfig,
          });
        }

        const targetScope = 'captionroom-clipper-draft';
        const fingerprint = await videoFingerprint(trimmedFile);
        const key = `${targetScope}:${fingerprint}`;
        const effectiveEnd = Math.min(
          safeRange.end,
          safeRange.start + Math.max(0.2, trimmedInfo.duration - 0.01),
        );

        const draft =
          clip.editor && (clip.editedInCaptioner || clip.subtitleStatus === 'ready')
            ? clampEditorToDuration(clip.editor, trimmedInfo.duration)
            : buildClipEditorDraft(cues, safeRange.start, effectiveEnd, {
                templateName: setupConfig.templateName,
                writingSystem: setupConfig.writingSystem,
              });

        await savePreviewVideo({ file: trimmedFile, key, ...trimmedInfo }, targetScope);
        await saveCaptions(key, draft);

        router.push(`/preview?from=clipper&clipId=${encodeURIComponent(clip.id)}`);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'Could not open this clip in Captioner.');
        }
      } finally {
        setHandoffClipId(null);
        setHandoffProgress(null);
        handoffAbortRef.current = null;
      }
    },
    [source, cues, clips, selectedIds, setupConfig, router, ratio],
  );

  // Bounded-concurrency browser MP4 export queue (concurrency = 1 for WebCodecs stability)
  const runExportQueue = useCallback(
    async (
      sourceFile: File,
      sourceDuration: number,
      clipIds: string[],
      includeSubtitles: boolean,
      clipsSnapshot: PersistedClipperClip[],
    ) => {
      if (!clipIds.length) return;
      exportAbortRef.current?.abort();
      const controller = new AbortController();
      exportAbortRef.current = controller;
      setError('');
      setExportQueueRunning(true);

      // Mark queued
      setExportStates(prev => {
        const next = { ...prev };
        for (const id of clipIds) {
          if (next[id]?.url) URL.revokeObjectURL(next[id].url!);
          next[id]?.release?.();
          next[id] = { status: 'queued', percent: 0 };
        }
        return next;
      });

      try {
        const limits = await resolveExportMediaLimits(controller.signal);

        for (const id of clipIds) {
          if (controller.signal.aborted) break;
          const clip = clipsSnapshot.find(c => c.id === id);
          if (!clip) continue;

          if (clip.start >= sourceDuration - 0.5) {
            setExportStates(prev => ({
              ...prev,
              [id]: {
                status: 'error',
                error: `Clip starts at ${formatClock(clip.start)}, beyond file length ${formatClock(sourceDuration)}.`,
              },
            }));
            continue;
          }

          setExportStates(prev => ({ ...prev, [id]: { status: 'exporting', percent: 0 } }));
          try {
            const clipHasSubtitles = Boolean(clip.editor?.captions.length);
            const exported = await exportClipMp4InBrowser({
              sourceFile,
              sourceDuration,
              clip,
              sourceCues: cues,
              setup: setupConfig,
              framing: { ratio, points: clip.faceFollow && clip.start === clip.faceFollow.start && clip.end === clip.faceFollow.end
                ? clip.faceFollow.points : [] },
              includeSubtitles: includeSubtitles || clipHasSubtitles,
              limits,
              signal: controller.signal,
              onProgress: p =>
                setExportStates(prev => ({
                  ...prev,
                  [id]: { status: 'exporting', percent: p.percent ?? prev[id]?.percent ?? 0 },
                })),
            });

            const blobUrl = URL.createObjectURL(exported.blob);
            setExportStates(prev => ({
              ...prev,
              [id]: {
                status: 'done',
                percent: 100,
                filename: exported.filename,
                url: blobUrl,
                release: exported.release,
              },
            }));
            triggerDownloadUrl(blobUrl, exported.filename);
          } catch (err) {
            if (controller.signal.aborted) break;
            setExportStates(prev => ({
              ...prev,
              [id]: {
                status: 'error',
                error: err instanceof Error ? err.message : 'MP4 export failed.',
              },
            }));
          }
        }
      } finally {
        setExportQueueRunning(false);
        exportAbortRef.current = null;
      }
    },
    [cues, setupConfig, ratio],
  );

  const requestExportClips = useCallback(
    (clipIds: string[], bypassMissingPrompt = false, clipsOverride?: PersistedClipperClip[]) => {
      if (!source || !clipIds.length || exportQueueRunning) return;
      const list = clipsOverride ?? clips;
      const targets = list.filter(c => clipIds.includes(c.id));
      const missingCount = targets.filter(
        c => c.subtitleStatus !== 'ready' || !c.editor?.captions.length,
      ).length;

      if (!bypassMissingPrompt && missingCount > 0) {
        setPendingExportModal({ clipIds, missingCount });
        return;
      }

      void runExportQueue(source.file, source.duration, clipIds, missingCount === 0, list);
    },
    [source, clips, exportQueueRunning, runExportQueue],
  );

  const handleOpenInCaptionerClick = useCallback(
    (clip: PersistedClipperClip) => {
      if (source && !handoffClipId) void handoffClipToCaptioner(source.file, clip);
    },
    [source, handoffClipId, handoffClipToCaptioner],
  );

  // Active clip live caption preview (using real CaptionOverlay renderer!)
  const activeClipRelativeTime = activeClip ? Math.max(0, Math.min(activeClip.end - activeClip.start, currentTime - activeClip.start)) : 0;
  const faceTrack = activeClip?.faceFollow;
  const framingEnabled = source && faceTrack && faceTrack.start === activeClip.start && faceTrack.end === activeClip.end;
  const crop = source && source.width > 0 && source.height > 0
    ? clipperCrop(source.width, source.height, { ratio, points: framingEnabled ? faceTrack.points : [] }, currentTime)
    : undefined;
  async function toggleFaceFollow() {
    if (!source || !activeClip || tracking) return;
    if (framingEnabled) {
      setClips(items => items.map(item => item.id === activeClip.id ? { ...item, faceFollow: undefined } : item));
      return;
    }
    const controller = new AbortController();
    faceAbort.current = controller;
    setTracking(true);
    setError('');
    try {
      const { id, start, end } = activeClip;
      const points = await trackClipperFaces(source.file, start, end, controller.signal);
      if (!controller.signal.aborted) {
        setClips(items => items.map(item => item.id === id && item.start === start && item.end === end
          ? { ...item, faceFollow: { start, end, points } } : item));
      }
    } catch (problem) {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'Face follow could not run.');
    } finally {
      setTracking(false);
    }
  }
  const activeOverlayCaption = useMemo(() => {
    const editor = activeClip?.editor;
    if (!editor?.captions.length) return null;
    return (
      editor.captions.find(
        c => activeClipRelativeTime >= c.start && activeClipRelativeTime <= c.end,
      ) ?? editor.captions[0]
    );
  }, [activeClip, activeClipRelativeTime]);

  const completedExports = useMemo(
    () =>
      Object.entries(exportStates)
        .filter(([, job]) => job.status === 'done' && job.url && job.filename)
        .map(([id, job]) => ({ id, filename: job.filename!, url: job.url! })),
    [exportStates],
  );

  const busyDiscovering = stage === 'reading' || stage === 'transcribing' || stage === 'finding';

  return (
    <main
      className="clipper-page"
      onDragOver={event => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          setDragging(true);
        }
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={event => {
        setDragging(false);
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        const file = event.dataTransfer.files[0];
        if (file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name)) {
          void loadLocalFile(file);
        } else {
          setError('Drop a video file (MP4, MOV, or WebM).');
        }
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        aria-label="Choose video for Clipper"
        accept="video/mp4,video/webm,video/quicktime,.mov,.m4v,.mkv"
        hidden
        onChange={e => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (file) void loadLocalFile(file);
        }}
      />

      {/* Top Header with Captioner | Clipper switch and Light/Dark/System theme toggle */}
      <header className="clipper-header">
        <div className="clipper-header-left">
          <Brand />
          <nav className="mode-switcher" aria-label="Workspace mode">
            <Link href={captionerHref}>Captioner</Link>
            <Link
              href={returnScope ? `/clipper?scope=${encodeURIComponent(returnScope)}` : '/clipper'}
              aria-current="page"
            >
              <Scissors size={14} aria-hidden="true" />
              <span>Clipper</span>
            </Link>
          </nav>
        </div>
        <div className="clipper-controls-left">
          <ThemeToggle compact />
          <Link href="/clipper/dashboard" className="clipper-btn">Dashboard</Link>
          <Link href="/clip" className="clipper-btn">
            Overview
          </Link>
        </div>
      </header>

      <div className="clipper-container">
        {/* Upload Lead (when no source loaded) */}
        {!source && (
          <section
            className="clipper-dropzone"
            data-dragging={dragging}
            aria-label="Upload local video"
          >
            <div className="clipper-dropzone-icon" aria-hidden="true">
              <Upload size={24} />
            </div>
            <h1>Find the best clips in your video</h1>
            <p>
              Drop a local MP4 or MOV here. Clipper reads the video on your device, finds the strongest moments automatically, and exports captioned MP4s in your browser.
            </p>
            <div className="clipper-dropzone-actions">
              <button
                type="button"
                className="clipper-btn clipper-btn-primary"
                disabled={busyDiscovering}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={15} aria-hidden="true" />
                <span>Choose video</span>
              </button>
              <button
                type="button"
                className="clipper-btn"
                disabled={busyDiscovering}
                onClick={() => void loadSampleVideo()}
              >
                <Film size={15} aria-hidden="true" />
                <span>Load sample reel</span>
              </button>
            </div>
          </section>
        )}

        {/* Loaded Source Summary + Collapsible Setup */}
        {source && (
          <>
            <div className="clipper-source-summary">
              <div className="clipper-controls-left">
                <div className="clipper-source-thumb">
                  {source.thumbnail ? (
                    <img src={source.thumbnail} alt="" />
                  ) : (
                    <Film size={18} />
                  )}
                </div>
                <div className="clipper-source-meta">
                  <strong>{source.name}</strong>
                  <span>On your device · {(source.file.size / (1024 * 1024)).toFixed(1)} MB · {formatClock(source.duration)}</span>
                </div>
              </div>

              <div className="clipper-controls-left">
                <button
                  type="button"
                  className="clipper-btn"
                  disabled={busyDiscovering || exportQueueRunning}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} aria-hidden="true" />
                  <span>Change video</span>
                </button>
                <button
                  type="button"
                  className="clipper-btn"
                  aria-expanded={setupExpanded}
                  onClick={() => setSetupExpanded(prev => !prev)}
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  <span>Setup</span>
                  {setupExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                <button
                  type="button"
                  className="clipper-btn"
                  title="Clear source"
                  disabled={busyDiscovering || exportQueueRunning}
                  onClick={() => {
                    setSource(null);
                    setClips([]);
                    setSelectedIds([]);
                    setCues([]);
                    setExportStates({});
                    setNotice('');
                    setError('');
                    void saveClipperSession(null).catch(() => {});
                  }}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Collapsible Optional Setup Panel */}
            <div className="clipper-setup-collapse" hidden={!setupExpanded}>
              <div className="clipper-setup-collapse-bar">
                <span className="clipper-timecode">
                  Defaults: {setupConfig.language.toUpperCase()} ·{' '}
                  {setupConfig.writingSystem === 'roman' ? 'Roman Hinglish' : 'Devanagari'} ·{' '}
                  Length: {setupConfig.clipLength} · Clips: {setupConfig.clipCount} · Template:{' '}
                  {setupConfig.templateName === 'none' ? 'None' : setupConfig.templateName}
                </span>
                {setupExpanded && (
                  <button
                    type="button"
                    className="clipper-btn clipper-btn-primary clipper-btn-sm"
                    disabled={busyDiscovering || exportQueueRunning}
                    onClick={() => {
                      setSetupExpanded(false);
                      void runLocalDiscovery(source, cues, setupConfig);
                    }}
                  >
                    <RefreshCw size={13} aria-hidden="true" />
                    <span>Apply &amp; re-find clips</span>
                  </button>
                )}
              </div>

              {setupExpanded && (
                <div className="clipper-setup-inline">
                  <label className="clipper-setup-field">
                    <span>Subtitle language</span>
                    <select
                      aria-label="Setup spoken language"
                      value={setupConfig.language}
                      onChange={e =>
                        setSetupConfig(prev => ({
                          ...prev,
                          language: e.target.value as ClipperTranscriptLang,
                        }))
                      }
                    >
                      <option value="auto">Auto (EN/HI)</option>
                      <option value="en">English</option>
                      <option value="hi">Hindi (हिन्दी)</option>
                    </select>
                  </label>

                  <label className="clipper-setup-field">
                    <span>Writing system</span>
                    <select
                      aria-label="Setup writing system"
                      value={setupConfig.writingSystem}
                      onChange={e =>
                        setSetupConfig(prev => ({
                          ...prev,
                          writingSystem: e.target.value as ClipperWritingSystem,
                        }))
                      }
                    >
                      <option value="roman">Roman (Hinglish)</option>
                      <option value="devanagari">Devanagari (देवनागरी)</option>
                    </select>
                  </label>

                  <div className="clipper-setup-field">
                    <span>Clip length</span>
                    <div className="clipper-pill-row" role="group" aria-label="Clip length">
                      {(
                        [
                          { id: 'auto', label: 'Auto' },
                          { id: 'under30', label: 'Under 30s' },
                          { id: '30to60', label: '30–60s' },
                          { id: '60to90', label: '60–90s' },
                        ] as Array<{ id: ClipperLengthPreset; label: string }>
                      ).map(opt => (
                        <button
                          key={opt.id}
                          type="button"
                          className="clipper-pill-btn"
                          aria-pressed={setupConfig.clipLength === opt.id}
                          onClick={() => setSetupConfig(prev => ({ ...prev, clipLength: opt.id }))}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="clipper-setup-field">
                    <span>Number of clips</span>
                    <div className="clipper-pill-row" role="group" aria-label="Number of clips">
                      {(['auto', 3, 5, 8] as ClipperCountOption[]).map(opt => (
                        <button
                          key={String(opt)}
                          type="button"
                          className="clipper-pill-btn"
                          aria-pressed={setupConfig.clipCount === opt}
                          onClick={() => setSetupConfig(prev => ({ ...prev, clipCount: opt }))}
                        >
                          {opt === 'auto' ? 'Auto' : String(opt)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="clipper-setup-field">
                    <span>Aspect ratio</span>
                    <div className="clipper-pill-row" role="group" aria-label="Aspect ratio">
                      {(['9:16', '1:1', '16:9'] as ClipperAspectRatio[]).map(ratio => (
                        <button
                          key={ratio}
                          type="button"
                          className="clipper-pill-btn"
                          aria-pressed={setupConfig.aspectRatio === ratio}
                          onClick={() => setSetupConfig(prev => ({ ...prev, aspectRatio: ratio }))}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="clipper-setup-field" style={{ gridColumn: '1 / -1' }}>
                    <span>Captionroom template</span>
                    <div className="clipper-template-grid" role="radiogroup" aria-label="Captionroom template">
                      {TEMPLATE_CHOICES.map(tpl => {
                        const selected = setupConfig.templateName === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            className="clipper-tpl-card"
                            data-selected={selected}
                            onClick={() => setSetupConfig(prev => ({ ...prev, templateName: tpl.id }))}
                          >
                            <div className="clipper-tpl-preview">
                              <ClipperTemplatePreview template={tpl.id} />
                              {selected && (
                                <span className="clipper-tpl-check" aria-hidden="true">
                                  <Check size={11} />
                                </span>
                              )}
                            </div>
                            <span className="clipper-tpl-name">{tpl.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* Processing Stage Indicator with Cancel & Retry */}
        {busyDiscovering && (
          <div className="clipper-stage-banner" role="status">
            <div className="clipper-stages-list">
              <span
                className="clipper-stage-chip"
                data-state={stage === 'reading' ? 'active' : 'done'}
              >
                {stage === 'reading' ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                Reading video
              </span>
              <span
                className="clipper-stage-chip"
                data-state={
                  stage === 'transcribing' ? 'active' : stage === 'finding' ? 'done' : 'pending'
                }
              >
                {stage === 'transcribing' ? (
                  <Loader2 size={14} />
                ) : stage === 'finding' ? (
                  <Check size={14} />
                ) : null}
                Transcribing audio
              </span>
              <span
                className="clipper-stage-chip"
                data-state={stage === 'finding' ? 'active' : 'pending'}
              >
                {stage === 'finding' && <Loader2 size={14} />}
                Finding clips
              </span>
            </div>
            <button
              type="button"
              className="clipper-btn clipper-btn-sm"
              onClick={() => {
                discoverAbortRef.current?.abort();
                setStage('idle');
                if (source && !clips.length) {
                  const manual: PersistedClipperClip = {
                    id: 'manual-1',
                    title: 'Manual Clip 1',
                    start: 0,
                    end: Number(Math.min(source.duration, 30).toFixed(2)),
                    source: 'manual',
                    subtitleStatus: 'none',
                  };
                  setClips([manual]);
                  setSelectedIds([manual.id]);
                  setActiveId(manual.id);
                }
              }}
            >
              Cancel
            </button>
          </div>
        )}

        {error && (
          <div className="clipper-banner clipper-banner-error" role="alert">
            <span>{error}</span>
            <div className="clipper-controls-left">
              {source && stage === 'error' && (
                <button
                  type="button"
                  className="clipper-btn clipper-btn-sm"
                  onClick={() => void runLocalDiscovery(source, cues, setupConfig)}
                >
                  Retry
                </button>
              )}
              <button type="button" className="clipper-btn clipper-btn-sm" onClick={() => setError('')}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        {notice && !error && !busyDiscovering && (
          <div className="clipper-banner clipper-banner-info" role="status">
            <span>{notice}</span>
          </div>
        )}

        {/* Completed Downloads Fallback Tray (in case browser blocks multi-download) */}
        {completedExports.length > 0 && (
          <div className="clipper-downloads-tray" aria-label="Completed MP4 downloads">
            <div className="clipper-controls-row">
              <h3>Ready to save ({completedExports.length} MP4{completedExports.length === 1 ? '' : 's'})</h3>
              <span className="clipper-yt-note">
                If your browser blocked automatic downloads, save each file below.
              </span>
            </div>
            <div className="clipper-downloads-list">
              {completedExports.map(item => (
                <a
                  key={item.id}
                  href={item.url}
                  download={item.filename}
                  className="clipper-btn clipper-btn-mint clipper-btn-sm"
                >
                  <Download size={13} aria-hidden="true" />
                  <span>Save {item.filename}</span>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Batch toolbar and split workspace */}
        {source && clips.length > 0 && (
          <>

            {/* Batch Action Toolbar */}
            <div className="clipper-batch-bar" aria-label="Batch clip actions">
              <label className="clipper-select-all">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  aria-label="Select all clips"
                />
                <span>
                  Select all ({selectedIds.length} of {clips.length} selected)
                </span>
              </label>

              <div className="clipper-controls-left">
                <button
                  type="button"
                  className="clipper-btn"
                  disabled={selectedIds.length === 0 || subtitling || exportQueueRunning}
                  onClick={() => void generateSubtitlesForClips(selectedIds)}
                >
                  <Subtitles size={14} aria-hidden="true" />
                  <span>Generate subtitles for selected clips ({selectedIds.length})</span>
                </button>
                <button
                  type="button"
                  className="clipper-btn clipper-btn-mint"
                  disabled={subtitling || exportQueueRunning}
                  onClick={() => void generateSubtitlesForClips(clips.map(c => c.id))}
                >
                  <Subtitles size={14} aria-hidden="true" />
                  <span>Generate subtitles for all clips ({clips.length})</span>
                </button>
                <button
                  type="button"
                  className="clipper-btn"
                  disabled={!source || selectedIds.length === 0 || subtitling || exportQueueRunning}
                  onClick={() => requestExportClips(selectedIds)}
                >
                  <Download size={14} aria-hidden="true" />
                  <span>Download selected ({selectedIds.length})</span>
                </button>
                <button
                  type="button"
                  className="clipper-btn clipper-btn-primary"
                  disabled={!source || subtitling || exportQueueRunning}
                  onClick={() => requestExportClips(clips.map(c => c.id))}
                >
                  <Download size={14} aria-hidden="true" />
                  <span>Download all ({clips.length})</span>
                </button>
                {exportQueueRunning && (
                  <button
                    type="button"
                    className="clipper-btn"
                    onClick={() => exportAbortRef.current?.abort()}
                  >
                    Cancel exports
                  </button>
                )}
              </div>
            </div>

            <div className="clipper-main">
              {/* Left (Desktop) / Top (Mobile): One Active Player + Shared Trim Timeline */}
              <section className="clipper-stage" aria-label="Clip preview and trim">
                <div className="clipper-card clipper-player-card">
                  <div ref={playerFrameRef} className="clipper-player-frame" style={crop ? {
                    aspectRatio: ratio, width: `min(100%, ${430 * ratio}px)`, marginInline: 'auto',
                  } : undefined}>
                    <video
                      ref={videoRef}
                      src={source.url}
                      playsInline
                      muted={muted}
                      onClick={togglePlay}
                      preload="metadata"
                      onLoadedMetadata={event => {
                        event.currentTarget.volume = volume / 100;
                        if (clipStart !== undefined) seekClip(clipStart);
                      }}
                      onTimeUpdate={syncPlayback}
                      onEnded={syncPlayback}
                      onPlay={() => setPlaying(true)}
                      onPause={() => setPlaying(false)}
                      style={crop ? {
                        objectFit: 'cover',
                        objectPosition: `${100*crop.x/Math.max(1, source.width-crop.width)}% ${100*crop.y/Math.max(1, source.height-crop.height)}%`,
                      } : undefined}
                    />
                    {activeClip?.editor && activeOverlayCaption && (
                      <div className="clipper-caption-overlay" aria-hidden="true">
                        <CaptionOverlay
                          caption={activeOverlayCaption}
                          style={activeClip.editor.style}
                          timecode={activeClipRelativeTime}
                          width={playerBox.width}
                          height={playerBox.height}
                          paused={!playing}
                          liveMotion={playing}
                        />
                      </div>
                    )}
                    {safeVisible && <SafeViewGuide profile={safeProfile} opacity={guideOpacity} />}
                    {grid !== 'off' && <div className="clipper-preview-grid" data-grid={grid} aria-hidden="true" />}
                  </div>

                  {activeClip && (
                    <div className="clipper-controls-row">
                      <div className="clipper-controls-left">
                          <button
                            type="button"
                            className="clipper-btn clipper-btn-primary"
                            onClick={togglePlay}
                            disabled={Boolean(handoffClipId) || busyDiscovering}
                          >
                            {playing ? <Pause size={15} /> : <Play size={15} />}
                            <span>{playing ? 'Pause' : 'Play clip'}</span>
                          </button>
                        <span className="clipper-timecode">
                          {formatPreciseClock(activeClipRelativeTime)} / {formatPreciseClock(activeClip.end - activeClip.start)}
                        </span>
                      </div>

                      <div className="clipper-controls-left">
                        {activeClip.subtitleStatus === 'stale' && (
                          <button
                            type="button"
                            className="clipper-btn clipper-btn-sm"
                            disabled={subtitling}
                            onClick={() => void generateSubtitlesForClips([activeClip.id])}
                          >
                            <RefreshCw size={13} />
                            <span>Regenerate subtitles</span>
                          </button>
                        )}
                        {clips.length > 1 && (
                          <button
                            type="button"
                            className="clipper-btn clipper-btn-sm"
                            disabled={Boolean(handoffClipId) || exportQueueRunning}
                            onClick={deleteActiveClip}
                            title="Delete selected clip"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="clipper-btn clipper-btn-primary"
                          disabled={!source || Boolean(handoffClipId) || exportQueueRunning}
                          onClick={() => handleOpenInCaptionerClick(activeClip)}
                        >
                          <ArrowUpRight size={15} />
                          <span>
                            {handoffClipId === activeClip.id
                              ? `Opening (${handoffProgress?.percent ?? 0}%)…`
                              : 'Open in Captioner'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                  {source && <div className="clipper-preview-tools" aria-label="Preview controls">
                    <SafeViewControl profile={safeProfile} active={safeVisible} opacity={guideOpacity}
                      onToggle={() => setSafeVisible(value => !value)}
                      onSelect={value => { setSafeProfile(value); setSafeVisible(true); }}
                      onOpacity={setGuideOpacity} />
                    <label>Alignment guides
                      <select aria-label="Alignment guides" value={grid} onChange={event => setGrid(event.currentTarget.value as typeof grid)}>
                        <option value="off">Off</option><option value="center">Center</option><option value="thirds">Thirds</option>
                      </select>
                    </label>
                    <label>Aspect
                      <select aria-label="Preview aspect ratio" value={setupConfig.aspectRatio}
                        onChange={event => {
                          const aspectRatio = event.currentTarget.value as ClipperSetupConfig['aspectRatio'];
                          setSetupConfig(previous => ({ ...previous, aspectRatio }));
                        }}>
                        <option value="9:16">9:16</option><option value="1:1">1:1</option><option value="16:9">16:9</option>
                      </select>
                    </label>
                    {activeClip?.editor && <label>Caption alignment
                      <select aria-label="Caption alignment" value={activeClip.editor.style.alignment}
                        onChange={event => {
                          const editor = activeClip.editor;
                          if (!editor) return;
                          const alignment = event.currentTarget.value as typeof editor.style.alignment;
                          updateActiveClip({ editor: { ...editor, style: { ...editor.style, alignment } } });
                        }}>
                        <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
                      </select>
                    </label>}
                    <PreviewVolume volume={volume} muted={muted} disabled={false} onToggleMute={() => setMuted(value => !value)}
                      onVolume={value => {
                        setVolume(value);
                        setMuted(false);
                        if (videoRef.current) videoRef.current.volume = value / 100;
                      }} />
                  </div>}


                </div>

                {/* Shared Trim Timeline */}
                {activeClip && (
                  <div className="clipper-card clipper-timeline-card" aria-label="Clip trim timeline">
                    <div className="clipper-timeline-head">
                      <h3>Trim timeline</h3>
                      {source && <button className="clipper-btn clipper-btn-sm" type="button"
                        aria-pressed={Boolean(framingEnabled)} disabled={tracking || exportQueueRunning}
                        onClick={() => void toggleFaceFollow()}>
                        {tracking ? 'Finding faces…' : 'Face follow'}
                      </button>}
                      <span className="clipper-timecode">
                        Source: {formatClock(totalDuration)}
                      </span>
                    </div>

                    <ClipperTrimTimeline key={activeClip.id} file={source?.file} range={activeClip}
                      duration={totalDuration} time={currentTime} minimum={MIN_CLIP_SECONDS}
                      disabled={Boolean(handoffClipId) || exportQueueRunning}
                      onTrim={updateActiveClip} onSeek={seekClip} />

                    <div className="clipper-inputs-row">
                      <input
                        type="text"
                        className="clipper-title-input"
                        value={activeClip.title}
                        aria-label="Clip title"
                        onChange={e => updateActiveClip({ title: e.target.value })}
                        disabled={Boolean(handoffClipId) || exportQueueRunning}
                      />
                      <label className="clipper-field">
                        <span>Source in (s)</span>
                        <input aria-label="Start (s)"
                          type="number"
                          step={0.5}
                          min={0}
                          max={Math.max(0, activeClip.end - MIN_CLIP_SECONDS)}
                          value={activeClip.start}
                          onChange={e => updateActiveClip({ start: Number(e.target.value) })}
                          disabled={Boolean(handoffClipId) || exportQueueRunning}
                        />
                      </label>
                      <label className="clipper-field">
                        <span>Source out (s)</span>
                        <input aria-label="End (s)"
                          type="number"
                          step={0.5}
                          min={Math.min(totalDuration, activeClip.start + MIN_CLIP_SECONDS)}
                          max={totalDuration}
                          value={activeClip.end}
                          onChange={e => updateActiveClip({ end: Number(e.target.value) })}
                          disabled={Boolean(handoffClipId) || exportQueueRunning}
                        />
                      </label>
                    </div>
                  </div>
                )}
              </section>

              {/* Right (Desktop) / Bottom (Mobile): Suggested Clips Result List */}
              <aside className="clipper-card clipper-list-panel" aria-label="Suggested clips">
                <div className="clipper-panel-head">
                  <h2>Suggested clips ({clips.length})</h2>
                  <button
                    type="button"
                    className="clipper-btn clipper-btn-sm"
                    disabled={busyDiscovering || exportQueueRunning}
                    onClick={addManualClip}
                  >
                    <Plus size={14} />
                    <span>Add clip</span>
                  </button>
                </div>

                <div className="clipper-list">
                  {clips.map((clip, idx) => {
                    const isActive = activeClip?.id === clip.id;
                    const isSelected = selectedSet.has(clip.id);
                    const job = exportStates[clip.id];

                    return (
                      <article
                        key={clip.id}
                        className="clipper-item"
                        data-active={isActive}
                      >
                        <div className="clipper-item-row">
                          <input
                            type="checkbox"
                            className="clipper-item-check"
                            checked={isSelected}
                            aria-label={`Select ${clip.title}`}
                            onChange={() => toggleSelectClip(clip.id)}
                          />

                          <div className="clipper-item-thumb">
                            {clip.thumbnailDataUrl ? (
                              <img src={clip.thumbnailDataUrl} alt="" />
                            ) : (
                              <Film size={16} />
                            )}
                          </div>

                          <div className="clipper-item-body">
                            <button
                              type="button"
                              className="clipper-item-select-btn"
                              aria-pressed={isActive}
                              onClick={() => selectClip(clip)}
                            >
                              <div className="clipper-item-top">
                                <span>
                                  #{idx + 1} · {formatClock(clip.start)} – {formatClock(clip.end)} (
                                  {Math.max(1, Math.round(clip.end - clip.start))}s)
                                </span>
                                {clip.score !== undefined && (
                                  <span className="clipper-score">
                                    <Sparkles size={10} />
                                    {clip.score.toFixed(1)}
                                  </span>
                                )}
                              </div>
                              <div className="clipper-item-title" title={clip.title}>{clip.title}</div>
                              {clip.reason && (
                                <div className="clipper-item-reason" title={clip.reason}>{clip.reason}</div>
                              )}
                            </button>

                            <div className="clipper-item-badges">
                              {clip.subtitleStatus === 'ready' && (
                                <span className="clipper-pill-status" data-tone="ok">
                                  <Check size={11} />
                                  {clip.editedInCaptioner
                                    ? 'Edited in Captioner'
                                    : `Subtitles ready (${clip.editor?.captions.length ?? 0})`}
                                </span>
                              )}
                              {clip.subtitleStatus === 'none' && (
                                <span className="clipper-pill-status">No subtitles</span>
                              )}
                              {clip.subtitleStatus === 'generating' && (
                                <span className="clipper-pill-status">Generating subtitles…</span>
                              )}
                              {clip.subtitleStatus === 'stale' && (
                                <span className="clipper-pill-status" data-tone="warn">
                                  Range changed — regenerate?
                                </span>
                              )}
                              {clip.subtitleStatus === 'error' && (
                                <span className="clipper-pill-status" data-tone="err">
                                  {clip.subtitleError || 'Subtitle error'}
                                </span>
                              )}

                              {job?.status === 'queued' && (
                                <span className="clipper-pill-status">Queued</span>
                              )}
                              {job?.status === 'exporting' && (
                                <span className="clipper-pill-status" data-tone="ok">
                                  Exporting {job.percent ?? 0}%
                                </span>
                              )}
                              {job?.status === 'done' && (
                                <span className="clipper-pill-status" data-tone="ok">
                                  MP4 ready
                                </span>
                              )}
                              {job?.status === 'error' && (
                                <span className="clipper-pill-status" data-tone="err">
                                  {job.error || 'Export failed'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="clipper-item-actions">
                          <button
                            type="button"
                            className="clipper-btn clipper-btn-sm"
                            disabled={!source || Boolean(handoffClipId) || exportQueueRunning}
                            onClick={() => handleOpenInCaptionerClick(clip)}
                          >
                            <ArrowUpRight size={13} />
                            <span>Open in Captioner</span>
                          </button>

                          <button
                            type="button"
                            className="clipper-btn clipper-btn-mint clipper-btn-sm"
                            disabled={!source || Boolean(handoffClipId) || exportQueueRunning}
                            onClick={() => requestExportClips([clip.id])}
                          >
                            <Download size={13} />
                            <span>Download MP4</span>
                          </button>

                          {clip.subtitleStatus === 'error' && (
                            <button
                              type="button"
                              className="clipper-btn clipper-btn-sm"
                              disabled={subtitling}
                              onClick={() => void generateSubtitlesForClips([clip.id])}
                            >
                              Retry subtitles
                            </button>
                          )}

                          {job?.status === 'error' && (
                            <button
                              type="button"
                              className="clipper-btn clipper-btn-sm"
                              disabled={exportQueueRunning}
                              onClick={() => requestExportClips([clip.id], true)}
                            >
                              Retry MP4
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </aside>
            </div>
            <ClipperSourceTimeline file={source?.file} clips={clips} activeId={activeClip?.id}
              duration={totalDuration} currentTime={currentTime} minimum={MIN_CLIP_SECONDS}
              disabled={Boolean(handoffClipId) || exportQueueRunning}
              onSelect={selectClip} onTrim={updateActiveClip} />
          </>
        )}
      </div>

      {/* Explicit choice when downloading clips that don't have subtitles yet */}
      {pendingExportModal && (
        <div
          className="clipper-modal-backdrop"
          role="presentation"
          onClick={e => {
            if (e.target === e.currentTarget) setPendingExportModal(null);
          }}
        >
          <div className="clipper-modal" role="dialog" aria-modal="true" aria-labelledby="missing-sub-title">
            <h3 id="missing-sub-title">
              {pendingExportModal.missingCount} clip
              {pendingExportModal.missingCount === 1 ? '' : 's'} without subtitles
            </h3>
            <p>
              Would you like to generate subtitles for the missing clips first, or export clean trimmed MP4s without subtitles?
            </p>
            <div className="clipper-modal-actions">
              <button
                type="button"
                className="clipper-btn"
                onClick={() => setPendingExportModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="clipper-btn"
                onClick={() => {
                  const ids = pendingExportModal.clipIds;
                  setPendingExportModal(null);
                  requestExportClips(ids, true);
                }}
              >
                Download without subtitles
              </button>
              <button
                type="button"
                className="clipper-btn clipper-btn-primary"
                onClick={async () => {
                  const ids = pendingExportModal.clipIds;
                  setPendingExportModal(null);
                  const updated = await generateSubtitlesForClips(ids);
                  requestExportClips(ids, true, updated);
                }}
              >
                Generate subtitles first
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
