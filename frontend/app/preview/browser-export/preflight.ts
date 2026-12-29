import type { ExportOptions, ExportQuality } from '../../../../shared/export-policy';

export const AAC_SUPPORTED_SAMPLE_RATES = [
  96000, 88200, 64000, 48000, 44100, 32000,
  24000, 22050, 16000, 12000, 11025, 8000, 7350,
] as const;

export const AAC_HIGH_BITRATE_MONO = 128_000;
export const AAC_HIGH_BITRATE_STEREO = 192_000;

const QUALITY_NUMERIC: Record<ExportQuality, number> = {
  standard: 0.5,
  high: 0.75,
  maximum: 1,
};

/**
 * Matches Mediabunny's qualitative bitrate curve for H.264/AVC so preflight
 * encoder probes and storage estimates match the actual WebCodecs config 1:1.
 */
export function estimatedExportVideoBitrate(width: number, height: number, quality: ExportQuality): number {
  const pixels = Math.max(2 * 2, width * height);
  const referencePixels = 1920 * 1080;
  const referenceBitrate = 3_000_000;
  const factor = 0.3 * Math.exp(2.5538 * QUALITY_NUMERIC[quality]);
  const baseBitrate = referenceBitrate * Math.pow(pixels / referencePixels, 0.95);
  return Math.ceil((baseBitrate * factor) / 1000) * 1000;
}

export function estimatedExportBytes(params: {
  width: number;
  height: number;
  duration: number;
  speed?: number;
  quality: ExportQuality;
  hasAudio: boolean;
  sourceBytes?: number;
  isPassthrough?: boolean;
}): number {
  const { width, height, duration, speed = 1, quality, hasAudio, sourceBytes = 0, isPassthrough = false } = params;
  if (isPassthrough && sourceBytes > 0) {
    return Math.ceil(sourceBytes * 1.1) + 16 * 1024 * 1024;
  }
  const safeDuration = Math.max(1, duration / Math.max(0.5, Math.min(2, speed)));
  const videoBps = estimatedExportVideoBitrate(width, height, quality);
  const audioBps = hasAudio ? AAC_HIGH_BITRATE_STEREO : 0;
  // 25% VBR spike margin + 32 MiB OPFS / MP4 muxer overhead headroom.
  return Math.ceil(((videoBps + audioBps) * safeDuration) / 8 * 1.25) + 32 * 1024 * 1024;
}

export function formatBytesHuman(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const gb = 1024 ** 3;
  const mb = 1024 ** 2;
  if (bytes >= gb) return `${(bytes / gb).toFixed(2)} GB`;
  return `${Math.max(1, Math.ceil(bytes / mb))} MB`;
}

export type FeatureEnv = {
  VideoDecoder?: typeof VideoDecoder;
  VideoEncoder?: typeof VideoEncoder;
  VideoFrame?: typeof VideoFrame;
  OffscreenCanvas?: typeof OffscreenCanvas;
  Worker?: typeof Worker;
  storage?: Pick<StorageManager, 'getDirectory' | 'estimate'>;
  requireWorker?: boolean;
};

export type PreflightResult =
  | { ok: true; warning?: string; availableBytes?: number; requiredBytes?: number }
  | { ok: false; code: 'missing-features' | 'opfs-unavailable' | 'low-storage' | 'unsupported-decoder' | 'unsupported-encoder' | 'unsupported-audio'; message: string; missing?: string[]; availableBytes?: number; requiredBytes?: number };

export function detectBrowserExportFeatures(env?: FeatureEnv): PreflightResult {
  const g = globalThis as unknown as FeatureEnv & { navigator?: { storage?: StorageManager } };
  const videoDecoder = env && 'VideoDecoder' in env ? env.VideoDecoder : g.VideoDecoder;
  const videoEncoder = env && 'VideoEncoder' in env ? env.VideoEncoder : g.VideoEncoder;
  const videoFrame = env && 'VideoFrame' in env ? env.VideoFrame : g.VideoFrame;
  const offscreenCanvas = env && 'OffscreenCanvas' in env ? env.OffscreenCanvas : g.OffscreenCanvas;
  const workerCtor = env && 'Worker' in env ? env.Worker : g.Worker;
  const storage = env && 'storage' in env ? env.storage : g.navigator?.storage;
  const requireWorker = env?.requireWorker ?? true;

  const missing: string[] = [];
  const hasWebCodecs =
    typeof videoDecoder === 'function' &&
    typeof videoDecoder.isConfigSupported === 'function' &&
    typeof videoEncoder === 'function' &&
    typeof videoEncoder.isConfigSupported === 'function' &&
    typeof videoFrame === 'function';
  if (!hasWebCodecs) missing.push('WebCodecs');

  let hasOffscreen2d = false;
  if (typeof offscreenCanvas === 'function') {
    try {
      const probe = new offscreenCanvas(2, 2);
      hasOffscreen2d = Boolean(probe.getContext('2d'));
    } catch {
      hasOffscreen2d = false;
    }
  }
  if (!hasOffscreen2d) missing.push('OffscreenCanvas');

  if (requireWorker && typeof workerCtor !== 'function') {
    missing.push('Web Workers');
  }

  if (!storage || typeof storage.getDirectory !== 'function') {
    missing.push('OPFS local storage');
  }

  if (missing.length) {
    return {
      ok: false,
      code: 'missing-features',
      missing,
      message: `This browser is missing required local MP4 export features (${missing.join(', ')}). Please use the latest Chrome or Edge.`,
    };
  }
  return { ok: true };
}

let cachedOpfsResult: Promise<PreflightResult> | undefined;

export function resetOpfsProbeCache() {
  cachedOpfsResult = undefined;
}

export async function verifyOpfsWritable(
  storage?: Pick<StorageManager, 'getDirectory'>,
): Promise<PreflightResult> {
  const targetStorage = storage ?? (typeof navigator !== 'undefined' ? navigator.storage : undefined);
  if (!targetStorage || typeof targetStorage.getDirectory !== 'function') {
    return {
      ok: false,
      code: 'opfs-unavailable',
      missing: ['OPFS local storage'],
      message: 'Local browser storage (OPFS) is unavailable. Exit private/incognito mode or use the latest Chrome or Edge.',
    };
  }

  const runProbe = async (): Promise<PreflightResult> => {
    let dir: FileSystemDirectoryHandle;
    try {
      dir = await targetStorage.getDirectory();
    } catch {
      return {
        ok: false,
        code: 'opfs-unavailable',
        missing: ['OPFS local storage'],
        message: 'Local browser storage (OPFS) could not be opened. Exit private/incognito mode or use Chrome or Edge.',
      };
    }
    const probeName = `captionroom-preflight-${crypto.randomUUID()}.tmp`;
    try {
      const handle = await dir.getFileHandle(probeName, { create: true });
      if (typeof handle.createWritable !== 'function') {
        return {
          ok: false,
          code: 'opfs-unavailable',
          missing: ['OPFS writable streams'],
          message: 'This browser does not support writable OPFS files needed for MP4 export. Please use the latest Chrome or Edge.',
        };
      }
      const writable = await handle.createWritable();
      await writable.close();
      return { ok: true };
    } catch {
      return {
        ok: false,
        code: 'opfs-unavailable',
        missing: ['OPFS writable streams'],
        message: 'Browser local storage is read-only or unavailable (common in private windows or unsupported browsers). Try Chrome or Edge in a normal window.',
      };
    } finally {
      await dir.removeEntry(probeName).catch(() => {});
    }
  };

  if (storage) return runProbe();
  if (!cachedOpfsResult) {
    cachedOpfsResult = runProbe().then(res => {
      if (!res.ok) cachedOpfsResult = undefined;
      return res;
    });
  }
  return cachedOpfsResult;
}

export async function checkExportStorageSpace(
  requiredBytes: number,
  storage?: Pick<StorageManager, 'estimate'>,
): Promise<PreflightResult> {
  const targetStorage = storage ?? (typeof navigator !== 'undefined' ? navigator.storage : undefined);
  if (!targetStorage || typeof targetStorage.estimate !== 'function') {
    return { ok: true, requiredBytes };
  }
  try {
    const estimate = await targetStorage.estimate();
    const quota = estimate.quota;
    const usage = estimate.usage ?? 0;
    if (typeof quota === 'number' && Number.isFinite(quota) && quota > 0 && Number.isFinite(usage)) {
      const availableBytes = Math.max(0, quota - usage);
      // requiredBytes already includes a 25% VBR spike margin + 32 MiB OPFS headroom.
      // Block only when free space is clearly below the minimum needed (~55% of requiredBytes, at least 16 MiB);
      // when space is only slightly below the comfortable estimate, warn clearly but allow the export.
      const hardMinimumBytes = Math.max(16 * 1024 * 1024, Math.ceil(requiredBytes * 0.55));
      if (availableBytes < hardMinimumBytes) {
        return {
          ok: false,
          code: 'low-storage',
          requiredBytes,
          availableBytes,
          message: `Not enough free browser storage for this MP4 export (~${formatBytesHuman(requiredBytes)} needed, ~${formatBytesHuman(availableBytes)} available). Free up disk space or choose a lower resolution or Standard quality.`,
        };
      }
      if (availableBytes < requiredBytes) {
        return {
          ok: true,
          requiredBytes,
          availableBytes,
          warning: `Browser storage is tight (~${formatBytesHuman(availableBytes)} available, ~${formatBytesHuman(requiredBytes)} estimated). You can still export, or choose a lower resolution or Standard quality if space runs out.`,
        };
      }
      return { ok: true, requiredBytes, availableBytes };
    }
  } catch {
    // Ignore storage.estimate() errors when the browser restricts quota telemetry.
  }
  return { ok: true, requiredBytes };
}

export async function checkMainThreadExportPreflight(
  params?: {
    width?: number;
    height?: number;
    duration?: number;
    speed?: number;
    quality?: ExportOptions['quality'];
    hasAudio?: boolean;
    sourceBytes?: number;
    isPassthrough?: boolean;
  },
  env?: FeatureEnv,
): Promise<PreflightResult> {
  const features = detectBrowserExportFeatures(env);
  if (!features.ok) return features;

  const opfs = await verifyOpfsWritable(env?.storage);
  if (!opfs.ok) return opfs;

  if (params && params.width && params.height && params.duration && params.quality) {
    const requiredBytes = estimatedExportBytes({
      width: params.width,
      height: params.height,
      duration: params.duration,
      speed: params.speed,
      quality: params.quality,
      hasAudio: params.hasAudio ?? true,
      sourceBytes: params.sourceBytes,
      isPassthrough: params.isPassthrough,
    });
    return checkExportStorageSpace(requiredBytes, env?.storage);
  }
  return { ok: true };
}

export function buildAvcCodecCandidates(width: number, height: number, fps: number): string[] {
  const pixels = width * height;
  const is4k = pixels >= 3840 * 1600;
  const is1440 = pixels >= 2560 * 1200;
  const is1080 = pixels >= 1920 * 900;
  const highFps = fps > 31;
  // Main profile (4d) runs noticeably faster on Windows NVENC at 1080p60 and 4K,
  // while High (64) and Constrained Baseline (42e0) serve as wide-compatibility fallbacks.
  if (is4k) return highFps ? ['avc1.4d0034', 'avc1.640034'] : ['avc1.4d0033', 'avc1.640033'];
  if (is1440) return highFps ? ['avc1.4d0033', 'avc1.640033'] : ['avc1.4d0032', 'avc1.640032'];
  if (is1080) return highFps ? ['avc1.4d002a', 'avc1.64002a'] : ['avc1.640028', 'avc1.4d0028'];
  return highFps
    ? ['avc1.4d0020', 'avc1.640020', 'avc1.42e020']
    : ['avc1.64001f', 'avc1.4d001f', 'avc1.42e01f'];
}

export type VideoEncoderProbeResult =
  | {
      supported: true;
      hardwareAcceleration: HardwareAcceleration;
      fullCodecString?: string;
      omitEncoderFramerate?: boolean;
      bitrate: number;
    }
  | {
      supported: false;
      message: string;
    };

export async function probeVideoEncoderSupport(
  params: {
    width: number;
    height: number;
    fps: number;
    quality: ExportQuality;
    bitrateOverride?: number;
    forcedHardwareAcceleration?: HardwareAcceleration;
  },
  encoderApi?: Pick<typeof VideoEncoder, 'isConfigSupported'>,
): Promise<VideoEncoderProbeResult> {
  const api = encoderApi ?? (typeof VideoEncoder !== 'undefined' ? VideoEncoder : undefined);
  const { width, height, fps, quality, bitrateOverride, forcedHardwareAcceleration } = params;
  if (!api || typeof api.isConfigSupported !== 'function') {
    return {
      supported: false,
      message: 'WebCodecs video encoding is not supported in this browser. Please use the latest Chrome or Edge.',
    };
  }
  const safeFps = Math.max(1, fps);
  const bitrate = bitrateOverride ?? estimatedExportVideoBitrate(width, height, quality);
  const codecs = buildAvcCodecCandidates(width, height, safeFps);
  const highFps = safeFps > 31;

  const probe = async (hardwareAcceleration: HardwareAcceleration, includeFramerate: boolean) => {
    for (const codec of codecs) {
      try {
        const cfg: VideoEncoderConfig = {
          codec,
          width,
          height,
          bitrate,
          bitrateMode: 'variable',
          latencyMode: 'quality',
          hardwareAcceleration,
          avc: { format: 'avc' },
          ...(includeFramerate ? { framerate: safeFps } : {}),
        };
        const res = await api.isConfigSupported(cfg);
        if (res.supported) {
          return {
            supported: true as const,
            hardwareAcceleration,
            fullCodecString: codec,
            omitEncoderFramerate: !includeFramerate,
            bitrate,
          };
        }
      } catch {
        // Probe next candidate.
      }
    }
    return undefined;
  };

  if (forcedHardwareAcceleration) {
    const strict = await probe(forcedHardwareAcceleration, true);
    if (strict) return strict;
    if (highFps) {
      const flexible = await probe(forcedHardwareAcceleration, false);
      if (flexible) return flexible;
    }
    return {
      supported: false,
      message: `This browser cannot encode H.264 MP4 video at ${width}×${height} ${Math.round(safeFps)} fps (${forcedHardwareAcceleration}).`,
    };
  }

  // 1. Hardware with explicit framerate
  const hwStrict = await probe('prefer-hardware', true);
  if (hwStrict) return hwStrict;

  // 2. Windows Media Foundation H.264 HW often rejects framerate > 30 at 4K even though
  //    the GPU encodes 60 fps timestamps cleanly when the framerate hint is omitted.
  if (highFps) {
    const hwFlexible = await probe('prefer-hardware', false);
    if (hwFlexible) return hwFlexible;
  }

  // 3. Browser default, then explicit software fallback
  const def = await probe('no-preference', true);
  if (def) return def;
  const sw = await probe('prefer-software', true);
  if (sw) return sw;

  // 4. Last-resort flexible framerate on browser default / software
  if (highFps) {
    const defFlex = await probe('no-preference', false);
    if (defFlex) return defFlex;
    const swFlex = await probe('prefer-software', false);
    if (swFlex) return swFlex;
  }

  return {
    supported: false,
    message: `This browser cannot encode H.264 MP4 video at ${width}×${height} ${Math.round(safeFps)} fps. Choose a lower resolution or frame rate, or use Chrome or Edge.`,
  };
}

export type VideoDecoderProbeResult =
  | { supported: true; hardwareAcceleration: HardwareAcceleration }
  | { supported: false; message: string };

export async function probeVideoDecoderSupport(
  config: VideoDecoderConfig | null,
  decoderApi?: Pick<typeof VideoDecoder, 'isConfigSupported'>,
  forcedHardwareAcceleration?: HardwareAcceleration,
): Promise<VideoDecoderProbeResult> {
  const api = decoderApi ?? (typeof VideoDecoder !== 'undefined' ? VideoDecoder : undefined);
  if (!api || typeof api.isConfigSupported !== 'function') {
    return {
      supported: false,
      message: 'WebCodecs video decoding is not supported in this browser. Please use the latest Chrome or Edge.',
    };
  }
  if (!config || !config.codec) {
    return {
      supported: false,
      message: 'Could not read this video track codec configuration. Try converting the file to a standard H.264 MP4.',
    };
  }
  const modes: readonly HardwareAcceleration[] = forcedHardwareAcceleration
    ? [forcedHardwareAcceleration]
    : ['prefer-hardware', 'no-preference', 'prefer-software'];
  for (const hardwareAcceleration of modes) {
    try {
      const res = await api.isConfigSupported({ ...config, hardwareAcceleration });
      if (res.supported) return { supported: true, hardwareAcceleration };
    } catch {
      // Probe next acceleration mode.
    }
  }
  return {
    supported: false,
    message: forcedHardwareAcceleration
      ? `This browser cannot decode ${config.codec} (${forcedHardwareAcceleration}).`
      : `This browser cannot decode this video codec (${config.codec}). Convert the clip to standard H.264 MP4 or use the latest Chrome or Edge.`,
  };
}

export function normalizeAacSampleRate(sampleRate: number): number {
  const valid = AAC_SUPPORTED_SAMPLE_RATES;
  if ((valid as readonly number[]).includes(sampleRate)) return sampleRate;
  return 48000;
}

export type AacAudioEncoderSupportResult =
  | { supported: true; mode: 'native' | 'wasm-fallback'; sampleRate: number; numberOfChannels: number; bitrate: number }
  | { supported: false; message: string };

let aacWasmRegistered = false;

export function resetAacFallbackRegistrationForTests() {
  aacWasmRegistered = false;
}

export async function ensureAacAudioEncoderSupport(
  params: { sampleRate: number; numberOfChannels: number; bitrate?: number },
  deps?: {
    audioEncoderApi?: Pick<typeof AudioEncoder, 'isConfigSupported'> | null;
    registerFallback?: () => Promise<void> | void;
  },
): Promise<AacAudioEncoderSupportResult> {
  const numberOfChannels = Math.max(1, Math.min(2, Math.round(params.numberOfChannels || 2)));
  const sampleRate = normalizeAacSampleRate(params.sampleRate || 48000);
  const bitrate = params.bitrate ?? (numberOfChannels === 1 ? AAC_HIGH_BITRATE_MONO : AAC_HIGH_BITRATE_STEREO);
  const api = deps && 'audioEncoderApi' in deps
    ? deps.audioEncoderApi
    : (typeof AudioEncoder !== 'undefined' ? AudioEncoder : null);

  if (api && typeof api.isConfigSupported === 'function') {
    try {
      const res = await api.isConfigSupported({
        codec: 'mp4a.40.2',
        sampleRate,
        numberOfChannels,
        bitrate,
      });
      if (res.supported) {
        return { supported: true, mode: 'native', sampleRate, numberOfChannels, bitrate };
      }
    } catch {
      // Fall through to @mediabunny/aac-encoder WASM fallback.
    }
  }

  try {
    if (!aacWasmRegistered) {
      if (deps?.registerFallback) {
        await deps.registerFallback();
      } else {
        const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
        registerAacEncoder();
      }
      aacWasmRegistered = true;
    }
    return { supported: true, mode: 'wasm-fallback', sampleRate, numberOfChannels, bitrate };
  } catch {
    return {
      supported: false,
      message: 'This browser cannot encode AAC audio for MP4 export, and the built-in AAC fallback could not load. Export with audio muted or use Chrome or Edge.',
    };
  }
}
