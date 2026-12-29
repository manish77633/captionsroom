import { exportPolicies, renderFrameRate, type ExportOptions, type ExportTier } from '../../../../shared/export-policy';
import { outputDimensions } from '../../../../shared/subtitles';

export type AutoQualityPreset = 'fast' | 'balanced' | 'high';

export const AUTO_QUALITY_PRESETS: readonly AutoQualityPreset[] = ['fast', 'balanced', 'high'] as const;

export const BENCHMARK_TIMEOUT_MS = 10_000;
export const PERF_CACHE_STORAGE_KEY = 'captionroom-export-perf-v1';
const PERF_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const PERF_CACHE_MAX_ENTRIES = 48;
/** Refresh cached FPS if a real export runs slower than 65% of predicted FPS. */
export const PERF_DRIFT_SLOWDOWN_RATIO = 0.65;

export type PerfCacheEntry = {
  fps: number;
  updatedAt: number;
  sourceCodec: string;
  sourceWidth: number;
  sourceHeight: number;
  preset: AutoQualityPreset;
  browserVersion: string;
};

export type BrowserBenchmarkPresetResult = {
  preset: AutoQualityPreset;
  fps: number;
  width: number;
  height: number;
  outputFps: number;
  frames: number;
  elapsedMs: number;
};

export type BrowserBenchmarkResult = {
  sourceCodec: string;
  sourceWidth: number;
  sourceHeight: number;
  sourceFps: number;
  browserVersion: string;
  presets: Partial<Record<AutoQualityPreset, BrowserBenchmarkPresetResult>>;
  totalMs: number;
};

export type ExportRenderStats = {
  sourceCodec: string;
  sourceWidth: number;
  sourceHeight: number;
  encodedFrames: number;
  elapsedMs: number;
  isPassthrough: boolean;
};

export function detectBrowserVersion(userAgent?: string): string {
  const ua = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (!ua) return 'unknown';
  // Order matters: Edge includes Chrome, Chrome includes Safari.
  const edg = ua.match(/\bEdg\/(\d+)/);
  if (edg) return `Edg/${edg[1]}`;
  const opr = ua.match(/\bOPR\/(\d+)/);
  if (opr) return `OPR/${opr[1]}`;
  const chrome = ua.match(/\b(?:Headless)?Chrome\/(\d+)/);
  if (chrome) return `Chrome/${chrome[1]}`;
  const firefox = ua.match(/\bFirefox\/(\d+)/);
  if (firefox) return `Firefox/${firefox[1]}`;
  const safari = ua.match(/\bVersion\/(\d+)(?:\.\d+)?\s+Safari\//);
  if (safari) return `Safari/${safari[1]}`;
  return 'other';
}

export function perfCacheKey(params: {
  browserVersion: string;
  sourceCodec: string;
  sourceWidth: number;
  sourceHeight: number;
  preset: AutoQualityPreset;
}): string {
  return `${params.browserVersion}|${params.sourceCodec.toLowerCase()}|${params.sourceWidth}x${params.sourceHeight}|${params.preset}`;
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function getStorage(storage?: StorageLike | null): StorageLike | undefined {
  if (storage !== undefined) return storage ?? undefined;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    return undefined;
  }
}

function readPerfStore(storage?: StorageLike | null, now = Date.now()): Record<string, PerfCacheEntry> {
  const target = getStorage(storage);
  if (!target) return {};
  try {
    const raw = target.getItem(PERF_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const valid: Record<string, PerfCacheEntry> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const entry = value as Partial<PerfCacheEntry>;
      if (
        typeof entry.fps === 'number' &&
        Number.isFinite(entry.fps) &&
        entry.fps > 0.1 &&
        typeof entry.updatedAt === 'number' &&
        now - entry.updatedAt <= PERF_CACHE_TTL_MS &&
        typeof entry.sourceCodec === 'string' &&
        typeof entry.sourceWidth === 'number' &&
        typeof entry.sourceHeight === 'number' &&
        typeof entry.browserVersion === 'string' &&
        (entry.preset === 'fast' || entry.preset === 'balanced' || entry.preset === 'high')
      ) {
        valid[key] = entry as PerfCacheEntry;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

function writePerfStore(entries: Record<string, PerfCacheEntry>, storage?: StorageLike | null) {
  const target = getStorage(storage);
  if (!target) return;
  try {
    const sorted = Object.entries(entries)
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      .slice(0, PERF_CACHE_MAX_ENTRIES);
    target.setItem(PERF_CACHE_STORAGE_KEY, JSON.stringify(Object.fromEntries(sorted)));
  } catch {
    // Ignore storage quota or private-mode localStorage errors.
  }
}

/**
 * Looks up cached FPS per preset for the current browser version + source resolution
 * (and exact source codec when known; if codec is not yet known before probing the file,
 * matches the most recent entry for the same browser version + source dimensions).
 */
export function readCachedPresetFps(
  params: {
    sourceWidth: number;
    sourceHeight: number;
    sourceCodec?: string;
    browserVersion?: string;
  },
  storage?: StorageLike | null,
  now = Date.now(),
): Partial<Record<AutoQualityPreset, number>> {
  if (!params.sourceWidth || !params.sourceHeight) return {};
  const browserVersion = params.browserVersion ?? detectBrowserVersion();
  const store = readPerfStore(storage, now);
  const result: Partial<Record<AutoQualityPreset, number>> = {};

  if (params.sourceCodec) {
    for (const preset of AUTO_QUALITY_PRESETS) {
      const key = perfCacheKey({
        browserVersion,
        sourceCodec: params.sourceCodec,
        sourceWidth: params.sourceWidth,
        sourceHeight: params.sourceHeight,
        preset,
      });
      if (store[key]) result[preset] = store[key].fps;
    }
    return result;
  }

  // Before the file's codec is parsed in the worker, fall back to the newest matching
  // (browserVersion, sourceWidth, sourceHeight) entry per preset (typically AVC/H.264).
  const newestByPreset: Partial<Record<AutoQualityPreset, PerfCacheEntry>> = {};
  for (const entry of Object.values(store)) {
    if (
      entry.browserVersion !== browserVersion ||
      entry.sourceWidth !== params.sourceWidth ||
      entry.sourceHeight !== params.sourceHeight
    ) {
      continue;
    }
    const prev = newestByPreset[entry.preset];
    if (!prev || entry.updatedAt > prev.updatedAt) {
      newestByPreset[entry.preset] = entry;
    }
  }
  for (const preset of AUTO_QUALITY_PRESETS) {
    if (newestByPreset[preset]) result[preset] = newestByPreset[preset]!.fps;
  }
  return result;
}

export function writeCachedBenchmark(
  benchmark: BrowserBenchmarkResult,
  storage?: StorageLike | null,
  now = Date.now(),
) {
  const store = readPerfStore(storage, now);
  for (const preset of AUTO_QUALITY_PRESETS) {
    const item = benchmark.presets[preset];
    if (!item || !Number.isFinite(item.fps) || item.fps <= 0.1) continue;
    const key = perfCacheKey({
      browserVersion: benchmark.browserVersion,
      sourceCodec: benchmark.sourceCodec,
      sourceWidth: benchmark.sourceWidth,
      sourceHeight: benchmark.sourceHeight,
      preset,
    });
    store[key] = {
      fps: Number(item.fps.toFixed(2)),
      updatedAt: now,
      sourceCodec: benchmark.sourceCodec.toLowerCase(),
      sourceWidth: benchmark.sourceWidth,
      sourceHeight: benchmark.sourceHeight,
      preset,
      browserVersion: benchmark.browserVersion,
    };
  }
  writePerfStore(store, storage);
}

/**
 * Compares real export speed against cached FPS; refreshes the cache whenever
 * the entry is missing OR the real export ran noticeably slower than predicted.
 */
export function recordActualExportPerformance(
  params: {
    preset: AutoQualityPreset;
    stats: ExportRenderStats;
    browserVersion?: string;
  },
  storage?: StorageLike | null,
  now = Date.now(),
): { updated: boolean; drifted: boolean; actualFps?: number; previousFps?: number } {
  const { preset, stats } = params;
  if (stats.isPassthrough || stats.encodedFrames < 15 || stats.elapsedMs < 300) {
    return { updated: false, drifted: false };
  }
  const actualFps = stats.encodedFrames / (stats.elapsedMs / 1000);
  if (!Number.isFinite(actualFps) || actualFps <= 0.1) {
    return { updated: false, drifted: false };
  }
  const browserVersion = params.browserVersion ?? detectBrowserVersion();
  const store = readPerfStore(storage, now);
  const key = perfCacheKey({
    browserVersion,
    sourceCodec: stats.sourceCodec,
    sourceWidth: stats.sourceWidth,
    sourceHeight: stats.sourceHeight,
    preset,
  });
  const previous = store[key];
  const drifted = Boolean(previous && actualFps < previous.fps * PERF_DRIFT_SLOWDOWN_RATIO);
  if (!previous || drifted) {
    store[key] = {
      fps: Number(actualFps.toFixed(2)),
      updatedAt: now,
      sourceCodec: stats.sourceCodec.toLowerCase(),
      sourceWidth: stats.sourceWidth,
      sourceHeight: stats.sourceHeight,
      preset,
      browserVersion,
    };
    writePerfStore(store, storage);
    return { updated: true, drifted, actualFps, previousFps: previous?.fps };
  }
  return { updated: false, drifted: false, actualFps, previousFps: previous.fps };
}

export type ResolvedPreset = {
  preset: AutoQualityPreset;
  options: ExportOptions;
  width: number;
  height: number;
  outputFps: number;
  shortLabel: string;
};

/**
 * Resolves Fast (720p30), Balanced (1080p30), or High (source) into ExportOptions.
 * Never upscales resolution above source dimensions and never exceeds plan limits.
 */
export function resolveAutoQualityPreset(
  preset: AutoQualityPreset,
  params: {
    sourceWidth: number;
    sourceHeight: number;
    sourceFps?: number;
    tier: ExportTier;
  },
): ResolvedPreset {
  const { sourceWidth, sourceHeight, sourceFps = 30, tier } = params;
  const policy = exportPolicies[tier];
  const safeW = Math.max(2, sourceWidth || 1920);
  const safeH = Math.max(2, sourceHeight || 1080);
  const shortEdge = Math.min(safeW, safeH);
  const safeSrcFps = sourceFps > 1 ? sourceFps : 30;

  let resolution: ExportOptions['resolution'];
  let fps: ExportOptions['fps'];
  let quality: ExportOptions['quality'];

  if (preset === 'fast') {
    // Target 720p30, never upscaling sources <= 720p and never upsampling <= 30fps sources.
    resolution = shortEdge > 720 && policy.resolutions.includes('720') ? '720' : 'original';
    fps = safeSrcFps > 30.5 && policy.frameRates.includes('30') ? '30' : (policy.frameRates.includes('30') && safeSrcFps >= 29 ? '30' : 'source');
    quality = 'standard';
  } else if (preset === 'balanced') {
    // Target 1080p30, never upscaling sources <= 1080p.
    if (shortEdge > 1080 && policy.resolutions.includes('1080')) {
      resolution = '1080';
    } else if (shortEdge > policy.maxShortEdge && policy.resolutions.includes('720') && policy.maxShortEdge <= 720) {
      resolution = '720';
    } else {
      resolution = 'original';
    }
    fps = safeSrcFps > 30.5 && policy.frameRates.includes('30') ? '30' : (policy.frameRates.includes('30') && safeSrcFps >= 29 ? '30' : 'source');
    quality = policy.qualities.includes('high') ? 'high' : policy.qualities[policy.qualities.length - 1];
  } else {
    // High: keep source resolution & fps (capped by plan policy, never upscaling).
    resolution = 'original';
    fps = 'source';
    quality = policy.qualities.includes('high') ? 'high' : policy.qualities[policy.qualities.length - 1];
  }

  const [width, height] = outputDimensions(safeW, safeH, resolution, Math.min(policy.maxShortEdge, shortEdge));
  const targetFps = renderFrameRate(fps, safeSrcFps, policy.maxFps, 1) ?? Math.min(safeSrcFps, policy.maxFps);
  const outShort = Math.min(width, height);
  const resTag = outShort >= 2100 ? '4K' : `${outShort}p`;
  const fpsTag = `${Math.round(targetFps)} fps`;

  return {
    preset,
    options: { resolution, fps, quality },
    width,
    height,
    outputFps: targetFps,
    shortLabel: `${resTag} · ${fpsTag}`,
  };
}

export function matchSettingsToPreset(
  settings: ExportOptions,
  params: { sourceWidth: number; sourceHeight: number; sourceFps?: number; tier: ExportTier },
): AutoQualityPreset | undefined {
  for (const preset of AUTO_QUALITY_PRESETS) {
    const resolved = resolveAutoQualityPreset(preset, params);
    if (
      resolved.options.resolution === settings.resolution &&
      resolved.options.fps === settings.fps &&
      resolved.options.quality === settings.quality
    ) {
      return preset;
    }
  }
  return undefined;
}

export function estimatePresetSeconds(
  preset: AutoQualityPreset,
  measuredFps: number | undefined,
  params: {
    duration: number;
    speed?: number;
    sourceWidth: number;
    sourceHeight: number;
    sourceFps?: number;
    tier: ExportTier;
  },
): number | undefined {
  if (!measuredFps || !Number.isFinite(measuredFps) || measuredFps <= 0.1 || !params.duration || params.duration <= 0) {
    return undefined;
  }
  const resolved = resolveAutoQualityPreset(preset, params);
  const outDuration = params.duration / Math.max(0.5, Math.min(2, params.speed ?? 1));
  const totalFrames = Math.max(1, outDuration * resolved.outputFps);
  return totalFrames / measuredFps;
}

export function formatApproxEta(seconds: number | undefined): string | undefined {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return undefined;
  const rounded = Math.max(1, Math.round(seconds));
  if (rounded < 60) return `~${rounded}s`;
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  if (mins >= 10 || secs < 5) return `~${mins}m`;
  const snappedSecs = Math.round(secs / 5) * 5;
  if (snappedSecs >= 60) return `~${mins + 1}m`;
  return `~${mins}m ${snappedSecs}s`;
}

/** Minimum FPS advantage required for Fast (720p30) to be auto-selected or labelled "Fast" over Balanced (1080p30). */
export const FAST_PRESET_MIN_SPEEDUP = 1.15;

/**
 * Returns true only when Fast (720p30) is genuinely at least 15% faster than Balanced (1080p30),
 * or when Balanced FPS hasn't been measured yet.
 */
export function isFastPresetClearlyFaster(
  fpsByPreset: Partial<Record<AutoQualityPreset, number>>,
): boolean {
  const fast = fpsByPreset.fast;
  const balanced = fpsByPreset.balanced;
  if (fast === undefined || balanced === undefined) return true;
  return fast >= balanced * FAST_PRESET_MIN_SPEEDUP;
}

/**
 * Recommends Fast, Balanced, or High based strictly on measured FPS — never assumes a GPU.
 * Auto-selects Fast only when its measured FPS is at least 15% higher than Balanced.
 * Falls back to Balanced whenever benchmark data is missing, failed, or timed out.
 */
export function recommendAutoQualityPreset(params: {
  fpsByPreset: Partial<Record<AutoQualityPreset, number>>;
  duration: number;
  speed?: number;
  sourceWidth: number;
  sourceHeight: number;
  sourceFps?: number;
  tier: ExportTier;
}): AutoQualityPreset {
  const { fpsByPreset } = params;
  const highFps = fpsByPreset.high;
  const balancedFps = fpsByPreset.balanced;
  const fastFps = fpsByPreset.fast;

  if (!highFps && !balancedFps && !fastFps) return 'balanced';

  const highSec = estimatePresetSeconds('high', highFps, params);
  const balancedSec = estimatePresetSeconds('balanced', balancedFps, params);

  // Pick High only when measured throughput is comfortably fast (or total export is quick).
  if (highFps !== undefined && highSec !== undefined) {
    if ((highFps >= 35 && highSec <= 180) || highSec <= 45) {
      return 'high';
    }
  }
  // Pick Balanced when it sustains smooth throughput without excessive wait.
  if (balancedFps !== undefined && balancedSec !== undefined) {
    if ((balancedFps >= 20 && balancedSec <= 240) || balancedSec <= 60) {
      return 'balanced';
    }
  }
  // Slow/iGPU/CPU-only laptop: auto-select Fast only if it is at least 15% faster than Balanced.
  if (fastFps !== undefined && isFastPresetClearlyFaster(fpsByPreset)) {
    return 'fast';
  }
  return 'balanced';
}
