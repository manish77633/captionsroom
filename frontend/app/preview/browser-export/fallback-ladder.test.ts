import { describe, expect, it } from 'vitest';
import {
  BrowserExportError,
  MAX_EXPORT_ATTEMPTS,
  buildExportFallbackLadder,
  formatExportErrorDetails,
  formatQualityLoweredNotice,
  isRetryableExportError,
} from './fallback-ladder.js';

describe('Step 3 export fallback ladder and error classification', () => {
  it('follows prefer-hardware -> no-preference -> prefer-software -> fps 30 -> 1080p -> 720p and skips no-op steps', () => {
    // 4K 60fps: 1=hw 4K60, 2=default 4K60, 3=sw 4K60, 4=sw 4K30 (capped at 4 attempts)
    const uhd60 = buildExportFallbackLadder({
      settings: { resolution: 'original', fps: '60', quality: 'high' },
      sourceWidth: 3840,
      sourceHeight: 2160,
      sourceFps: 60,
      tier: 'web-studio',
    });
    expect(uhd60).toHaveLength(MAX_EXPORT_ATTEMPTS);
    expect(uhd60.map(s => [s.hardwareAcceleration, s.width, s.height, Math.round(s.outputFps), s.qualityLowered])).toEqual([
      ['prefer-hardware', 3840, 2160, 60, false],
      ['no-preference', 3840, 2160, 60, false],
      ['prefer-software', 3840, 2160, 60, false],
      ['prefer-software', 3840, 2160, 30, true],
    ]);
    expect(uhd60[3].loweredLabel).toBe('4K · 30 fps');

    // Verify full uncapped order includes 1080p then 720p after fps 30
    const uhd60All = buildExportFallbackLadder({
      settings: { resolution: 'original', fps: '60', quality: 'high' },
      sourceWidth: 3840,
      sourceHeight: 2160,
      sourceFps: 60,
      tier: 'web-studio',
      maxAttempts: 10,
    });
    expect(uhd60All.map(s => [s.hardwareAcceleration, s.width, s.height, Math.round(s.outputFps)])).toEqual([
      ['prefer-hardware', 3840, 2160, 60],
      ['no-preference', 3840, 2160, 60],
      ['prefer-software', 3840, 2160, 60],
      ['prefer-software', 3840, 2160, 30],
      ['prefer-software', 1920, 1080, 30],
      ['prefer-software', 1280, 720, 30],
    ]);

    // 4K 30fps: skips fps 30 (already 30fps) -> attempt 4 goes directly to 1080p30
    const uhd30 = buildExportFallbackLadder({
      settings: { resolution: 'original', fps: 'source', quality: 'high' },
      sourceWidth: 3840,
      sourceHeight: 2160,
      sourceFps: 30,
      tier: 'web-studio',
    });
    expect(uhd30.map(s => [s.hardwareAcceleration, s.width, s.height, Math.round(s.outputFps), s.qualityLowered])).toEqual([
      ['prefer-hardware', 3840, 2160, 30, false],
      ['no-preference', 3840, 2160, 30, false],
      ['prefer-software', 3840, 2160, 30, false],
      ['prefer-software', 1920, 1080, 30, true],
    ]);
    expect(uhd30[3].loweredLabel).toBe('1080p · 30 fps');

    // 1080p 30fps: skips fps 30 AND 1080p -> attempt 4 drops directly to 720p30
    const fhd30 = buildExportFallbackLadder({
      settings: { resolution: '1080', fps: '30', quality: 'high' },
      sourceWidth: 1920,
      sourceHeight: 1080,
      sourceFps: 30,
      tier: 'web-studio',
    });
    expect(fhd30.map(s => [s.hardwareAcceleration, s.width, s.height, Math.round(s.outputFps), s.qualityLowered])).toEqual([
      ['prefer-hardware', 1920, 1080, 30, false],
      ['no-preference', 1920, 1080, 30, false],
      ['prefer-software', 1920, 1080, 30, false],
      ['prefer-software', 1280, 720, 30, true],
    ]);

    // 720p 30fps: skips fps 30, 1080p (never upscale!), and 720p -> only 3 unique attempts
    const hd720 = buildExportFallbackLadder({
      settings: { resolution: '720', fps: '30', quality: 'standard' },
      sourceWidth: 1280,
      sourceHeight: 720,
      sourceFps: 30,
      tier: 'web-studio',
    });
    expect(hd720).toHaveLength(3);
    expect(hd720.every(s => !s.qualityLowered && s.width === 1280 && s.height === 720)).toBe(true);

    // 480p 24fps: never upscales to 1080p or 720p and never upsamples to 30fps
    const sd480 = buildExportFallbackLadder({
      settings: { resolution: 'original', fps: 'source', quality: 'high' },
      sourceWidth: 854,
      sourceHeight: 480,
      sourceFps: 24,
      tier: 'web-creator',
    });
    expect(sd480).toHaveLength(3);
    expect(sd480.every(s => s.width === 854 && s.height === 480 && Math.round(s.outputFps) === 24)).toBe(true);
  });

  it('retries only codec/GPU/worker errors and never retries cancel, low storage, or unreadable sources', () => {
    // Retryable
    expect(isRetryableExportError({ code: 'codec-error', name: 'EncodingError', message: 'Encoder failed' })).toBe(true);
    expect(isRetryableExportError({ code: 'worker-crashed', name: 'WorkerError', message: 'Worker stopped' })).toBe(true);
    expect(isRetryableExportError({ name: 'OperationError', message: 'GPU encode reset' })).toBe(true);
    expect(isRetryableExportError({ name: 'InvalidStateError', message: 'Codec closed unexpectedly' })).toBe(true);
    expect(isRetryableExportError({ name: 'NotSupportedError', message: 'Unsupported hardware config' })).toBe(true);

    // Non-retryable
    expect(isRetryableExportError({ aborted: true, code: 'codec-error', name: 'EncodingError' })).toBe(false);
    expect(isRetryableExportError({ code: 'cancelled', name: 'AbortError', message: 'Aborted' })).toBe(false);
    expect(isRetryableExportError({ code: 'low-storage', name: 'QuotaExceededError', message: 'Disk full' })).toBe(false);
    expect(isRetryableExportError({ code: 'codec-error', name: 'QuotaExceededError', message: 'Quota exceeded' })).toBe(false);
    expect(isRetryableExportError({ code: 'unreadable-source', message: 'Could not read the selected media duration.' })).toBe(false);
    expect(isRetryableExportError({ name: 'NotReadableError', message: 'File could not be read' })).toBe(false);
    expect(isRetryableExportError({ code: 'missing-features', message: 'Missing WebCodecs' })).toBe(false);
    expect(isRetryableExportError({ code: 'opfs-unavailable', message: 'OPFS blocked' })).toBe(false);
    expect(isRetryableExportError({ code: 'audio-unsupported', message: 'AAC unavailable' })).toBe(false);
    expect(isRetryableExportError({ code: 'plan-limit', message: 'Exceeds clip limit' })).toBe(false);
  });

  it('formats clear lowered-quality notices and safe copyable error details', () => {
    const notice = formatQualityLoweredNotice({
      width: 1920,
      height: 1080,
      outputFps: 30,
      loweredLabel: '1080p · 30 fps',
    });
    expect(notice).toContain('1080p · 30 fps');
    expect(notice).toContain('captions and edits were kept intact');

    const details = formatExportErrorDetails({
      code: 'codec-error',
      stage: 'flush',
      errorName: 'EncodingError',
      codec: 'avc1.4d0033',
      message: 'GPU encoder flush failed.',
      browserVersion: 'Chrome/135',
      attempts: [
        {
          attempt: 1,
          hardwareAcceleration: 'prefer-hardware',
          resolution: 'original',
          fps: 'source',
          quality: 'high',
          width: 3840,
          height: 2160,
          outputFps: 30,
          stage: 'flush',
          errorCode: 'codec-error',
          errorName: 'EncodingError',
          codec: 'avc1.4d0033',
          message: 'GPU encoder flush failed.',
        },
      ],
    });
    expect(details).toContain('Browser: Chrome/135');
    expect(details).toContain('Stage: flush');
    expect(details).toContain('Error: EncodingError (codec-error)');
    expect(details).toContain('Codec: avc1.4d0033');
    expect(details).toContain('#1 prefer-hardware 3840x2160@30fps high stage=flush [EncodingError]');

    const err = new BrowserExportError({
      message: 'Export failed after 4 attempts.',
      code: 'codec-error',
      stage: 'finalize',
      errorName: 'OperationError',
      codec: 'avc1.640028',
    });
    expect(err.details).toContain('Stage: finalize');
    expect(err.details).toContain('Codec: avc1.640028');
  });
});
