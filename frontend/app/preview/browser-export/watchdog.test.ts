import { describe, expect, it, vi } from 'vitest';
import {
  EXPORT_FINALIZE_MAX_TIMEOUT_MS,
  EXPORT_STALL_TIMEOUT_MS,
  createExportEtaTracker,
  createExportWatchdog,
  finalizeStallTimeoutMs,
} from './watchdog.js';

function createFakeWatchdogHarness(estimatedBytes = 0) {
  let wall = 1_000_000;
  let mono = 0;
  let tickCb: (() => void) | undefined;
  const listeners = new Map<string, Set<EventListener>>();
  const onStall = vi.fn();

  const doc = {
    addEventListener(type: string, fn: EventListenerOrEventListenerObject) {
      if (typeof fn !== 'function') return;
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: EventListenerOrEventListenerObject) {
      if (typeof fn !== 'function') return;
      listeners.get(type)?.delete(fn);
    },
    dispatch(type: string) {
      for (const fn of listeners.get(type) ?? []) fn({ type } as Event);
    },
  };

  const watchdog = createExportWatchdog({
    onStall,
    estimatedBytes,
    nowWall: () => wall,
    nowMono: () => mono,
    doc,
    setIntervalFn: cb => {
      tickCb = cb;
      return 1 as unknown as ReturnType<typeof setInterval>;
    },
    clearIntervalFn: () => {
      tickCb = undefined;
    },
  });

  const advance = (ms: number, stepMs = 1_000) => {
    let remaining = ms;
    while (remaining > 0) {
      const step = Math.min(stepMs, remaining);
      wall += step;
      mono += step;
      remaining -= step;
      tickCb?.();
    }
  };

  const jumpSleep = (wallJumpMs: number, monoJumpMs = wallJumpMs) => {
    wall += wallJumpMs;
    mono += monoJumpMs;
    tickCb?.();
  };

  return { watchdog, onStall, doc, advance, jumpSleep, listeners };
}

describe('Step 4 main-thread export watchdog', () => {
  it('terminates after 15s of no real progress', () => {
    const { watchdog, onStall, advance } = createFakeWatchdogHarness();
    watchdog.heartbeat({ stage: 'rendering', frames: 10, bytesWritten: 1024, codec: 'avc1.640028' });

    advance(14_000);
    expect(onStall).not.toHaveBeenCalled();

    advance(1_000);
    expect(onStall).toHaveBeenCalledTimes(1);
    expect(onStall).toHaveBeenCalledWith(
      expect.objectContaining({
        stage: 'rendering',
        timeoutMs: EXPORT_STALL_TIMEOUT_MS,
        frames: 10,
        bytesWritten: 1024,
        codec: 'avc1.640028',
      }),
    );
  });

  it('never kills a slow but progressing export (frames or byte writes keep resetting the timer)', () => {
    const { watchdog, onStall, advance } = createFakeWatchdogHarness();
    watchdog.heartbeat({ stage: 'rendering', frames: 1, bytesWritten: 0 });

    // Simulate a very slow export producing 1 frame every 5s for 45s total (3x the 15s stall threshold).
    for (let i = 2; i <= 10; i++) {
      advance(5_000);
      watchdog.heartbeat({ stage: 'rendering', frames: i });
    }
    expect(onStall).not.toHaveBeenCalled();

    // Duplicate non-advancing heartbeat must NOT reset stall timer!
    for (let s = 0; s < 15; s++) {
      advance(1_000);
      watchdog.heartbeat({ stage: 'rendering', frames: 10, bytesWritten: 0 });
    }
    expect(onStall).toHaveBeenCalledTimes(1);
  });

  it('does not count laptop sleep jumps or Page Lifecycle freeze time', () => {
    const { watchdog, onStall, doc, advance, jumpSleep } = createFakeWatchdogHarness();
    watchdog.heartbeat({ stage: 'rendering', frames: 5 });

    // 12 s active stall, then laptop sleeps for 30 minutes
    advance(12_000);
    expect(onStall).not.toHaveBeenCalled();
    jumpSleep(30 * 60_000, 1_000); // wall clock jumped 30 min -> sleep detected, grace applied
    expect(onStall).not.toHaveBeenCalled();
    expect(watchdog.getState().stalledMs).toBeLessThanOrEqual(10_000);

    // Tab explicitly frozen for 10 minutes
    doc.dispatch('freeze');
    advance(10 * 60_000, 1_000);
    expect(onStall).not.toHaveBeenCalled();
    doc.dispatch('resume');
    expect(onStall).not.toHaveBeenCalled();

    // Heartbeat resumes after wake -> stays healthy
    watchdog.heartbeat({ stage: 'rendering', frames: 6 });
    advance(10_000);
    expect(onStall).not.toHaveBeenCalled();

    watchdog.stop();
  });

  it('uses a longer size-based timeout during finalize() and still resets on byte-write progress', () => {
    expect(finalizeStallTimeoutMs(0)).toBe(15_000);
    expect(finalizeStallTimeoutMs(10 * 1024 * 1024)).toBe(16_000);
    expect(finalizeStallTimeoutMs(1000 * 1024 * 1024)).toBe(55_000);
    expect(finalizeStallTimeoutMs(4000 * 1024 * 1024)).toBe(EXPORT_FINALIZE_MAX_TIMEOUT_MS);

    // Simulate a 1 GB file entering finalize()
    const oneGb = 1000 * 1024 * 1024;
    const { watchdog, onStall, advance } = createFakeWatchdogHarness(oneGb);
    watchdog.heartbeat({ stage: 'finalize', frames: 27_000, bytesWritten: oneGb, forceReset: true });

    // Quiet for 40 s -> must NOT be killed because size-based finalize timeout is 55 s!
    advance(40_000);
    expect(onStall).not.toHaveBeenCalled();

    // Real byte write during finalize resets timer cleanly
    watchdog.heartbeat({ stage: 'finalize', bytesWritten: oneGb + 4 * 1024 * 1024 });
    advance(40_000);
    expect(onStall).not.toHaveBeenCalled();

    // Quiet past full 56 s -> stalls cleanly
    advance(20_000);
    expect(onStall).toHaveBeenCalledTimes(1);
    expect(onStall.mock.calls[0][0].stage).toBe('finalize');
  });

  it('computes live ETA excluding sleep jumps and keeps activeMs accurate under frequent heartbeats', () => {
    const { watchdog, advance, jumpSleep } = createFakeWatchdogHarness();
    const tracker = createExportEtaTracker(() => watchdog.getState().activeMs);
    expect(tracker.update('rendering', 1)).toBeUndefined();
    // Rapid heartbeats every 500ms for 10s must accumulate the full 10,000ms of activeMs!
    for (let i = 1; i <= 20; i++) {
      advance(500, 500);
      watchdog.heartbeat({ stage: 'rendering', frames: i * 10 });
    }
    expect(watchdog.getState().activeMs).toBe(10_000);
    const eta1 = tracker.update('rendering', 25); // 25% in 10s -> ~30s remaining
    expect(eta1).toBeDefined();
    expect(eta1!).toBeGreaterThan(25);
    expect(eta1!).toBeLessThan(35);

    // Sleep jump of 10 minutes should NOT distort activeMs or ETA
    jumpSleep(600_000);
    advance(10_000);
    const eta2 = tracker.update('rendering', 50); // 50% in 20s active -> ~20s remaining
    expect(eta2).toBeDefined();
    expect(eta2!).toBeGreaterThan(15);
    expect(eta2!).toBeLessThan(25);
    expect(tracker.update('finalizing', 99)).toBeUndefined();
    watchdog.stop();
  });
});
