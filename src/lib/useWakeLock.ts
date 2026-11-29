import { useEffect, useState } from 'react';

interface WakeLockSentinelLike { release: () => Promise<void> }
/** Holds a screen wake lock while `active`. Returns true when the lock is unavailable or was refused. */
export function useWakeLock(active: boolean): { unavailable: boolean } {
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (!active) return;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelLike> } };
    if (!nav.wakeLock) { setUnavailable(true); return; }
    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        const s = await nav.wakeLock!.request('screen');
        if (cancelled) { void s.release(); return; }
        sentinel = s;
        setUnavailable(false);
      } catch {
        setUnavailable(true);
      }
    };
    void request();
    const onVis = () => { if (document.visibilityState === 'visible') void request(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      void sentinel?.release().catch(() => {});
    };
  }, [active]);
  return { unavailable };
}
