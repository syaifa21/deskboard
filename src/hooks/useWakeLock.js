import { useState, useEffect, useRef, useCallback } from 'react';

export function useWakeLock(preferredEnabled = true) {
  const isSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [active, setActive] = useState(false);
  const [error, setError] = useState(null);
  const sentinelRef = useRef(null);

  const requestWakeLock = useCallback(async () => {
    if (!isSupported) return false;
    try {
      if (sentinelRef.current && !sentinelRef.current.released) {
        setActive(true);
        return true;
      }
      const sentinel = await navigator.wakeLock.request('screen');
      sentinelRef.current = sentinel;
      setActive(true);
      setError(null);
      sentinel.addEventListener('release', () => {
        setActive(false);
      });
      return true;
    } catch (err) {
      setActive(false);
      setError(err?.message || 'Wake Lock ditolak browser');
      return false;
    }
  }, [isSupported]);

  const releaseWakeLock = useCallback(async () => {
    try {
      if (sentinelRef.current) {
        await sentinelRef.current.release();
        sentinelRef.current = null;
      }
    } catch {
      // ignore release errors
    } finally {
      setActive(false);
    }
  }, []);

  useEffect(() => {
    if (!isSupported) return undefined;

    if (preferredEnabled) {
      requestWakeLock();
    } else {
      releaseWakeLock();
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && preferredEnabled) {
        requestWakeLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isSupported, preferredEnabled, requestWakeLock, releaseWakeLock]);

  useEffect(() => {
    return () => {
      releaseWakeLock();
    };
  }, [releaseWakeLock]);

  return {
    isSupported,
    active,
    error,
    requestWakeLock,
    releaseWakeLock,
  };
}
