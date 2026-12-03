import { useState, useEffect, useRef, useCallback } from 'react';
import { DEFAULT_SETTINGS } from '../data/defaultData';

const API_URL = './api/sync.php';

function getOrCreateDeviceId() {
  try {
    let id = window.localStorage.getItem('deskboard_v1_device_id');
    if (!id) {
      id = `dev-${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem('deskboard_v1_device_id', id);
    }
    return id;
  } catch {
    return 'dev-web';
  }
}

async function fetchJsonSafe(url, options) {
  const res = await fetch(url, options);
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return { isPhpUnavailable: true, ok: false };
  }
  const data = await res.json();
  return { isPhpUnavailable: false, status: res.status, ...data };
}

export function useCloudSync({
  settings,
  sawahData,
  transactions,
  goals,
  plannerData,
  setSettings,
  setSawahData,
  setTransactions,
  setGoals,
  setPlannerData,
}) {
  // 'connecting' | 'synced' | 'saving' | 'local' | 'error'
  const [status, setStatus] = useState('connecting');
  const [errorMessage, setErrorMessage] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const deviceIdRef = useRef(getOrCreateDeviceId());
  const apiReadyRef = useRef(false);
  const hydratedRef = useRef(false);
  const suppressPushCountRef = useRef(0);
  const lastRemoteVersionRef = useRef(0);
  const pushTimerRef = useRef(null);
  const latestStateRef = useRef({ settings, sawahData, transactions, goals, plannerData });

  useEffect(() => {
    latestStateRef.current = { settings, sawahData, transactions, goals, plannerData };
  }, [settings, sawahData, transactions, goals, plannerData]);

  const applyRemoteData = useCallback(
    (data, remoteVersion) => {
      suppressPushCountRef.current += 1;
      lastRemoteVersionRef.current = remoteVersion || Date.now();
      if (data.settings) {
        setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
      }
      if (data.sawahData?.plots && data.sawahData?.expenses) {
        setSawahData(data.sawahData);
      }
      if (Array.isArray(data.transactions)) {
        setTransactions(data.transactions);
      }
      if (Array.isArray(data.goals)) {
        setGoals(data.goals);
      }
      if (data.plannerData && Array.isArray(data.plannerData.todos)) {
        setPlannerData({
          events: data.plannerData.events || [],
          todos: data.plannerData.todos || [],
          memos: data.plannerData.memos || [],
        });
      }
      setLastSyncedAt(new Date());
      setStatus('synced');
      setErrorMessage(null);
    },
    [setSettings, setSawahData, setTransactions, setGoals, setPlannerData]
  );

  const pushStateToServer = useCallback(async (snapshot) => {
    try {
      setStatus('saving');
      const res = await fetchJsonSafe(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...snapshot,
          deviceId: deviceIdRef.current,
        }),
      });
      if (res.isPhpUnavailable) {
        apiReadyRef.current = false;
        setStatus('local');
        return false;
      }
      if (!res.ok) {
        setStatus('error');
        setErrorMessage(res.error || 'Gagal menyimpan ke MySQL');
        return false;
      }
      lastRemoteVersionRef.current = res.lastUpdated || Date.now();
      setLastSyncedAt(new Date());
      setStatus('synced');
      setErrorMessage(null);
      return true;
    } catch (err) {
      setStatus('error');
      setErrorMessage(err?.message || 'Koneksi MySQL terputus');
      return false;
    }
  }, []);

  const pullFromServer = useCallback(async () => {
    try {
      const res = await fetchJsonSafe(API_URL);
      if (res.isPhpUnavailable) {
        apiReadyRef.current = false;
        hydratedRef.current = true;
        setStatus('local');
        return;
      }
      if (!res.ok) {
        apiReadyRef.current = false;
        hydratedRef.current = true;
        setStatus('error');
        setErrorMessage(res.error || 'Gagal koneksi MySQL');
        return;
      }

      apiReadyRef.current = true;

      if (res.empty) {
        // First time DB is empty -> seed MySQL with current initial state
        hydratedRef.current = true;
        await pushStateToServer(latestStateRef.current);
      } else if (res.data) {
        applyRemoteData(res.data, res.lastUpdated);
        hydratedRef.current = true;
      }
    } catch (err) {
      apiReadyRef.current = false;
      hydratedRef.current = true;
      setStatus('local');
      setErrorMessage(err?.message || null);
    }
  }, [applyRemoteData, pushStateToServer]);

  // Initial pull on mount
  useEffect(() => {
    pullFromServer();
  }, [pullFromServer]);

  // Debounced auto-push whenever local state changes
  useEffect(() => {
    if (!hydratedRef.current || !apiReadyRef.current) return undefined;

    if (suppressPushCountRef.current > 0) {
      suppressPushCountRef.current -= 1;
      return undefined;
    }

    if (pushTimerRef.current) {
      clearTimeout(pushTimerRef.current);
    }

    pushTimerRef.current = setTimeout(() => {
      pushStateToServer({ settings, sawahData, transactions, goals, plannerData });
    }, 650);

    return () => {
      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
    };
  }, [settings, sawahData, transactions, goals, plannerData, pushStateToServer]);

  // Lightweight background polling every 8s so HP edits auto-appear on tablet
  useEffect(() => {
    const timer = setInterval(async () => {
      if (!apiReadyRef.current || document.visibilityState !== 'visible') return;
      try {
        const ver = await fetchJsonSafe(`${API_URL}?action=version`);
        if (ver.ok && !ver.empty && ver.lastUpdated > lastRemoteVersionRef.current) {
          await pullFromServer();
        }
      } catch {
        // silent background poll retry
      }
    }, 8000);

    return () => clearInterval(timer);
  }, [pullFromServer]);

  const syncNow = useCallback(async () => {
    if (!apiReadyRef.current) {
      setStatus('connecting');
      await pullFromServer();
      return;
    }
    const ver = await fetchJsonSafe(`${API_URL}?action=version`).catch(() => null);
    if (ver?.ok && !ver.empty && ver.lastUpdated > lastRemoteVersionRef.current) {
      await pullFromServer();
    } else {
      await pushStateToServer(latestStateRef.current);
    }
  }, [pullFromServer, pushStateToServer]);

  return {
    status,
    errorMessage,
    lastSyncedAt,
    syncNow,
  };
}
