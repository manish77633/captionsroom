import { describe, expect, it } from 'vitest';
import {
  detectBrowserVersion,
  estimatePresetSeconds,
  formatApproxEta,
  isFastPresetClearlyFaster,
  matchSettingsToPreset,
  perfCacheKey,
  readCachedPresetFps,
  recommendAutoQualityPreset,
  recordActualExportPerformance,
  resolveAutoQualityPreset,
  writeCachedBenchmark,
  type StorageLike,
} from './auto-quality.js';

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: key => map.get(key) ?? null,
    setItem: (key, val) => { map.set(key, val); },
  };
}

describe('Step 2 auto-quality presets, caching, and drift refresh', () => {
  it('never upscales resolution for Fast, Balanced, or High presets', () => {
    // 4K 30fps source: Fast=720p30, Balanced=1080p30, High=4K30
    const uhd = { sourceWidth: 3840, sourceHeight: 2160, sourceFps: 30, tier: 'web-studio' as const };
    expect(resolveAutoQualityPreset('fast', uhd)).toMatchObject({
      width: 1280, height: 720, options: { resolution: '720', fps: '30', quality: 'standard' },
    });
    expect(resolveAutoQualityPreset('balanced', uhd)).toMatchObject({
      width: 1920, height: 1080, options: { resolution: '1080', fps: '30', quality: 'high' },
    });
    expect(resolveAutoQualityPreset('high', uhd)).toMatchObject({
      width: 3840, height: 2160, options: { resolution: 'original', fps: 'source', quality: 'high' },
    });

    // 720p 30fps source: Balanced and High stay at 720p (never upscale to 1080p!)
    const hd720 = { sourceWidth: 1280, sourceHeight: 720, sourceFps: 30, tier: 'web-studio' as const };
    expect(resolveAutoQualityPreset('fast', hd720)).toMatchObject({
      width: 1280, height: 720, options: { resolution: 'original', fps: '30', quality: 'standard' },
    });
    expect(resolveAutoQualityPreset('balanced', hd720)).toMatchObject({
      width: 1280, height: 720, options: { resolution: 'original', fps: '30', quality: 'high' },
    });

    // 480p 24fps source: none upscale resolution or upsample framerate!
    const sd480 = { sourceWidth: 854, sourceHeight: 480, sourceFps: 24, tier: 'web-creator' as const };
    expect(resolveAutoQualityPreset('fast', sd480)).toMatchObject({
      width: 854, height: 480, options: { resolution: 'original', fps: 'source', quality: 'standard' },
    });
    expect(resolveAutoQualityPreset('balanced', sd480)).toMatchObject({
      width: 854, height: 480, options: { resolution: 'original', fps: 'source', quality: 'high' },
    });
  });

  it('caches FPS keyed by browser version, source codec, source resolution, and preset', () => {
    const store = memoryStorage();
    const browserVersion = detectBrowserVersion('Mozilla/5.0 Chrome/135.0.0.0 Safari/537.36');
    expect(browserVersion).toBe('Chrome/135');
    expect(detectBrowserVersion('Mozilla/5.0 Chrome/135.0.0.0 Safari/537.36 Edg/135.0.0.0')).toBe('Edg/135');
    expect(perfCacheKey({ browserVersion, sourceCodec: 'avc', sourceWidth: 3840, sourceHeight: 2160, preset: 'balanced' }))
      .toBe('Chrome/135|avc|3840x2160|balanced');

    writeCachedBenchmark({
      sourceCodec: 'avc',
      sourceWidth: 3840,
      sourceHeight: 2160,
      sourceFps: 30,
      browserVersion,
      totalMs: 1850,
      presets: {
        fast: { preset: 'fast', fps: 120, width: 1280, height: 720, outputFps: 30, frames: 45, elapsedMs: 375 },
        balanced: { preset: 'balanced', fps: 95, width: 1920, height: 1080, outputFps: 30, frames: 45, elapsedMs: 473 },
        high: { preset: 'high', fps: 68, width: 3840, height: 2160, outputFps: 30, frames: 45, elapsedMs: 661 },
      },
    }, store, 1_000_000);

    // Exact codec hit
    expect(readCachedPresetFps({ sourceWidth: 3840, sourceHeight: 2160, sourceCodec: 'avc', browserVersion }, store, 1_000_500))
      .toEqual({ fast: 120, balanced: 95, high: 68 });

    // Different browser version misses cleanly
    expect(readCachedPresetFps({ sourceWidth: 3840, sourceHeight: 2160, sourceCodec: 'avc', browserVersion: 'Chrome/136' }, store, 1_000_500))
      .toEqual({});

    // Different codec misses cleanly when exact codec specified
    expect(readCachedPresetFps({ sourceWidth: 3840, sourceHeight: 2160, sourceCodec: 'hevc', browserVersion }, store, 1_000_500))
      .toEqual({});
  });

  it('refreshes the cache automatically when a real export runs much slower than predicted', () => {
    const store = memoryStorage();
    writeCachedBenchmark({
      sourceCodec: 'avc',
      sourceWidth: 3840,
      sourceHeight: 2160,
      sourceFps: 30,
      browserVersion: 'Chrome/135',
      totalMs: 1500,
      presets: {
        balanced: { preset: 'balanced', fps: 100, width: 1920, height: 1080, outputFps: 30, frames: 45, elapsedMs: 450 },
      },
    }, store, 10_000);

    // Close to predicted (85 fps vs 100 fps) -> no drift refresh needed
    const close = recordActualExportPerformance({
      preset: 'balanced',
      browserVersion: 'Chrome/135',
      stats: { sourceCodec: 'avc', sourceWidth: 3840, sourceHeight: 2160, encodedFrames: 1800, elapsedMs: 21_176, isPassthrough: false },
    }, store, 20_000);
    expect(close.drifted).toBe(false);
    expect(close.updated).toBe(false);

    // Much slower than predicted (40 fps vs 100 fps, < 65% threshold) -> refreshes cache!
    const slow = recordActualExportPerformance({
      preset: 'balanced',
      browserVersion: 'Chrome/135',
      stats: { sourceCodec: 'avc', sourceWidth: 3840, sourceHeight: 2160, encodedFrames: 1800, elapsedMs: 45_000, isPassthrough: false },
    }, store, 30_000);
    expect(slow.drifted).toBe(true);
    expect(slow.updated).toBe(true);
    expect(readCachedPresetFps({ sourceWidth: 3840, sourceHeight: 2160, sourceCodec: 'avc', browserVersion: 'Chrome/135' }, store, 31_000).balanced)
      .toBe(40);
  });

  it('preselects High / Balanced / Fast strictly by measured FPS and falls back to Balanced when missing', () => {
    const base = { duration: 120, sourceWidth: 3840, sourceHeight: 2160, sourceFps: 30, tier: 'web-studio' as const };

    // Missing / timed out benchmark -> Balanced
    expect(recommendAutoQualityPreset({ ...base, fpsByPreset: {} })).toBe('balanced');

    // Fast GPU -> High
    expect(recommendAutoQualityPreset({ ...base, fpsByPreset: { fast: 120, balanced: 100, high: 72 } })).toBe('high');

    // Mid-range laptop (4K too slow, 1080p comfortable) -> Balanced
    expect(recommendAutoQualityPreset({ ...base, fpsByPreset: { fast: 45, balanced: 32, high: 12 } })).toBe('balanced');

    // Slow / CPU-only laptop where Fast IS >= 15% faster than Balanced -> Fast
    expect(isFastPresetClearlyFaster({ fast: 18, balanced: 11 })).toBe(true);
    expect(recommendAutoQualityPreset({ ...base, fpsByPreset: { fast: 18, balanced: 11, high: 4 } })).toBe('fast');

    // Decode-bound machine where Fast is NOT >= 15% faster than Balanced -> keep Balanced, label "Smaller file"
    expect(isFastPresetClearlyFaster({ fast: 143, balanced: 150 })).toBe(false);
    expect(isFastPresetClearlyFaster({ fast: 12, balanced: 11 })).toBe(false);
    expect(recommendAutoQualityPreset({ ...base, fpsByPreset: { fast: 12, balanced: 11, high: 4 } })).toBe('balanced');

    // ETA formatting is always approximate
    const secs = estimatePresetSeconds('balanced', 60, base);
    expect(secs).toBeCloseTo(60, 1);
    expect(formatApproxEta(secs)).toBe('~1m');
    expect(formatApproxEta(22)).toBe('~22s');
    expect(formatApproxEta(102)).toBe('~1m 40s');

    // Matching manual settings back to preset
    expect(matchSettingsToPreset({ resolution: '1080', fps: '30', quality: 'high' }, base)).toBe('balanced');
    expect(matchSettingsToPreset({ resolution: '4k', fps: '60', quality: 'maximum' }, base)).toBeUndefined();
  });
});
