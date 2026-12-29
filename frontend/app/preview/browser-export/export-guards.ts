export type WakeLockSentinelLike = {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: EventListenerOrEventListenerObject) => void;
  removeEventListener?: (type: string, listener: EventListenerOrEventListenerObject) => void;
};

export type ExportGuardsDeps = {
  win?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
  doc?: {
    visibilityState?: DocumentVisibilityState;
    addEventListener: (type: string, listener: EventListenerOrEventListenerObject) => void;
    removeEventListener: (type: string, listener: EventListenerOrEventListenerObject) => void;
  } | null;
  wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> } | null;
};

/**
 * Main-thread export guards:
 * 1) Acquires a Screen Wake Lock and automatically re-acquires it on visibilitychange
 *    whenever the tab becomes visible again during an active export.
 * 2) Attaches a beforeunload navigation warning strictly while exporting.
 * Call the returned release() function in finally{} to clean up both listeners and Wake Lock.
 */
export function acquireExportGuards(deps?: ExportGuardsDeps): () => void {
  const win = deps && 'win' in deps ? deps.win : (typeof window !== 'undefined' ? window : null);
  const doc = deps && 'doc' in deps ? deps.doc : (typeof document !== 'undefined' ? document : null);
  const wakeLock =
    deps && 'wakeLock' in deps
      ? deps.wakeLock
      : (typeof navigator !== 'undefined'
          ? ((navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> } }).wakeLock ?? null)
          : null);

  let active = true;
  let sentinel: WakeLockSentinelLike | null = null;
  let requesting = false;

  const onSentinelRelease = () => {
    sentinel = null;
  };

  const requestWakeLock = () => {
    if (!active || !wakeLock || requesting || (sentinel && !sentinel.released)) return;
    if (doc && doc.visibilityState && doc.visibilityState !== 'visible') return;
    requesting = true;
    void wakeLock
      .request('screen')
      .then(lock => {
        requesting = false;
        if (!active) {
          void lock.release().catch(() => {});
          return;
        }
        sentinel = lock;
        lock.addEventListener?.('release', onSentinelRelease);
      })
      .catch(() => {
        requesting = false;
      });
  };

  const onVisibilityChange = () => {
    if (active && doc?.visibilityState === 'visible') {
      requestWakeLock();
    }
  };

  const onBeforeUnload = (event: Event) => {
    if (!active) return;
    event.preventDefault();
    // Standard cross-browser confirmation trigger for Chromium/Edge.
    (event as BeforeUnloadEvent).returnValue = '';
  };

  win?.addEventListener('beforeunload', onBeforeUnload);
  doc?.addEventListener('visibilitychange', onVisibilityChange);
  requestWakeLock();

  return () => {
    if (!active) return;
    active = false;
    win?.removeEventListener('beforeunload', onBeforeUnload);
    doc?.removeEventListener('visibilitychange', onVisibilityChange);
    const current = sentinel;
    sentinel = null;
    if (current) {
      current.removeEventListener?.('release', onSentinelRelease);
      void current.release().catch(() => {});
    }
  };
}
