import type { ExportFailureStage } from './fallback-ladder';

/** Active stall threshold (ms) with zero forward progress during configure/rendering/flush. */
export const EXPORT_STALL_TIMEOUT_MS = 15_000;
/** Watchdog polling interval (ms). */
export const EXPORT_WATCHDOG_TICK_MS = 1_000;
/**
 * If a 1 s watchdog tick jumps by more than this delta in wall or monotonic time,
 * the OS likely slept or the browser froze/suspended the tab — do not count that gap.
 */
export const EXPORT_SLEEP_GAP_MS = 4_000;
/** Minimum remaining grace time (ms) granted after waking from sleep or tab freeze. */
export const EXPORT_WAKE_GRACE_MS = 5_000;
/** Upper cap (ms) for quiet finalize/disk-flush waits on multi-GB files. */
export const EXPORT_FINALIZE_MAX_TIMEOUT_MS = 120_000;
/** Bytes per extra second granted during finalize() disk flush (25 MiB/s conservative floor). */
const FINALIZE_BYTES_PER_EXTRA_SECOND = 25 * 1024 * 1024;

export type ExportHeartbeat = {
  stage: ExportFailureStage;
  frames: number;
  bytesWritten: number;
  codec?: string;
};

export type ExportStallInfo = {
  stage: ExportFailureStage;
  stalledMs: number;
  timeoutMs: number;
  frames: number;
  bytesWritten: number;
  codec?: string;
};

/**
 * Computes a size-based stall timeout for MP4 finalize() / OPFS disk close.
 * Small files wait ~15-17 s so true hangs trip promptly; multi-GB 15-min 4K files
 * receive up to 120 s for quiet OS disk flush, while any byte write still resets the timer.
 */
export function finalizeStallTimeoutMs(
  bytesWritten: number,
  estimatedBytes = 0,
  baseTimeoutMs = EXPORT_STALL_TIMEOUT_MS,
): number {
  const refBytes = Math.max(0, bytesWritten || 0, estimatedBytes || 0);
  if (refBytes <= 0) return baseTimeoutMs;
  const extraMs = Math.ceil(refBytes / FINALIZE_BYTES_PER_EXTRA_SECOND) * 1_000;
  return Math.min(EXPORT_FINALIZE_MAX_TIMEOUT_MS, Math.max(baseTimeoutMs, baseTimeoutMs + extraMs));
}

export type WatchdogDocumentLike = {
  addEventListener: (type: string, listener: EventListenerOrEventListenerObject) => void;
  removeEventListener: (type: string, listener: EventListenerOrEventListenerObject) => void;
};

export type ExportWatchdogOptions = {
  onStall: (info: ExportStallInfo) => void;
  stallTimeoutMs?: number;
  tickMs?: number;
  sleepGapMs?: number;
  estimatedBytes?: number;
  nowWall?: () => number;
  nowMono?: () => number;
  doc?: WatchdogDocumentLike | null;
  setIntervalFn?: (cb: () => void, ms: number) => ReturnType<typeof setInterval>;
  clearIntervalFn?: (id: ReturnType<typeof setInterval>) => void;
};

export type ExportWatchdog = {
  heartbeat: (update: Partial<ExportHeartbeat> & { forceReset?: boolean }) => void;
  stop: () => void;
  getState: () => {
    stalledMs: number;
    activeMs: number;
    frozen: boolean;
    stage: ExportFailureStage;
    frames: number;
    bytesWritten: number;
    codec?: string;
    timeoutMs: number;
  };
};

/**
 * Main-thread stall watchdog driven strictly by real worker progress heartbeats
 * (frames decoded/encoded, audio processed, bytes written).
 * Ignores laptop sleep and tab-freeze gaps so healthy slow or suspended exports are never killed.
 */
export function createExportWatchdog(options: ExportWatchdogOptions): ExportWatchdog {
  const stallTimeoutMs = options.stallTimeoutMs ?? EXPORT_STALL_TIMEOUT_MS;
  const tickMs = options.tickMs ?? EXPORT_WATCHDOG_TICK_MS;
  const sleepGapMs = options.sleepGapMs ?? EXPORT_SLEEP_GAP_MS;
  const estimatedBytes = options.estimatedBytes ?? 0;
  const nowWall = options.nowWall ?? (() => Date.now());
  const nowMono = options.nowMono ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const doc = options.doc !== undefined ? options.doc : (typeof document !== 'undefined' ? document : null);
  const setIntervalFn = options.setIntervalFn ?? ((cb, ms) => setInterval(cb, ms));
  const clearIntervalFn = options.clearIntervalFn ?? (id => clearInterval(id));

  let stalledMs = 0;
  let activeMs = 0;
  let frozen = false;
  let stage: ExportFailureStage = 'configure';
  let frames = 0;
  let bytesWritten = 0;
  let codec: string | undefined;
  let lastWall = nowWall();
  let lastMono = nowMono();
  let triggered = false;
  let disposed = false;

  const currentTimeoutMs = () =>
    stage === 'finalize'
      ? finalizeStallTimeoutMs(bytesWritten, estimatedBytes, stallTimeoutMs)
      : stallTimeoutMs;

  const applyWakeGrace = () => {
    const cap = Math.max(0, currentTimeoutMs() - Math.min(EXPORT_WAKE_GRACE_MS, Math.floor(stallTimeoutMs / 2)));
    if (stalledMs > cap) stalledMs = cap;
  };

  /** Advances clocks, accumulating awake non-frozen activeMs while ignoring sleep/freeze gaps. */
  const sampleElapsed = (): { slept: boolean; deltaMs: number } => {
    const curWall = nowWall();
    const curMono = nowMono();
    const wallDelta = Math.max(0, curWall - lastWall);
    const monoDelta = Math.max(0, curMono - lastMono);
    lastWall = curWall;
    lastMono = curMono;
    if (frozen) return { slept: true, deltaMs: 0 };
    if (wallDelta > sleepGapMs || monoDelta > sleepGapMs) {
      applyWakeGrace();
      return { slept: true, deltaMs: 0 };
    }
    const deltaMs = Math.max(wallDelta, monoDelta);
    activeMs += deltaMs;
    return { slept: false, deltaMs };
  };

  const onFreeze = () => {
    sampleElapsed();
    frozen = true;
  };

  const onResume = () => {
    frozen = false;
    lastWall = nowWall();
    lastMono = nowMono();
    applyWakeGrace();
  };

  doc?.addEventListener('freeze', onFreeze);
  doc?.addEventListener('resume', onResume);

  const tick = () => {
    if (disposed || triggered) return;
    const { slept, deltaMs } = sampleElapsed();
    if (slept) return;

    stalledMs += deltaMs;
    const timeoutMs = currentTimeoutMs();
    if (stalledMs >= timeoutMs) {
      triggered = true;
      stop();
      options.onStall({
        stage,
        stalledMs,
        timeoutMs,
        frames,
        bytesWritten,
        codec,
      });
    }
  };

  const timerId = setIntervalFn(tick, tickMs);

  function stop() {
    if (disposed) return;
    disposed = true;
    clearIntervalFn(timerId);
    doc?.removeEventListener('freeze', onFreeze);
    doc?.removeEventListener('resume', onResume);
  }

  function heartbeat(update: Partial<ExportHeartbeat> & { forceReset?: boolean }) {
    if (disposed || triggered) return;
    const stageChanged = update.stage !== undefined && update.stage !== stage;
    const framesAdvanced = update.frames !== undefined && update.frames > frames;
    const bytesAdvanced = update.bytesWritten !== undefined && update.bytesWritten > bytesWritten;

    if (update.stage !== undefined) stage = update.stage;
    if (update.frames !== undefined && update.frames > frames) frames = update.frames;
    if (update.bytesWritten !== undefined && update.bytesWritten > bytesWritten) bytesWritten = update.bytesWritten;
    if (update.codec !== undefined) codec = update.codec;

    if (stageChanged || framesAdvanced || bytesAdvanced || update.forceReset) {
      // Accumulate real awake elapsed time BEFORE resetting stalledMs so ETA stays accurate under rapid heartbeats.
      sampleElapsed();
      stalledMs = 0;
    }
  }

  return {
    heartbeat,
    stop,
    getState: () => ({
      stalledMs,
      activeMs,
      frozen,
      stage,
      frames,
      bytesWritten,
      codec,
      timeoutMs: currentTimeoutMs(),
    }),
  };
}

/**
 * Tracks active (non-sleeping) elapsed rendering time to produce a live, smoothed ETA.
 * When backed by the watchdog's activeMs clock, slow 1% steps (e.g. 15-min 4K videos)
 * stay accurate while laptop sleep and tab-freeze gaps are still excluded.
 */
export function createExportEtaTracker(
  getActiveMs?: () => number,
  nowMono: () => number = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
) {
  let fallbackActiveMs = 0;
  let lastMono = nowMono();
  let lastSampleActiveMs = 0;
  let lastPct = -1;
  let smoothedRatePerSec: number | undefined;

  const currentActiveMs = () => {
    if (getActiveMs) return getActiveMs();
    const now = nowMono();
    const delta = Math.max(0, now - lastMono);
    lastMono = now;
    // Without an external watchdog clock, ignore extreme sleep jumps (> 60s between % ticks).
    if (delta <= 60_000) fallbackActiveMs += delta;
    return fallbackActiveMs;
  };

  return {
    reset() {
      fallbackActiveMs = 0;
      lastMono = nowMono();
      lastSampleActiveMs = getActiveMs ? getActiveMs() : 0;
      lastPct = -1;
      smoothedRatePerSec = undefined;
    },
    update(stage: string, percent?: number): number | undefined {
      const activeMs = currentActiveMs();
      const delta = Math.max(0, activeMs - lastSampleActiveMs);

      if (stage !== 'rendering' || percent === undefined || percent < 2 || percent >= 99) {
        return undefined;
      }
      if (activeMs < 1_500) return undefined;

      const avgRate = percent / (activeMs / 1000);
      if (lastPct >= 0 && percent > lastPct && delta > 50) {
        const instantRate = (percent - lastPct) / (delta / 1000);
        smoothedRatePerSec =
          smoothedRatePerSec === undefined
            ? avgRate
            : smoothedRatePerSec * 0.75 + instantRate * 0.25;
        lastSampleActiveMs = activeMs;
      } else if (smoothedRatePerSec === undefined) {
        smoothedRatePerSec = avgRate;
        lastSampleActiveMs = activeMs;
      }
      lastPct = percent;

      const effectiveRate = Math.max(0.01, (smoothedRatePerSec + avgRate) / 2);
      const remainingPct = Math.max(0, 100 - percent);
      return remainingPct / effectiveRate;
    },
  };
}
