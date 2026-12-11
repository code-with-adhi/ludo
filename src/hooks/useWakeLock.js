import { useEffect, useRef } from 'react';

export default function useWakeLock(active) {
  const lockRef = useRef(null);

  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !navigator.wakeLock?.request) return undefined;

    let disposed = false;
    let requesting = false;

    async function requestLock() {
      if (disposed || requesting || document.visibilityState !== 'visible') return;
      if (lockRef.current && !lockRef.current.released) return;
      requesting = true;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (disposed) {
          await lock.release();
          return;
        }
        lockRef.current = lock;
        lock.addEventListener('release', onRelease);
      } catch (error) {
        if (!disposed) console.warn('Screen wake lock request failed:', error);
      } finally {
        requesting = false;
      }
    }

    function onRelease() {
      lockRef.current = null;
      if (!disposed && document.visibilityState === 'visible') void requestLock();
    }

    function onVisibilityChange() {
      if (document.visibilityState === 'visible') void requestLock();
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    void requestLock();
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      const lock = lockRef.current;
      lockRef.current = null;
      if (lock) {
        lock.removeEventListener('release', onRelease);
        try {
          Promise.resolve(lock.release()).catch((error) => {
            console.warn('Screen wake lock release failed:', error);
          });
        } catch (error) {
          console.warn('Screen wake lock release failed:', error);
        }
      }
    };
  }, [active]);
}
