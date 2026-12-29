import { describe, expect, it, vi } from 'vitest';
import { acquireExportGuards, type WakeLockSentinelLike } from './export-guards.js';

describe('Step 4 main-thread export guards (Wake Lock + beforeunload)', () => {
  it('acquires Screen Wake Lock, re-acquires on visibilitychange, and releases cleanly on finish', async () => {
    const winListeners = new Map<string, Set<EventListener>>();
    const docListeners = new Map<string, Set<EventListener>>();
    let visibilityState: DocumentVisibilityState = 'visible';

    const win = {
      addEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
        if (typeof fn !== 'function') return;
        if (!winListeners.has(type)) winListeners.set(type, new Set());
        winListeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
        if (typeof fn !== 'function') return;
        winListeners.get(type)?.delete(fn);
      },
    };
    const doc = {
      get visibilityState() {
        return visibilityState;
      },
      addEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
        if (typeof fn !== 'function') return;
        if (!docListeners.has(type)) docListeners.set(type, new Set());
        docListeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
        if (typeof fn !== 'function') return;
        docListeners.get(type)?.delete(fn);
      },
    };

    const locks: Array<{ released: boolean; release: ReturnType<typeof vi.fn>; fireRelease: () => void }> = [];
    const wakeLock = {
      request: vi.fn(async () => {
        const releaseListeners = new Set<() => void>();
        const entry = {
          released: false,
          release: vi.fn(async () => {
            entry.released = true;
          }),
          addEventListener: (_type: string, cb: EventListenerOrEventListenerObject) => {
            if (typeof cb === 'function') releaseListeners.add(() => cb({} as Event));
          },
          removeEventListener: () => {},
          fireRelease: () => {
            entry.released = true;
            for (const cb of releaseListeners) cb();
          },
        };
        locks.push(entry);
        return entry as unknown as WakeLockSentinelLike;
      }),
    };

    const releaseGuards = acquireExportGuards({ win, doc, wakeLock });
    await Promise.resolve();

    // 1. Wake Lock acquired and beforeunload active
    expect(wakeLock.request).toHaveBeenCalledTimes(1);
    expect(wakeLock.request).toHaveBeenCalledWith('screen');
    expect(winListeners.get('beforeunload')?.size).toBe(1);

    const unloadEvent = { preventDefault: vi.fn(), returnValue: undefined as unknown };
    for (const fn of winListeners.get('beforeunload') ?? []) fn(unloadEvent as unknown as Event);
    expect(unloadEvent.preventDefault).toHaveBeenCalledTimes(1);
    expect(unloadEvent.returnValue).toBe('');

    // 2. Tab hidden -> OS releases wake lock; tab returns visible -> automatically re-acquired!
    visibilityState = 'hidden';
    locks[0].fireRelease();
    for (const fn of docListeners.get('visibilitychange') ?? []) fn({} as Event);
    expect(wakeLock.request).toHaveBeenCalledTimes(1);

    visibilityState = 'visible';
    for (const fn of docListeners.get('visibilitychange') ?? []) fn({} as Event);
    await Promise.resolve();
    expect(wakeLock.request).toHaveBeenCalledTimes(2);

    // 3. Releasing guards removes beforeunload & visibilitychange and releases the active sentinel
    releaseGuards();
    expect(winListeners.get('beforeunload')?.size).toBe(0);
    expect(docListeners.get('visibilitychange')?.size).toBe(0);
    expect(locks[1].release).toHaveBeenCalledTimes(1);
  });

  it('releases a late-resolving Wake Lock if export finishes before request resolves', async () => {
    let resolveLock!: (sentinel: WakeLockSentinelLike) => void;
    const lateRelease = vi.fn(async () => {});
    const wakeLock = {
      request: vi.fn(
        () =>
          new Promise<WakeLockSentinelLike>(resolve => {
            resolveLock = resolve;
          }),
      ),
    };

    const releaseGuards = acquireExportGuards({ win: null, doc: null, wakeLock });
    releaseGuards();
    resolveLock({ release: lateRelease });
    await Promise.resolve();
    expect(lateRelease).toHaveBeenCalledTimes(1);
  });
});
