import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checkExportStorageSpace,
  checkMainThreadExportPreflight,
  detectBrowserExportFeatures,
  ensureAacAudioEncoderSupport,
  estimatedExportBytes,
  estimatedExportVideoBitrate,
  normalizeAacSampleRate,
  probeVideoDecoderSupport,
  probeVideoEncoderSupport,
  resetAacFallbackRegistrationForTests,
  resetOpfsProbeCache,
  verifyOpfsWritable,
} from './preflight.js';

describe('Step 1 pre-export preflight checks', () => {
  beforeEach(() => {
    resetOpfsProbeCache();
    resetAacFallbackRegistrationForTests();
  });

  it('detects missing WebCodecs, OffscreenCanvas, Worker, and OPFS cleanly', () => {
    const missingAll = detectBrowserExportFeatures({
      VideoDecoder: undefined,
      VideoEncoder: undefined,
      VideoFrame: undefined,
      OffscreenCanvas: undefined,
      Worker: undefined,
      storage: undefined,
    });
    expect(missingAll.ok).toBe(false);
    if (!missingAll.ok) {
      expect(missingAll.code).toBe('missing-features');
      expect(missingAll.missing).toEqual(['WebCodecs', 'OffscreenCanvas', 'Web Workers', 'OPFS local storage']);
      expect(missingAll.message).toMatch(/Chrome or Edge/i);
    }

    const fakeCtor = Object.assign(function () {}, { isConfigSupported: async () => ({ supported: true }) });
    class FakeOffscreen {
      getContext(type: string) { return type === '2d' ? {} : null; }
    }
    const ok = detectBrowserExportFeatures({
      VideoDecoder: fakeCtor as unknown as typeof VideoDecoder,
      VideoEncoder: fakeCtor as unknown as typeof VideoEncoder,
      VideoFrame: function () {} as unknown as typeof VideoFrame,
      OffscreenCanvas: FakeOffscreen as unknown as typeof OffscreenCanvas,
      Worker: function () {} as unknown as typeof Worker,
      storage: { getDirectory: async () => ({} as FileSystemDirectoryHandle), estimate: async () => ({}) },
    });
    expect(ok.ok).toBe(true);
  });

  it('verifies OPFS createWritable and rejects read-only or Safari-like handles', async () => {
    const removeEntry = vi.fn(async () => {});
    const noWritable = await verifyOpfsWritable({
      getDirectory: async () => ({
        getFileHandle: async () => ({}) as FileSystemFileHandle,
        removeEntry,
      } as unknown as FileSystemDirectoryHandle),
    });
    expect(noWritable.ok).toBe(false);
    if (!noWritable.ok) {
      expect(noWritable.code).toBe('opfs-unavailable');
      expect(noWritable.message).toMatch(/writable OPFS/i);
    }
    expect(removeEntry).toHaveBeenCalledTimes(1);

    const close = vi.fn(async () => {});
    const writableOk = await verifyOpfsWritable({
      getDirectory: async () => ({
        getFileHandle: async () => ({
          createWritable: async () => ({ close }),
        } as unknown as FileSystemFileHandle),
        removeEntry,
      } as unknown as FileSystemDirectoryHandle),
    });
    expect(writableOk.ok).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('checks navigator.storage.estimate(): blocks when clearly too low, warns when tight, passes when ample', async () => {
    const needed = estimatedExportBytes({
      width: 3840, height: 2160, duration: 360, quality: 'high', hasAudio: true,
    });
    expect(needed).toBeGreaterThan(1_000_000_000);

    // Clearly too low (< 55% of requiredBytes) -> blocks export
    const low = await checkExportStorageSpace(needed, {
      estimate: async () => ({ quota: 500 * 1024 ** 2, usage: 200 * 1024 ** 2 }),
    });
    expect(low.ok).toBe(false);
    if (!low.ok) {
      expect(low.code).toBe('low-storage');
      expect(low.message).toMatch(/Not enough free browser storage/i);
      expect(low.message).toMatch(/300 MB available/i);
    }

    // Slightly below comfortable estimate (~75% of requiredBytes) -> warns but allows export
    const tightQuota = Math.round(needed * 0.75) + 100 * 1024 ** 2;
    const tight = await checkExportStorageSpace(needed, {
      estimate: async () => ({ quota: tightQuota, usage: 100 * 1024 ** 2 }),
    });
    expect(tight.ok).toBe(true);
    if (tight.ok) {
      expect(tight.warning).toMatch(/Browser storage is tight/i);
    }

    // Ample free space -> passes with no warning
    const enough = await checkExportStorageSpace(needed, {
      estimate: async () => ({ quota: 20 * 1024 ** 3, usage: 1 * 1024 ** 3 }),
    });
    expect(enough.ok).toBe(true);
    if (enough.ok) {
      expect(enough.warning).toBeUndefined();
    }

    // Graceful pass when storage.estimate() is missing or omits quota
    const unknown = await checkExportStorageSpace(needed, {
      estimate: async () => ({}),
    });
    expect(unknown.ok).toBe(true);
  });

  it('probes exact VideoDecoder config across hardware -> no-preference -> software', async () => {
    const calls: HardwareAcceleration[] = [];
    const dec = await probeVideoDecoderSupport(
      { codec: 'avc1.640033', codedWidth: 3840, codedHeight: 2160 },
      {
        isConfigSupported: async cfg => {
          calls.push(cfg.hardwareAcceleration!);
          return { supported: cfg.hardwareAcceleration === 'prefer-software', config: cfg };
        },
      },
    );
    expect(calls).toEqual(['prefer-hardware', 'no-preference', 'prefer-software']);
    expect(dec).toEqual({ supported: true, hardwareAcceleration: 'prefer-software' });

    const unsupported = await probeVideoDecoderSupport(
      { codec: 'hev1.1.6.L120.90' },
      { isConfigSupported: async cfg => ({ supported: false, config: cfg }) },
    );
    expect(unsupported.supported).toBe(false);
    if (!unsupported.supported) {
      expect(unsupported.message).toContain('hev1.1.6.L120.90');
    }
  });

  it('probes exact VideoEncoder config including Windows 4K60 flexible framerate fallback', async () => {
    const seen: Array<{ codec: string; hw?: HardwareAcceleration; framerate?: number; bitrate?: number }> = [];
    const enc = await probeVideoEncoderSupport(
      { width: 3840, height: 2160, fps: 60, quality: 'high' },
      {
        isConfigSupported: async cfg => {
          seen.push({ codec: cfg.codec, hw: cfg.hardwareAcceleration, framerate: cfg.framerate, bitrate: cfg.bitrate });
          // Simulate Windows Media Foundation: rejects framerate: 60 at 4K, accepts omitted framerate on HW!
          const ok = cfg.hardwareAcceleration === 'prefer-hardware' && cfg.framerate === undefined;
          return { supported: ok, config: cfg };
        },
      },
    );
    expect(enc.supported).toBe(true);
    if (enc.supported) {
      expect(enc.hardwareAcceleration).toBe('prefer-hardware');
      expect(enc.omitEncoderFramerate).toBe(true);
      expect(enc.fullCodecString).toBe('avc1.4d0034');
      expect(enc.bitrate).toBe(estimatedExportVideoBitrate(3840, 2160, 'high'));
    }
    expect(seen.some(c => c.hw === 'prefer-hardware' && c.framerate === 60)).toBe(true);

    const none = await probeVideoEncoderSupport(
      { width: 3840, height: 2160, fps: 60, quality: 'high' },
      { isConfigSupported: async cfg => ({ supported: false, config: cfg }) },
    );
    expect(none.supported).toBe(false);
    if (!none.supported) expect(none.message).toMatch(/3840×2160 60 fps/);
  });

  it('never blocks Windows 4K60 when all framerate:60 probes fail but omitted-framerate HW succeeds', async () => {
    const enc = await probeVideoEncoderSupport(
      { width: 3840, height: 2160, fps: 60, quality: 'maximum' },
      {
        isConfigSupported: async cfg => {
          // Reject EVERY config that passes framerate: 60 (even default/software),
          // accept prefer-hardware when framerate is omitted (matching real worker onEncoderConfig behavior).
          if (cfg.framerate !== undefined) return { supported: false, config: cfg };
          return { supported: cfg.hardwareAcceleration === 'prefer-hardware' && cfg.codec === 'avc1.4d0034', config: cfg };
        },
      },
    );
    expect(enc).toEqual({
      supported: true,
      hardwareAcceleration: 'prefer-hardware',
      fullCodecString: 'avc1.4d0034',
      omitEncoderFramerate: true,
      bitrate: estimatedExportVideoBitrate(3840, 2160, 'maximum'),
    });
  });

  it('honors forcedHardwareAcceleration in encoder and decoder probes for the Step 3 ladder', async () => {
    const encSeen: HardwareAcceleration[] = [];
    const hwFail = await probeVideoEncoderSupport(
      { width: 3840, height: 2160, fps: 60, quality: 'high', forcedHardwareAcceleration: 'prefer-hardware' },
      {
        isConfigSupported: async cfg => {
          encSeen.push(cfg.hardwareAcceleration!);
          // Hardware fails, software would succeed — forced prefer-hardware MUST NOT silently pick software!
          return { supported: cfg.hardwareAcceleration === 'prefer-software', config: cfg };
        },
      },
    );
    expect(hwFail.supported).toBe(false);
    expect(encSeen.every(mode => mode === 'prefer-hardware')).toBe(true);

    const swOk = await probeVideoEncoderSupport(
      { width: 1920, height: 1080, fps: 30, quality: 'high', forcedHardwareAcceleration: 'prefer-software' },
      {
        isConfigSupported: async cfg => ({ supported: cfg.hardwareAcceleration === 'prefer-software', config: cfg }),
      },
    );
    expect(swOk).toMatchObject({ supported: true, hardwareAcceleration: 'prefer-software' });

    const decSeen: HardwareAcceleration[] = [];
    const decFail = await probeVideoDecoderSupport(
      { codec: 'avc1.640028' },
      {
        isConfigSupported: async cfg => {
          decSeen.push(cfg.hardwareAcceleration!);
          return { supported: cfg.hardwareAcceleration === 'prefer-software', config: cfg };
        },
      },
      'prefer-hardware',
    );
    expect(decFail.supported).toBe(false);
    expect(decSeen).toEqual(['prefer-hardware']);
  });

  it('uses native AudioEncoder when supported and falls back to @mediabunny/aac-encoder when unsupported', async () => {
    const registerSpy = vi.fn();
    const nativeRes = await ensureAacAudioEncoderSupport(
      { sampleRate: 48000, numberOfChannels: 2 },
      {
        audioEncoderApi: { isConfigSupported: async cfg => ({ supported: true, config: cfg }) },
        registerFallback: registerSpy,
      },
    );
    expect(nativeRes).toEqual({ supported: true, mode: 'native', sampleRate: 48000, numberOfChannels: 2, bitrate: 192_000 });
    expect(registerSpy).not.toHaveBeenCalled();

    const fallbackRes = await ensureAacAudioEncoderSupport(
      { sampleRate: 22000, numberOfChannels: 1 },
      {
        audioEncoderApi: { isConfigSupported: async cfg => ({ supported: false, config: cfg }) },
        registerFallback: registerSpy,
      },
    );
    expect(fallbackRes).toEqual({ supported: true, mode: 'wasm-fallback', sampleRate: 48000, numberOfChannels: 1, bitrate: 128_000 });
    expect(registerSpy).toHaveBeenCalledTimes(1);
    expect(normalizeAacSampleRate(44100)).toBe(44100);
    expect(normalizeAacSampleRate(22000)).toBe(48000);
  });

  it('runs combined main-thread preflight cleanly', async () => {
    const fakeCtor = Object.assign(function () {}, { isConfigSupported: async () => ({ supported: true }) });
    class FakeOffscreen {
      getContext() { return {}; }
    }
    const res = await checkMainThreadExportPreflight(
      { width: 1920, height: 1080, duration: 60, quality: 'high', hasAudio: true },
      {
        VideoDecoder: fakeCtor as unknown as typeof VideoDecoder,
        VideoEncoder: fakeCtor as unknown as typeof VideoEncoder,
        VideoFrame: function () {} as unknown as typeof VideoFrame,
        OffscreenCanvas: FakeOffscreen as unknown as typeof OffscreenCanvas,
        Worker: function () {} as unknown as typeof Worker,
        storage: {
          getDirectory: async () => ({
            getFileHandle: async () => ({ createWritable: async () => ({ close: async () => {} }) }) as unknown as FileSystemFileHandle,
            removeEntry: async () => {},
          } as unknown as FileSystemDirectoryHandle),
          estimate: async () => ({ quota: 10 * 1024 ** 3, usage: 100 * 1024 ** 2 }),
        },
      },
    );
    expect(res.ok).toBe(true);
  });
});
