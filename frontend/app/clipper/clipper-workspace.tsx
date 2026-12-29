'use client';

import {clipperMediaLimits} from '../../../shared/clipper-plan';
import {exportPolicies, type ExportOptions} from '../../../shared/export-policy';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Captions,
  Check,
  Download,
  Film,
  Gauge,
  Grid3X3,
  Loader2,
  Maximize,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Ratio,
  Repeat2,
  Pencil,
  Sparkles,
  Heart,
  Copy,
  Search,
  LayoutGrid,
  List,
  PanelTop,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ClipperChrome } from './clipper-chrome';
import { ClipperTrackLayers, useClipperLibrary } from './clipper-editor-media';
import { clipperCrop } from '../../../shared/clipper-framing';
import { trackClipperFaces } from './clipper-frames';
import { ClipperTrimTimeline } from './clipper-trim-timeline';
import { ClipperSourceTimeline } from './clipper-source-timeline';
import { PreviewVolume, SafeViewControl, SafeViewGuide, type SafeProfile } from '../editor/preview-controls';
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
import { templates } from '../../../shared/editor';
import { CaptionOverlay } from '../editor/caption-tools';
import { captionRenderBlocks, outputDimensions } from '../../../shared/subtitles';
import { demoEditor, demoMedia } from '../preview/demo';
import { readVideoMetadata } from '../preview/video-metadata';
import {
  loadClipperSession,
  loadPreviewVideo,
  loadSavedCaptions,
  saveCaptions,
  saveClipperSession,
  savePreviewVideo,
  videoFingerprint,
  type PersistedClipperClip,
  type PersistedClipperSession,
} from '../preview/saved-captions';
import { BrowserExportError, acquireExportGuards, browserAnalyzeAudioEnergy, browserTrimClip, checkMainThreadExportPreflight, formatExportErrorDetails } from '../preview/browser-export/client';
import type { PreviewExportProgress } from '../editor/studio';
import {
  captureVideoThumbnail,
  clampEditorToDuration,
  exportClipMp4InBrowser,
  transcribeSourceVideoOnce,
  rebaseClipperMedia,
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
  errorDetails?: string;
  notice?: string;
  filename?: string;
  url?: string;
  release?: () => void;
};

const MIN_CLIP_SECONDS = 2;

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
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const returnScope = searchParams.get('scope') || undefined;

  const [source, setSource] = useState<LocalSource | null>(null);
  const [projectName, setProjectName] = useState('');
  const [tracking, setTracking] = useState(false);
  const faceAbort = useRef<AbortController | null>(null);
  useEffect(() => () => faceAbort.current?.abort(), [source]);
  const [cues, setCues] = useState<TranscriptCue[]>([]);
  const [clips, setClips] = useState<PersistedClipperClip[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const [setupConfig, setSetupConfig] = useState<ClipperSetupConfig>(defaultClipperSetup);
  const [discoveryOptions, setDiscoveryOptions] = useState(() => ({
    clipLength: defaultClipperSetup.clipLength, clipCount: defaultClipperSetup.clipCount,
  }));
  const ratio = setupConfig.aspectRatio === '9:16' ? 9/16 : setupConfig.aspectRatio === '1:1' ? 1 : 16/9;

  const [stage, setStage] = useState<DiscoveryStage>('idle');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [playing, setPlaying] = useState(false);
  const [repeatPlayback, setRepeatPlayback] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showCaptions, setShowCaptions] = useState(true);
  const [safeVisible, setSafeVisible] = useState(false);
  const [safeProfile, setSafeProfile] = useState<SafeProfile>('reels');
  const [guideOpacity, setGuideOpacity] = useState(70);
  const [grid, setGrid] = useState<'off' | 'center' | 'thirds'>('off');
  const [volume, setVolume] = useState(100);
  const [muted, setMuted] = useState(false);
  const mediaLibrary=useClipperLibrary(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [playerBox, setPlayerBox] = useState({ width: 480, height: 270 });

  const [search, setSearch] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(searchParams.get('favorites') === '1');
  const [view, setView] = useState<'list' | 'grid' | 'focus'>('focus');
  const [platform, setPlatform] = useState<'YouTube' | 'Instagram' | 'TikTok'>('YouTube');
  const [handoffClipId, setHandoffClipId] = useState<string | null>(null);
  const [handoffProgress, setHandoffProgress] = useState<PreviewExportProgress | null>(null);

  // Bounded-concurrency export queue state
  const [exportStates, setExportStates] = useState<Record<string, ExportJobState>>({});
  const [exportQueueRunning, setExportQueueRunning] = useState(false);
  const [pendingExportIds, setPendingExportIds] = useState<string[]>([]);
  const [exportOptions, setExportOptions] = useState<ExportOptions>({ resolution: '720', quality: 'standard', fps: '30' });
  const exportDialogRef = useRef<HTMLDialogElement>(null);

  const [restoredSession, setRestoredSession] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewPanelRef = useRef<HTMLDivElement>(null);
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
  const selectClip = useCallback((clip: PersistedClipperClip) => {
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = clip.start;
    }
    setActiveId(clip.id);
    setCurrentTime(clip.start);
    setPlaying(false);
  }, []);
  const visibleClips = useMemo(() => clips.filter(clip => (!favoritesOnly || clip.favorite) && clip.title.toLowerCase().includes(search.trim().toLowerCase())), [clips, favoritesOnly, search]);
  useEffect(() => {
    if (visibleClips.length && !visibleClips.some(clip => clip.id === activeClip?.id)) selectClip(visibleClips[0]);
  }, [visibleClips, activeClip?.id, selectClip]);
  const totalDuration = source?.duration ?? 0;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allSelected = clips.length > 0 && selectedIds.length === clips.length;

  // Measure player stage for exact CaptionOverlay sizing
  const hasActiveClip = Boolean(activeClip);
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
  }, [source, hasActiveClip]);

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
          prev.map(item => (item.id === clip.id && item.start === clip.start && item.end === clip.end && !item.thumbnailDataUrl ? { ...item, thumbnailDataUrl: thumb } : item)),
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
        projectName,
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
  }, [restoredSession, source, cues, clips, selectedIds, activeId, setupConfig, projectName]);

  async function regenerateSubtitles() {
    if (!source) return;
    discoverAbortRef.current?.abort();
    const controller = new AbortController();
    discoverAbortRef.current = controller;
    setError('');
    setNotice('');
    videoRef.current?.pause();
    setStage('transcribing');
    try {
      const transcript = await transcribeSourceVideoOnce(source.file, setupConfig, controller.signal);
      if (controller.signal.aborted) return;
      if (!transcript?.length) throw new Error('No speech could be transcribed from this video.');
      setCues(transcript);
      setClips(previous => previous.map(clip => {
        const editor = buildClipEditorDraft(transcript, clip.start, clip.end, {
          templateName: clip.editor?.builtInTemplate ?? setupConfig.templateName,
          writingSystem: setupConfig.writingSystem,
        });
        if (clip.editor) Object.assign(editor,{...clip.editor,captions:editor.captions});
        return {
          ...clip, editor, subtitleStatus: editor.captions.length ? 'ready' : 'none',
          subtitleRange: editor.captions.length ? { start: clip.start, end: clip.end } : undefined,
        };
      }));
      void queryClient.invalidateQueries({ queryKey: ['clipper', 'usage'] });
      setNotice('Subtitles updated for the selected language and writing system.');
    } catch (problem) {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'Could not regenerate subtitles.');
    } finally {
      if (!controller.signal.aborted) setStage('idle');
    }
  }

  // Run automatic clip discovery pipeline for a local video
  const runLocalDiscovery = useCallback(
    async (
      localSrc: LocalSource,
      initialCues: TranscriptCue[],
      config: ClipperSetupConfig,
      previousClips: PersistedClipperClip[] = [],
      previousActive?: PersistedClipperClip | null,
    ) => {
      discoverAbortRef.current?.abort();
      const controller = new AbortController();
      discoverAbortRef.current = controller;
      setError('');
      setNotice('');
      videoRef.current?.pause();

      const opts = { clipLength: config.clipLength, clipCount: config.clipCount };
      let workingCues = initialCues;
      let subtitleNote = '';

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
              void queryClient.invalidateQueries({ queryKey: ['clipper', 'usage'] });
            }
          } catch (err) {
            if (controller.signal.aborted) return;
            // Non-fatal: continue with browser audio peak discovery when transcription isn't signed in or fails.
            subtitleNote = err instanceof Error && err.message ? err.message : 'Subtitle generation is unavailable.';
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

        const readyClips = previousClips.filter(clip => clip.subtitleStatus === 'ready' && clip.editor?.captions.length);
        const allPreviouslyReady = previousClips.length > 0 && readyClips.length === previousClips.length;
        const nextClips = segmentsToClipStates(validated).map(clip => {
          const exact = previousClips.find(previous => previous.start === clip.start && previous.end === clip.end);
          if (exact) return { ...exact, id: clip.id };
          const overlap = readyClips
            .filter(previous => previous.start < clip.end && previous.end > clip.start)
            .sort((a, b) =>
              (Math.min(b.end, clip.end) - Math.max(b.start, clip.start)) -
              (Math.min(a.end, clip.end) - Math.max(a.start, clip.start)))[0];
          if (!overlap && !allPreviouslyReady) return clip;
          const editor = buildClipEditorDraft(workingCues, clip.start, clip.end, {
            templateName: overlap?.editor ? overlap.editor.builtInTemplate ?? 'none' : config.templateName,
            writingSystem: config.writingSystem,
          });
          if (overlap?.editor) editor.style = { ...overlap.editor.style };
          if (!editor.captions.length) return clip;
          return {
            ...clip, editor, subtitleStatus: 'ready' as const,
            subtitleRange: { start: clip.start, end: clip.end },
          };
        });
        if (previousClips.length) {
          for (const job of Object.values(exportStatesRef.current)) {
            if (job.url) URL.revokeObjectURL(job.url);
            job.release?.();
          }
          setExportStates({});
        }
        setSetupConfig(previous => ({ ...previous, ...opts }));
        setClips(nextClips);
        setSelectedIds(nextClips.map(c => c.id));
        const nextActive = nextClips.find(clip => previousActive && clip.start === previousActive.start && clip.end === previousActive.end)
          ?? nextClips.find(clip => previousActive && clip.start < previousActive.end && clip.end > previousActive.start)
          ?? nextClips[0];
        if (videoRef.current && nextActive) videoRef.current.currentTime = nextActive.start;
        setActiveId(nextActive?.id ?? null);
        setCurrentTime(nextActive?.start ?? 0);
        setStage('idle');
        setNotice(
          workingCues.length
            ? `Found ${nextClips.length} suggested clips from your timed transcript.`
            : `${subtitleNote ? `${subtitleNote} ` : ''}Found ${nextClips.length} candidates from audio energy and pauses. Review for context before exporting.`,
        );
        void populateThumbnails(localSrc.url, nextClips, controller.signal);
      } catch (err) {
        if (controller.signal.aborted) return;
        setStage('error');
        if (previousClips.length) {
          setError(err instanceof Error ? err.message : 'Could not update clip suggestions.');
          return;
        }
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
    [populateThumbnails, queryClient],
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
        setProjectName(file.name.replace(/\.[^./\\]+$/, ''));
        setDiscoveryOptions({ clipLength: setupConfig.clipLength, clipCount: setupConfig.clipCount });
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
              : defaultClipperSetup.templateName,
        };
        setSetupConfig(safeSetup);
        setDiscoveryOptions({ clipLength: safeSetup.clipLength, clipCount: safeSetup.clipCount });
        setCues(saved.cues ?? []);
        setClips(saved.clips ?? []);
        setSelectedIds(saved.selectedIds ?? []);
        setActiveId(saved.activeId ?? saved.clips?.[0]?.id ?? null);

        setProjectName(saved.projectName ?? saved.localName ?? saved.localFile.name);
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
        const controller = new AbortController();
        discoverAbortRef.current = controller;
        void populateThumbnails(url, saved.clips ?? [], controller.signal);
      } catch {
        // Start fresh if IndexedDB cannot be read.
      } finally {
        if (!cancelled) setRestoredSession(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [populateThumbnails]);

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
    setPlaying(false);
  }, [source, activeClip?.id, clipStart, clipEnd]);

  const syncPlayback = useCallback(() => {
    const video = videoRef.current;
    if (!video || clipStart === undefined || clipEnd === undefined) return;
    if (video.currentTime >= clipEnd) {
      if (repeatPlayback && (!video.paused || video.ended)) {
        video.currentTime = clipStart;
        setCurrentTime(clipStart);
        if (video.paused) void video.play().catch(() => {});
        return;
      }
      video.pause();
      if (video.currentTime > clipEnd + 0.01) video.currentTime = clipEnd;
    }
    setCurrentTime(Math.max(clipStart, Math.min(clipEnd, video.currentTime)));
  }, [clipStart, clipEnd, repeatPlayback]);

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

  const invalidateClipExports = useCallback((ids: string[]) => {
    const completedIds = ids.filter(id => exportStatesRef.current[id]?.status === 'done');
    if (!completedIds.length) return;
    const remaining = { ...exportStatesRef.current };
    for (const id of completedIds) {
      const job = remaining[id];
      if (job.url) URL.revokeObjectURL(job.url);
      job.release?.();
      delete remaining[id];
    }
    exportStatesRef.current = remaining;
    setExportStates(previous => {
      const next = { ...previous };
      for (const id of completedIds) delete next[id];
      return next;
    });
  }, []);

  // Adjust one clip without touching other clips, selections, or generated subtitles
  const updateActiveClip = useCallback(
    (patch: Partial<PersistedClipperClip>) => {
      if (!activeClip || !totalDuration || exportQueueRunning || stage === 'finding' || stage === 'reading' || stage === 'transcribing') return;
      invalidateClipExports([activeClip.id]);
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
                templateName: clip.editor ? clip.editor.builtInTemplate ?? 'none' : setupConfig.templateName,
                writingSystem: setupConfig.writingSystem,
              });
              if (clip.editor) nextEditor.style = { ...clip.editor.style };
              nextSubStatus = nextEditor.captions.length ? 'ready' : 'none';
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
    [activeClip, totalDuration, cues, setupConfig.templateName, setupConfig.writingSystem, stage, exportQueueRunning, invalidateClipExports],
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
        const framing={ratio,points:clip.faceFollow && clip.start===clip.faceFollow.start && clip.end===clip.faceFollow.end
          ? clip.faceFollow.points : []};
        const targetScope = 'captionroom-clipper-draft:' + clip.id;
        const handoffKey=JSON.stringify([await videoFingerprint(mediaFile),safeRange,framing,clip.title]);
        const saved=await loadPreviewVideo(targetScope);
        controller.signal.throwIfAborted();
        const trimmedInfo = saved && saved!=='empty' && saved.handoffKey===handoffKey ? saved : await (async()=>{
          const trimmedBlob = await browserTrimClip(mediaFile,safeRange.start,safeRange.end,controller.signal,setHandoffProgress,framing);
          const safeName=clip.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'clip';
          const file=new File([trimmedBlob],`${safeName}.mp4`,{type:'video/mp4'});
          const url=URL.createObjectURL(file);
          try {
            const metadata=await readVideoMetadata(url);
            return {file,key:targetScope+':'+await videoFingerprint(file),...metadata,handoffKey};
          }finally{URL.revokeObjectURL(url);}
        })();

        // Flush latest Clipper session first so Captioner can sync edits back to this exact clip ID.
        if (source) {
          await saveClipperSession({
            version: 1,
            updatedAt: Date.now(),
            sourceKind: 'local',
            localFile: source.file,
            localName: source.name,
            projectName,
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

        const {key}=trimmedInfo;
        const effectiveEnd = Math.min(
          safeRange.end,
          safeRange.start + Math.max(0.2, trimmedInfo.duration - 0.01),
        );

        const previousStart = clip.subtitleRange?.start ?? clip.start;
        const offset = previousStart - safeRange.start;
        const draft = clip.editor && (clip.subtitleStatus === 'ready' || clip.editedInCaptioner)
          ? clampEditorToDuration({
              ...clip.editor,
              captions: clip.editor.captions.map(caption => ({
                ...caption, start: caption.start + offset, end: caption.end + offset,
                words: caption.words?.map(word => ({ ...word, start: word.start + offset, end: word.end + offset })),
              })),
            }, trimmedInfo.duration)
          : buildClipEditorDraft(cues, safeRange.start, effectiveEnd, {
              templateName: 'none',
              writingSystem: setupConfig.writingSystem,
            });

        await savePreviewVideo(trimmedInfo, targetScope);
        await saveCaptions(key, {...draft,clipperMedia:rebaseClipperMedia(clip,safeRange.start,trimmedInfo.duration)});

        router.push(`/clipper/editor/${encodeURIComponent(clip.id)}`);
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
    [source, cues, clips, selectedIds, setupConfig, router, ratio, projectName],
  );

  // Bounded-concurrency browser MP4 export queue (concurrency = 1 for WebCodecs stability)
  const runExportQueue = useCallback(
    async (
      sourceFile: File,
      sourceDuration: number,
      clipIds: string[],
      clipsSnapshot: PersistedClipperClip[],
      settings: ExportOptions,
    ) => {
      if (!clipIds.length) return;
      exportAbortRef.current?.abort();
      const controller = new AbortController();
      exportAbortRef.current = controller;
      setError('');
      setExportQueueRunning(true);
      const releaseExportGuards = acquireExportGuards();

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
        const limits = clipperMediaLimits;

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
            const clipHasSubtitles = clip.subtitleStatus === 'ready' && Boolean(clip.editor?.captions.length);
            const exported = await exportClipMp4InBrowser({
              sourceFile,
              sourceDuration,
              clip,
              sourceCues: cues,
              setup: setupConfig,
              framing: { ratio, points: clip.faceFollow && clip.start === clip.faceFollow.start && clip.end === clip.faceFollow.end
                ? clip.faceFollow.points : [] },
              includeSubtitles: clipHasSubtitles,
              settings,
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
                notice: exported.notice,
                url: blobUrl,
                release: exported.release,
              },
            }));
            if (exported.notice) setNotice(exported.notice);
            triggerDownloadUrl(blobUrl, exported.filename);
          } catch (err) {
            if (controller.signal.aborted) break;
            const errMessage = err instanceof Error ? err.message : 'MP4 export failed.';
            const errorDetails =
              err instanceof BrowserExportError
                ? err.details
                : formatExportErrorDetails({
                    code: 'unknown',
                    stage: 'rendering',
                    errorName: err instanceof Error ? err.name : 'Error',
                    message: errMessage,
                    attempts: [],
                  });
            setExportStates(prev => ({
              ...prev,
              [id]: {
                status: 'error',
                error: errMessage,
                errorDetails,
              },
            }));
          }
        }
      } finally {
        releaseExportGuards();
        setExportQueueRunning(false);
        exportAbortRef.current = null;
      }
    },
    [cues, setupConfig, ratio],
  );

  const requestExportClips = useCallback((clipIds: string[]) => {
    if (!source || !clipIds.length || exportQueueRunning || stage === 'finding' || stage === 'transcribing' || stage === 'reading') return;
    setPendingExportIds(clipIds);
    exportDialogRef.current?.showModal();
  }, [source, exportQueueRunning, stage]);

  const exportPolicy = exportPolicies[clipperMediaLimits.tier];
  const [exportPreflight, setExportPreflight] = useState<{ key: string; error?: string; warning?: string }>();
  const clipperPreflightKey = pendingExportIds.length && source
    ? `${source.width}x${source.height}:${pendingExportIds.join(',')}:${exportOptions.resolution}:${exportOptions.quality}:${exportOptions.fps}`
    : '';
  useEffect(() => {
    if (!clipperPreflightKey || !source) return;
    let active = true;
    const selected = pendingExportIds
      .map(id => clips.find(c => c.id === id))
      .filter((c): c is PersistedClipperClip => Boolean(c));
    const maxClipDuration = selected.reduce((max, c) => Math.max(max, Math.max(0.25, c.end - c.start)), 0);
    let outW: number | undefined;
    let outH: number | undefined;
    if (source.width > 0 && source.height > 0) {
      [outW, outH] = outputDimensions(source.width, source.height, exportOptions.resolution, exportPolicy.maxShortEdge);
    }
    void checkMainThreadExportPreflight({
      width: outW,
      height: outH,
      duration: maxClipDuration > 0 ? maxClipDuration : undefined,
      quality: exportOptions.quality,
      hasAudio: true,
    }).then(result => {
      if (!active) return;
      setExportPreflight({
        key: clipperPreflightKey,
        error: result.ok ? undefined : result.message,
        warning: result.ok ? result.warning : undefined,
      });
    });
    return () => { active = false; };
  }, [clipperPreflightKey, source, pendingExportIds, clips, exportOptions.resolution, exportOptions.quality, exportPolicy.maxShortEdge]);
  const exportPreflightError = clipperPreflightKey && exportPreflight?.key === clipperPreflightKey ? exportPreflight.error : undefined;
  const exportPreflightWarning = clipperPreflightKey && exportPreflight?.key === clipperPreflightKey ? exportPreflight.warning : undefined;

  const handleOpenInCaptionerClick = useCallback(
    (clip: PersistedClipperClip) => {
      if (source && !handoffClipId) void handoffClipToCaptioner(source.file, clip);
    },
    [source, handoffClipId, handoffClipToCaptioner],
  );

  // Active clip live caption preview (using real CaptionOverlay renderer!)
  const activeClipRelativeTime = activeClip ? Math.max(0, Math.min(activeClip.end - activeClip.start, currentTime - activeClip.start)) : 0;
  const activeMedia=useMemo(()=>activeClip?rebaseClipperMedia(activeClip,activeClip.start,activeClip.end-activeClip.start)??[]:[],[activeClip]);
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
  const captionBlocks = useMemo(() => activeClip?.subtitleStatus === 'ready' && activeClip.editor
    ? captionRenderBlocks(activeClip.editor.style, activeClip.editor.captions, activeClip.end - activeClip.start)
    : [], [activeClip]);
  const activeOverlayCaption = useMemo(() => {
    const captions = captionBlocks;
    if (!captions.length) return null;
    const current = captions.find(c => activeClipRelativeTime >= c.start && activeClipRelativeTime < c.end);
    if (current || playing) return current ?? null;
    return captions.find(c => c.start > activeClipRelativeTime) ?? captions[captions.length - 1];
  }, [captionBlocks, activeClipRelativeTime, playing]);
  const overlayTime = activeOverlayCaption && !playing
    ? Math.max(activeOverlayCaption.start + Math.min(.25, (activeOverlayCaption.end - activeOverlayCaption.start) / 2),
      Math.min(activeClipRelativeTime, activeOverlayCaption.end - Math.min(.12, (activeOverlayCaption.end - activeOverlayCaption.start) / 2)))
    : activeClipRelativeTime;

  const completedExports = useMemo(
    () =>
      Object.entries(exportStates)
        .filter(([, job]) => job.status === 'done' && job.url && job.filename)
        .map(([id, job]) => ({ id, filename: job.filename!, url: job.url! })),
    [exportStates],
  );

  const busyDiscovering = stage === 'reading' || stage === 'transcribing' || stage === 'finding';
  useEffect(() => {
    if (!activeClip || !visibleClips.length || busyDiscovering || exportQueueRunning || handoffClipId) return;
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat ||
        (event.target instanceof Element && event.target.closest('input, textarea, select, button, a, [contenteditable], summary'))) return;
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        const index = visibleClips.findIndex(clip => clip.id === activeClip?.id);
        const next = visibleClips[index + (event.key === 'ArrowUp' ? -1 : 1)];
        if (next) { event.preventDefault(); selectClip(next); }
      } else if (event.code === 'Space') {
        event.preventDefault();
        togglePlay();
      } else if (event.key.toLowerCase() === 'd' && activeClip) {
        event.preventDefault();
        requestExportClips([activeClip.id]);
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [activeClip, visibleClips, busyDiscovering, exportQueueRunning, handoffClipId, selectClip, togglePlay, requestExportClips]);


  return (
    <main
      className="clipper-page clipper-shell"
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
        if (!event.dataTransfer.files.length || busyDiscovering || exportQueueRunning || handoffClipId) return;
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

      <ClipperChrome />

      <dialog ref={exportDialogRef} className="clipper-export-dialog" aria-labelledby="clipper-export-title"
        onClose={() => setPendingExportIds([])}>
        <form onSubmit={event => {
          event.preventDefault();
          exportDialogRef.current?.close();
          if (source && !exportQueueRunning) void runExportQueue(source.file, source.duration, pendingExportIds, clips, exportOptions);
        }}>
          <h2 id="clipper-export-title">Export MP4</h2>
          <label>Resolution
            <select value={exportOptions.resolution} onChange={event => {
              const resolution = event.currentTarget.value as ExportOptions['resolution'];
              setExportOptions(previous => ({ ...previous, resolution }));
            }}>
              {exportPolicy.resolutions.map(value => <option key={value} value={value}>
                {value === 'original' ? 'Match clip frame' : value === '4k' ? '4K' : value + 'p'}
              </option>)}
            </select>
          </label>
          <label>Frame rate
            <select value={exportOptions.fps} onChange={event => {
              const fps = event.currentTarget.value as ExportOptions['fps'];
              setExportOptions(previous => ({ ...previous, fps }));
            }}>
              {exportPolicy.frameRates.map(value => <option key={value} value={value}>
                {value === 'source' ? 'Match source' : value + ' fps'}
              </option>)}
            </select>
          </label>
          <label>Quality
            <select value={exportOptions.quality} onChange={event => {
              const quality = event.currentTarget.value as ExportOptions['quality'];
              setExportOptions(previous => ({ ...previous, quality }));
            }}>
              {exportPolicy.qualities.map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
            </select>
          </label>
          {exportPreflightWarning && !exportPreflightError && <p className="clipper-hint" role="status">{exportPreflightWarning}</p>}
          {exportPreflightError && <p className="clipper-error" role="alert">{exportPreflightError}</p>}
          <div className="clipper-export-actions">
            <button type="button" className="clipper-btn" onClick={() => exportDialogRef.current?.close()}>Cancel</button>
            <button type="submit" className="clipper-btn clipper-btn-primary" disabled={!pendingExportIds.length || Boolean(exportPreflightError)}>
              <Download size={15} /> {pendingExportIds.length > 1 ? `Export ${pendingExportIds.length} clips` : 'Export MP4'}
            </button>
          </div>
        </form>
      </dialog>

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
              Drop a local MP4 or MOV here. Clipper reads the video on your device, finds the strongest moments automatically, and exports clips in your browser. Open a clip in Captioner to add captions.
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

        {/* Loaded source summary */}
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
                  <input className="clipper-project-name" aria-label="Workspace name" maxLength={100} value={projectName} onChange={e => setProjectName(e.target.value)} onBlur={() => setProjectName(name => name.trim() || source.name)} />
                  <span>{source.name} · {(source.file.size / (1024 * 1024)).toFixed(1)} MB · {formatClock(source.duration)}</span>
                </div>
              </div>

              <div className="clipper-controls-left">
                <button
                  type="button"
                  className="clipper-btn"
                  disabled={busyDiscovering || exportQueueRunning || Boolean(handoffClipId)}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} aria-hidden="true" />
                  <span>Change video</span>
                </button>
                <button
                  type="button"
                  className="clipper-btn"
                  title="Clear source"
                  disabled={busyDiscovering || exportQueueRunning || Boolean(handoffClipId)}
                  onClick={() => {
                    discoverAbortRef.current?.abort();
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
                  onClick={() => void runLocalDiscovery(source, cues, { ...setupConfig, ...discoveryOptions }, clips, activeClip)}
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
                <label className="clipper-search"><Search size={15}/><input type="search" aria-label="Search clips" placeholder="Search clips" value={search} onChange={e => setSearch(e.target.value)} /></label>
                <button className="clipper-btn" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(value => !value)}><Heart size={15}/> Favourites</button>
                <div className="clipper-view-switch" role="group" aria-label="Clip view">
                  {([['grid', LayoutGrid, 'Grid'], ['list', List, 'List'], ['focus', PanelTop, 'One by one']] as const).map(([id, Icon, label]) =>
                    <button key={id} type="button" className="clipper-btn clipper-btn-sm" aria-pressed={view === id} onClick={() => setView(id)}><Icon size={14}/>{label}</button>)}
                </div>
                <button
                  type="button"
                  className="clipper-btn"
                  disabled={!source || selectedIds.length === 0 || exportQueueRunning || busyDiscovering}
                  onClick={() => requestExportClips(selectedIds)}
                >
                  <Download size={14} aria-hidden="true" />
                  <span>Download selected ({selectedIds.length})</span>
                </button>
                <button
                  type="button"
                  className="clipper-btn clipper-btn-primary"
                  disabled={!source || exportQueueRunning || busyDiscovering}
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

            <ClipperSourceTimeline file={source?.file} clips={clips} activeId={activeClip?.id}
              duration={totalDuration} currentTime={currentTime} minimum={MIN_CLIP_SECONDS}
              disabled={Boolean(handoffClipId) || exportQueueRunning || busyDiscovering}
              onSelect={selectClip} onTrim={updateActiveClip} />
            <div className="clipper-main" data-view={view}>
              {/* Left (Desktop) / Top (Mobile): One Active Player + Shared Trim Timeline */}
              <section className="clipper-stage" aria-label="Clip preview and trim">
                <div ref={previewPanelRef} className="clipper-card clipper-player-card">
                  <div className="clipper-preview-tools" role="group" aria-label="Preview controls">
                    <button type="button" title="Replace video" aria-label="Replace video"
                      disabled={busyDiscovering || exportQueueRunning || Boolean(handoffClipId)}
                      onClick={() => fileInputRef.current?.click()}><RefreshCw size={15} /></button>
                    <SafeViewControl iconOnly profile={safeProfile} active={safeVisible} opacity={guideOpacity}
                      onToggle={() => setSafeVisible(value => !value)}
                      onSelect={value => { setSafeProfile(value); setSafeVisible(true); }}
                      onOpacity={setGuideOpacity} />
                    <label className="clipper-preview-icon-select" title="Alignment guides" data-active={grid !== 'off'}>
                      <Grid3X3 size={15} aria-hidden="true" />
                      <select aria-label="Alignment guides" value={grid}
                      onChange={event => setGrid(event.currentTarget.value as typeof grid)}>
                      <option value="off">Grid off</option><option value="center">Center</option><option value="thirds">Thirds</option>
                      </select>
                    </label>
                    <label className="clipper-preview-icon-select" title="Aspect ratio">
                      <Ratio size={15} aria-hidden="true" />
                      <select aria-label="Preview aspect ratio" value={setupConfig.aspectRatio}
                      onChange={event => {
                        const aspectRatio = event.currentTarget.value as ClipperSetupConfig['aspectRatio'];
                        setSetupConfig(previous => ({ ...previous, aspectRatio }));
                      }}>
                      <option value="9:16">9:16</option><option value="1:1">1:1</option><option value="16:9">16:9</option>
                      </select>
                    </label>
                    <button type="button" title="Show captions" aria-label="Show captions" aria-pressed={showCaptions}
                      onClick={() => setShowCaptions(value => !value)}><Captions size={15} /></button>
                    {activeClip && <>
                      <button type="button" title="Edit clip in Captioner" aria-label="Edit clip in Captioner"
                        disabled={busyDiscovering || exportQueueRunning || Boolean(handoffClipId)}
                        onClick={() => handleOpenInCaptionerClick(activeClip)}><Pencil size={15} /></button>
                      <button type="button" className="clipper-preview-export" title="Export clip" aria-label="Export clip"
                        disabled={busyDiscovering || exportQueueRunning || Boolean(handoffClipId)}
                        onClick={() => requestExportClips([activeClip.id])}><Download size={15} /></button>
                      {clips.length > 1 && (
                        <button type="button" aria-label="Delete selected clip" title="Delete selected clip"
                          disabled={Boolean(handoffClipId) || exportQueueRunning || busyDiscovering}
                          onClick={deleteActiveClip}><Trash2 size={14} /></button>
                      )}
                    </>}
                  </div>
                  <div className="clipper-preview-picture">
                    <div ref={playerFrameRef} className="clipper-player-frame" style={crop ? {
                      aspectRatio: ratio, width: `min(100%, calc(var(--clipper-preview-height) * ${ratio}))`, marginInline: 'auto',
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
                          event.currentTarget.playbackRate = playbackRate;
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
                      {activeMedia.length>0 && <>
                        <ClipperTrackLayers items={activeMedia} urls={mediaLibrary.urls} time={activeClipRelativeTime}
                          playing={playing} rate={playbackRate} volume={0} kind="visual"/>
                        <ClipperTrackLayers items={activeMedia} urls={mediaLibrary.urls} time={activeClipRelativeTime}
                          playing={playing} rate={playbackRate} volume={muted?0:volume/100} kind="audio"/>
                      </>}
                      {showCaptions && activeClip?.editor && activeOverlayCaption && (
                        <div className="clipper-caption-overlay" aria-hidden="true">
                          <CaptionOverlay
                            caption={activeOverlayCaption}
                            style={activeClip.editor.style}
                            timecode={overlayTime}
                            width={playerBox.width}
                            height={playerBox.height}
                            paused={!playing}
                          />
                        </div>
                      )}
                      {safeVisible && <SafeViewGuide profile={safeProfile} opacity={guideOpacity} />}
                      {grid !== 'off' && <div className="clipper-preview-grid" data-grid={grid} aria-hidden="true" />}
                    </div>
                  </div>
                  {activeClip && (
                    <div className="clipper-preview-playback" role="group" aria-label="Clip playback">
                      <input className="clipper-preview-seek" type="range" aria-label="Preview playhead"
                        style={{
                          '--preview-progress': `${100 * activeClipRelativeTime / (activeClip.end - activeClip.start)}%`,
                          '--clipper-picture-width': playerBox.width ? `${playerBox.width}px` : undefined,
                        } as CSSProperties}
                        min={0} max={activeClip.end - activeClip.start} step="any" value={activeClipRelativeTime}
                        disabled={Boolean(handoffClipId) || busyDiscovering}
                        onChange={event => seekClip(activeClip.start + event.currentTarget.valueAsNumber)} />
                      <div className="clipper-preview-transport">
                        <button type="button" aria-label={playing ? 'Pause' : 'Play clip'}
                          title={playing ? 'Pause' : 'Play clip'} onClick={togglePlay}
                          disabled={Boolean(handoffClipId) || busyDiscovering}>
                          {playing ? <Pause size={15} /> : <Play size={15} />}
                        </button>
                        <button type="button" title="Repeat playback" aria-label="Repeat playback" aria-pressed={repeatPlayback}
                          onClick={() => setRepeatPlayback(value => !value)}><Repeat2 size={15} /></button>
                        <PreviewVolume volume={volume} muted={muted} disabled={false} onToggleMute={() => setMuted(value => !value)}
                          onVolume={value => {
                            setVolume(value);
                            setMuted(false);
                            if (videoRef.current) videoRef.current.volume = value / 100;
                          }} />
                        <span className="clipper-preview-clock">
                          {formatPreciseClock(activeClipRelativeTime)} / {formatPreciseClock(activeClip.end - activeClip.start)}
                        </span>
                        <label className="clipper-preview-icon-select clipper-preview-speed" title="Playback speed">
                          <Gauge size={15} aria-hidden="true" />
                          <select aria-label="Playback speed" value={playbackRate} onChange={event => {
                            const rate = Number(event.currentTarget.value);
                            setPlaybackRate(rate);
                            if (videoRef.current) videoRef.current.playbackRate = rate;
                          }}>
                            {[.5, .75, 1, 1.25, 1.5, 2].map(rate => <option key={rate} value={rate}>{rate}×</option>)}
                          </select>
                        </label>
                        <button type="button" aria-label="Toggle fullscreen preview" title="Fullscreen preview" onClick={() => {
                          const panel = previewPanelRef.current;
                          if (document.fullscreenElement === panel) void document.exitFullscreen().catch(() => {});
                          else void panel?.requestFullscreen?.().catch(() => {});
                        }}><Maximize size={15} /></button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Shared Trim Timeline */}
                {activeClip && (
                  <div className="clipper-card clipper-timeline-card" aria-label="Clip trim timeline">
                    <ClipperTrimTimeline key={activeClip.id} file={source?.file} range={activeClip}
                      duration={totalDuration} time={currentTime} minimum={MIN_CLIP_SECONDS}
                      disabled={Boolean(handoffClipId) || exportQueueRunning || busyDiscovering}
                      faceFollow={source ? { active: Boolean(framingEnabled), tracking, onToggle: () => void toggleFaceFollow() } : undefined}
                      onTrim={updateActiveClip} onSeek={seekClip} />

                    <div className="clipper-inputs-row">
                      <input
                        type="text"
                        className="clipper-title-input"
                        value={activeClip.title}
                        aria-label="Clip title"
                        onChange={e => updateActiveClip({ title: e.target.value })}
                        disabled={Boolean(handoffClipId) || exportQueueRunning || busyDiscovering}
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
                          disabled={Boolean(handoffClipId) || exportQueueRunning || busyDiscovering}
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
                          disabled={Boolean(handoffClipId) || exportQueueRunning || busyDiscovering}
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
                    disabled={busyDiscovering || exportQueueRunning || Boolean(handoffClipId)}
                    onClick={addManualClip}
                  >
                    <Plus size={14} />
                    <span>Add clip</span>
                  </button>
                </div>

                <div className="clipper-list">
                  {visibleClips.length === 0 && <p className="clipper-empty-list">No matching clips.</p>}
                  {clips.map((clip, idx) => {
                    if (!visibleClips.includes(clip)) return null;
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
                                  Range changed — review in editor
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
                            disabled={!source || Boolean(handoffClipId) || exportQueueRunning || busyDiscovering}
                            onClick={() => handleOpenInCaptionerClick(clip)}
                          >
                            <ArrowUpRight size={13} />
                            <span>Open in Captioner</span>
                          </button>

                          <button
                            type="button"
                            className="clipper-btn clipper-btn-mint clipper-btn-sm"
                            disabled={!source || Boolean(handoffClipId) || exportQueueRunning || busyDiscovering}
                            onClick={() => requestExportClips([clip.id])}
                          >
                            <Download size={13} />
                            <span>Download MP4</span>
                          </button>

                          {job?.status === 'error' && (
                            <>
                              <button
                                type="button"
                                className="clipper-btn clipper-btn-sm"
                                disabled={exportQueueRunning}
                                onClick={() => requestExportClips([clip.id])}
                              >
                                Retry MP4
                              </button>
                              {job.errorDetails && (
                                <button
                                  type="button"
                                  className="clipper-btn clipper-btn-sm"
                                  onClick={() => {
                                    void navigator.clipboard?.writeText(job.errorDetails!).then(
                                      () => setNotice('Error details copied.'),
                                      () => setError('Could not copy error details.'),
                                    );
                                  }}
                                >
                                  <Copy size={12} />
                                  <span>Copy error details</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </aside>
              {activeClip && <aside className="clipper-card clipper-review-panel" aria-label="Active clip actions">
                <span className="clipper-review-kicker">Clip {clips.findIndex(clip => clip.id === activeClip.id) + 1} of {clips.length}</span>
                <h2>{activeClip.title}</h2>
                <p>{activeClip.score !== undefined ? 'Score ' + activeClip.score.toFixed(1) + ' · ' : ''}{formatPreciseClock(activeClip.end - activeClip.start)} · From {formatClock(activeClip.start)}</p>
                <div className="clipper-review-actions">
                  <button className="clipper-btn clipper-btn-primary" disabled={busyDiscovering || exportQueueRunning || Boolean(handoffClipId)} onClick={() => requestExportClips([activeClip.id])}><Download size={16}/> Render MP4</button>
                  <button className="clipper-btn" disabled={busyDiscovering || exportQueueRunning || Boolean(handoffClipId)} onClick={() => handleOpenInCaptionerClick(activeClip)}><ArrowUpRight size={16}/>{handoffClipId === activeClip.id ? `Opening (${handoffProgress?.percent ?? 0}%)…` : 'Open in editor'}</button>
                  <button className="clipper-btn" aria-pressed={Boolean(activeClip.favorite)} disabled={busyDiscovering} onClick={() => setClips(items => items.map(clip => clip.id === activeClip.id ? { ...clip, favorite: !clip.favorite } : clip))}><Heart size={16} fill={activeClip.favorite ? 'currentColor' : 'none'}/>{activeClip.favorite ? 'Remove favourite' : 'Add to favourites'}</button>
                </div>
                <p className="clipper-key-hint">↑ ↓ Change clip · Space Play · D Render</p>
                <div className="clipper-post">
                  <h3>Text for your post</h3>
                  <div role="group" aria-label="Post platform" className="clipper-view-switch">
                    {(['YouTube', 'Instagram', 'TikTok'] as const).map(name => <button key={name} className="clipper-btn clipper-btn-sm" aria-pressed={platform === name} onClick={() => setPlatform(name)}>{name}</button>)}
                  </div>
                  <p>{platform === 'YouTube' ? activeClip.title : activeClip.title + (platform === 'Instagram' ? ' #reels' : ' #shortvideo')}</p>
                  <button className="clipper-btn" onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(platform === 'YouTube' ? activeClip.title : activeClip.title + (platform === 'Instagram' ? ' #reels' : ' #shortvideo'));
                      setNotice('Post text copied.');
                    } catch { setError('Could not copy post text.'); }
                  }}><Copy size={14}/> Copy text</button>
                </div>
              </aside>}
            </div>
            <section className="clipper-card clipper-settings-panel" aria-label="Clip settings">
              <div className="clipper-panel-head">
                <h2>Clip settings</h2>
                <span className="clipper-settings-hint">Choose a language and writing system, then regenerate to replace subtitles using Clipper minutes.</span>
              </div>
              <div className="clipper-settings-body">
                <fieldset className="clipper-settings-group" disabled={busyDiscovering || exportQueueRunning || Boolean(handoffClipId)}>
                  <legend>Language &amp; framing</legend>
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

                    <button type="button" className="clipper-btn clipper-btn-ai" disabled={!source || !clips.length} onClick={() => void regenerateSubtitles()}>
                      Regenerate subtitles
                    </button>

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

                  </div>
                </fieldset>
                <fieldset className="clipper-settings-group" disabled={busyDiscovering || exportQueueRunning || Boolean(handoffClipId) || tracking}>
                  <legend>Clip discovery</legend>
                  <div className="clipper-setup-inline">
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
                            aria-pressed={discoveryOptions.clipLength === opt.id}
                            onClick={() => setDiscoveryOptions(prev => ({ ...prev, clipLength: opt.id }))}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="clipper-setup-field">
                      <span>Number of clips</span>
                      <div className="clipper-pill-row" role="group" aria-label="Number of clips">
                        {(['auto', 3, 4, 5, 8] as ClipperCountOption[]).map(opt => (
                          <button
                            key={String(opt)}
                            type="button"
                            className="clipper-pill-btn"
                            aria-pressed={discoveryOptions.clipCount === opt}
                            onClick={() => setDiscoveryOptions(prev => ({ ...prev, clipCount: opt }))}
                          >
                            {opt === 'auto' ? 'Auto' : String(opt)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button type="button" className="clipper-btn clipper-btn-primary clipper-apply-discovery"
                      disabled={discoveryOptions.clipCount === setupConfig.clipCount && discoveryOptions.clipLength === setupConfig.clipLength}
                      onClick={() => source && void runLocalDiscovery(source, cues, { ...setupConfig, ...discoveryOptions }, clips, activeClip)}>
                      <RefreshCw size={13} aria-hidden="true" /> Apply changes
                    </button>
                  </div>
                </fieldset>
              </div>
            </section>


          </>
        )}
      </div>

    </main>
  );
}
