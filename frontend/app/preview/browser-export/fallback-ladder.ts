import {
  exportPolicies,
  renderFrameRate,
  type ExportOptions,
  type ExportTier,
} from '../../../../shared/export-policy';
import { outputDimensions } from '../../../../shared/subtitles';
import { detectBrowserVersion } from './auto-quality';

export const MAX_EXPORT_ATTEMPTS = 4;

export type ExportErrorCode =
  | 'cancelled'
  | 'missing-features'
  | 'opfs-unavailable'
  | 'low-storage'
  | 'unreadable-source'
  | 'audio-unsupported'
  | 'plan-limit'
  | 'codec-error'
  | 'worker-crashed'
  | 'unknown';

export type ExportFailureStage =
  | 'preflight'
  | 'open'
  | 'configure'
  | 'rendering'
  | 'flush'
  | 'finalize'
  | 'worker';

export type ExportAttemptLog = {
  attempt: number;
  hardwareAcceleration: HardwareAcceleration;
  resolution: ExportOptions['resolution'];
  fps: ExportOptions['fps'];
  quality: ExportOptions['quality'];
  width: number;
  height: number;
  outputFps: number;
  stage?: ExportFailureStage;
  errorCode?: ExportErrorCode;
  errorName?: string;
  codec?: string;
  message?: string;
};

export type ExportLadderSettings = ExportOptions & {
  omitAudio?: boolean;
  cleanAudio?: boolean;
  speed?: number;
  simpleCaptions?: boolean;
};

export type ExportLadderStep<T extends ExportLadderSettings = ExportLadderSettings> = {
  hardwareAcceleration: HardwareAcceleration;
  settings: T;
  width: number;
  height: number;
  outputFps: number;
  qualityLowered: boolean;
  loweredLabel?: string;
  stepKey: string;
};

const NON_RETRYABLE_CODES = new Set<ExportErrorCode>([
  'cancelled',
  'missing-features',
  'opfs-unavailable',
  'low-storage',
  'unreadable-source',
  'audio-unsupported',
  'plan-limit',
]);

const RETRYABLE_ERROR_NAMES = new Set([
  'EncodingError',
  'OperationError',
  'InvalidStateError',
  'NotSupportedError',
  'DataError',
  'WorkerError',
]);

export function formatResolutionAndFps(width: number, height: number, outputFps: number): string {
  const shortEdge = Math.min(width, height);
  const resTag = shortEdge >= 2100 ? '4K' : `${shortEdge}p`;
  const fpsTag = `${Math.round(outputFps)} fps`;
  return `${resTag} · ${fpsTag}`;
}

export function stepSignature(params: {
  hardwareAcceleration: HardwareAcceleration;
  width: number;
  height: number;
  outputFps: number;
  quality: ExportOptions['quality'];
}): string {
  return `${params.hardwareAcceleration}|${params.width}x${params.height}|${Math.round(params.outputFps * 10)}|${params.quality}`;
}

/**
 * Builds the ordered fallback ladder:
 *   prefer-hardware -> no-preference -> prefer-software -> fps 30 -> 1080p -> 720p
 * Skips any step that does not change effective acceleration, dimensions, or frame rate.
 * Never upscales resolution or upsamples frame rate, and caps total attempts at maxAttempts (default 4).
 */
export function buildExportFallbackLadder<T extends ExportLadderSettings>(params: {
  settings: T;
  sourceWidth?: number;
  sourceHeight?: number;
  sourceFps?: number;
  tier: ExportTier;
  maxAttempts?: number;
}): ExportLadderStep<T>[] {
  const { settings, tier, maxAttempts = MAX_EXPORT_ATTEMPTS } = params;
  const policy = exportPolicies[tier];
  const speed = Math.max(0.5, Math.min(2, settings.speed ?? 1));
  const safeW = Math.max(2, params.sourceWidth || 1920);
  const safeH = Math.max(2, params.sourceHeight || 1080);
  const sourceShortEdge = Math.min(safeW, safeH);
  // Never upscale above source short edge or plan maxShortEdge.
  const effectiveMaxShortEdge = Math.min(policy.maxShortEdge, sourceShortEdge);
  const hasKnownSourceFps = Boolean(params.sourceFps && Number.isFinite(params.sourceFps) && params.sourceFps > 1);
  const safeSrcFps = hasKnownSourceFps ? params.sourceFps! : 30;

  const resolveStep = (
    hardwareAcceleration: HardwareAcceleration,
    resolution: ExportOptions['resolution'],
    fps: ExportOptions['fps'],
  ): {
    hardwareAcceleration: HardwareAcceleration;
    settings: T;
    width: number;
    height: number;
    outputFps: number;
    stepKey: string;
  } => {
    const [width, height] = outputDimensions(safeW, safeH, resolution, effectiveMaxShortEdge);
    const computedFps = renderFrameRate(fps, safeSrcFps, policy.maxFps, speed) ?? Math.min(safeSrcFps, policy.maxFps);
    const outputFps = Math.max(1, computedFps);
    const nextSettings = { ...settings, resolution, fps } as T;
    return {
      hardwareAcceleration,
      settings: nextSettings,
      width,
      height,
      outputFps,
      stepKey: stepSignature({
        hardwareAcceleration,
        width,
        height,
        outputFps,
        quality: settings.quality,
      }),
    };
  };

  const initial = resolveStep('prefer-hardware', settings.resolution, settings.fps);
  const initialPixels = initial.width * initial.height;
  const initialFps = initial.outputFps;

  const seen = new Set<string>();
  const steps: ExportLadderStep<T>[] = [];
  const pushIfNew = (
    hardwareAcceleration: HardwareAcceleration,
    resolution: ExportOptions['resolution'],
    fps: ExportOptions['fps'],
  ) => {
    if (steps.length >= maxAttempts) return;
    const candidate = resolveStep(hardwareAcceleration, resolution, fps);
    if (seen.has(candidate.stepKey)) return;
    seen.add(candidate.stepKey);
    const loweredRes = candidate.width * candidate.height < initialPixels;
    const loweredFps = candidate.outputFps < initialFps - 0.5;
    const qualityLowered = loweredRes || loweredFps;
    steps.push({
      ...candidate,
      qualityLowered,
      loweredLabel: qualityLowered
        ? formatResolutionAndFps(candidate.width, candidate.height, candidate.outputFps)
        : undefined,
    });
  };

  // 1-3: Hardware acceleration ladder at requested resolution & fps
  pushIfNew('prefer-hardware', settings.resolution, settings.fps);
  pushIfNew('no-preference', settings.resolution, settings.fps);
  pushIfNew('prefer-software', settings.resolution, settings.fps);

  // Track cumulative lowered settings for steps 4-6 (all run in software after GPU/default failed).
  let currentResolution = settings.resolution;
  let currentFps = settings.fps;

  // 4: Lower fps to 30 if effective fps is above 30 and plan allows '30'.
  if (policy.frameRates.includes('30') && initialFps > 30.5) {
    currentFps = '30';
    pushIfNew('prefer-software', currentResolution, currentFps);
  }

  // 5: Lower resolution to 1080p if current output short edge > 1080 and plan allows '1080'.
  const [curW1080, curH1080] = outputDimensions(safeW, safeH, currentResolution, effectiveMaxShortEdge);
  if (policy.resolutions.includes('1080') && Math.min(curW1080, curH1080) > 1080) {
    currentResolution = '1080';
    pushIfNew('prefer-software', currentResolution, currentFps);
  }

  // 6: Lower resolution to 720p if current output short edge > 720 and plan allows '720'.
  const [curW720, curH720] = outputDimensions(safeW, safeH, currentResolution, effectiveMaxShortEdge);
  if (policy.resolutions.includes('720') && Math.min(curW720, curH720) > 720) {
    currentResolution = '720';
    pushIfNew('prefer-software', currentResolution, currentFps);
  }

  return steps;
}

/**
 * Retry ONLY codec / GPU / worker-crash errors.
 * Never retry user cancel, low storage, unreadable source, missing features, OPFS, audio, or plan errors.
 */
export function isRetryableExportError(info: {
  code?: ExportErrorCode;
  name?: string;
  message?: string;
  aborted?: boolean;
}): boolean {
  if (info.aborted) return false;
  if (info.name === 'AbortError' || info.name === 'QuotaExceededError' || info.name === 'NotReadableError') {
    return false;
  }
  if (info.code && NON_RETRYABLE_CODES.has(info.code)) {
    return false;
  }
  const msg = info.message ?? '';
  if (
    /not enough.*storage|quota.*exceeded|no space left|disk full|aborted|canceled|cancelled/i.test(msg) ||
    /could not read the selected media|does not contain a readable video|exceeds your plan|could not decode b-roll|could not find audio/i.test(msg)
  ) {
    return false;
  }
  if (info.code === 'codec-error' || info.code === 'worker-crashed') {
    return true;
  }
  if (info.name && RETRYABLE_ERROR_NAMES.has(info.name)) {
    return true;
  }
  return false;
}

export function formatQualityLoweredNotice(step: Pick<ExportLadderStep, 'loweredLabel' | 'width' | 'height' | 'outputFps'>): string {
  const label = step.loweredLabel ?? formatResolutionAndFps(step.width, step.height, step.outputFps);
  return `Quality was lowered automatically to ${label} after a graphics/codec error. Your captions and edits were kept intact.`;
}

/**
 * Builds a privacy-safe diagnostic summary for the "Copy error details" button.
 * Includes only technical metadata (browser, stage, error name/code, codec, attempts) — never video content or captions.
 */
export function formatExportErrorDetails(params: {
  code: ExportErrorCode;
  stage: ExportFailureStage;
  errorName?: string;
  codec?: string;
  message: string;
  attempts: ExportAttemptLog[];
  browserVersion?: string;
}): string {
  const browser = params.browserVersion ?? detectBrowserVersion();
  const lines = [
    'Captionroom MP4 Export Error Details',
    `Browser: ${browser}`,
    `Stage: ${params.stage}`,
    `Error: ${params.errorName || 'Error'} (${params.code})`,
    ...(params.codec ? [`Codec: ${params.codec}`] : []),
    `Message: ${params.message}`,
  ];
  if (params.attempts.length) {
    lines.push(`Attempts (${params.attempts.length}/${MAX_EXPORT_ATTEMPTS}):`);
    for (const entry of params.attempts) {
      const parts = [
        `#${entry.attempt}`,
        entry.hardwareAcceleration,
        `${entry.width}x${entry.height}@${Math.round(entry.outputFps)}fps`,
        entry.quality,
        entry.stage ? `stage=${entry.stage}` : '',
        entry.errorName || entry.errorCode ? `[${entry.errorName || entry.errorCode}]` : '',
        entry.codec ? `codec=${entry.codec}` : '',
        entry.message ? `- ${entry.message}` : '',
      ].filter(Boolean);
      lines.push(`  ${parts.join(' ')}`);
    }
  }
  return lines.join('\n');
}

export class BrowserExportError extends Error {
  readonly code: ExportErrorCode;
  readonly stage: ExportFailureStage;
  readonly errorName?: string;
  readonly codec?: string;
  readonly details: string;
  readonly attempts: ExportAttemptLog[];

  constructor(params: {
    message: string;
    code: ExportErrorCode;
    stage: ExportFailureStage;
    errorName?: string;
    codec?: string;
    attempts?: ExportAttemptLog[];
    details?: string;
  }) {
    super(params.message);
    this.name = 'BrowserExportError';
    this.code = params.code;
    this.stage = params.stage;
    this.errorName = params.errorName;
    this.codec = params.codec;
    this.attempts = params.attempts ?? [];
    this.details =
      params.details ??
      formatExportErrorDetails({
        code: params.code,
        stage: params.stage,
        errorName: params.errorName,
        codec: params.codec,
        message: params.message,
        attempts: this.attempts,
      });
  }
}
