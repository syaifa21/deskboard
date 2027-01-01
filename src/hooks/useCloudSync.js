import { useState, useEffect, useRef, useCallback } from 'react';
import { DEFAULT_SETTINGS } from '../data/defaultData';

const API_URL = './api/sync.php';
const PIN_KEY = 'deskboard_v1_pin';
const PENDING_KEY = 'deskboard_v1_pending_sections';
const SECTIONS = ['settings', 'sawahData', 'transactions', 'debts', 'goals', 'plannerData'];

function readPendingSections() {
  try {
    const raw = JSON.parse(window.localStorage.getItem(PENDING_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((s) => SECTIONS.includes(s)) : [];
  } catch {
    return [];
  }
}

function writePendingSections(list) {
  try {
    const unique = Array.from(new Set(list)).filter((s) => SECTIONS.includes(s));
    window.localStorage.setItem(PENDING_KEY, JSON.stringify(unique));
    return unique;
  } catch {
    return [];
  }
}

const normalizers = {
  settings: (d) => ({ ...DEFAULT_SETTINGS, ...(d || {}) }),
  sawahData: (d) => ({
    activeSeasonId: d?.activeSeasonId || d?.seasons?.[0]?.id || 'mt-2026-1',
    seasons: Array.isArray(d?.seasons) && d.seasons.length > 0
      ? d.seasons
      : [{ id: 'mt-2026-1', name: 'MT 1 2026 (Rendeng)', startDate: '', note: '' }],
    plots: d?.plots || [],
    expenses: d?.expenses || [],
    harvests: d?.harvests || [],
    logs: d?.logs || [],
    kasbon: d?.kasbon || [],
    sopChecks: d?.sopChecks && typeof d.sopChecks === 'object' ? d.sopChecks : {},
    seasonMeta: d?.seasonMeta && typeof d.seasonMeta === 'object' ? d.seasonMeta : {},
  }),
  transactions: (d) => (Array.isArray(d) ? d : []),
  debts: (d) => (Array.isArray(d) ? d : []),
  goals: (d) => (Array.isArray(d) ? d : []),
  plannerData: (d) => ({
    events: d?.events || [],
    todos: d?.todos || [],
    memos: d?.memos || [],
  }),
};

function isApplicable(name, data) {
  if (data == null) return false;
  if (name === 'sawahData') return Array.isArray(data.plots) && data.plots.length > 0;
  return true;
}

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

function readPin() {
  try {
    return window.localStorage.getItem(PIN_KEY) || '';
  } catch {
    return '';
  }
}

async function fetchApi(url, options = {}, pin = '') {
  const headers = { ...(options.headers || {}) };
  if (pin) headers['X-Deskboard-Pin'] = pin;
  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('json')) {
    return { ok: false, isPhpUnavailable: res.status < 500, serverError: res.status >= 500, httpStatus: res.status };
  }
  const data = await res.json();
  return { isPhpUnavailable: false, httpStatus: res.status, ...data };
}

/**
 * Sinkron per-bagian: tiap bagian data (settings, sawah, keuangan, target, agenda)
 * punya versi sendiri di server, jadi edit di HP & tablet pada bagian berbeda tidak saling menimpa.
 */
export function useCloudSync({ state, setters }) {
  // 'connecting' | 'synced' | 'saving' | 'local' | 'error' | 'locked'
  const [status, setStatus] = useState('connecting');
  const [errorMessage, setErrorMessage] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(() => readPendingSections().length);

  const stateRef = useRef(state);
  stateRef.current = state;
  const settersRef = useRef(setters);
  settersRef.current = setters;

  const deviceIdRef = useRef(getOrCreateDeviceId());
  const pinRef = useRef(readPin());
  const knownRef = useRef({});
  const syncedRef = useRef({});
  const firstPullRef = useRef(true);
  const apiReadyRef = useRef(false);
  const hydratedRef = useRef(false);

  const serialize = (name) => JSON.stringify(stateRef.current[name]);

  const handleFailure = useCallback((res) => {
    if (res.isPhpUnavailable) {
      apiReadyRef.current = false;
      setStatus('local');
      return true;
    }
    if (res.locked || res.httpStatus === 401) {
      apiReadyRef.current = false;
      setStatus('locked');
      setPinOpen(true);
      return true;
    }
    if (res.serverError || !res.ok) {
      setStatus('error');
      setErrorMessage(res.error || `Server error ${res.httpStatus || ''} (cek PHP / config.php)`);
      return true;
    }
    return false;
  }, []);

  const pushDirty = useCallback(
    async (all = false) => {
      const pendingSaved = readPendingSections();
      const names = Array.from(
        new Set([
          ...pendingSaved,
          ...SECTIONS.filter((n) => all || serialize(n) !== syncedRef.current[n]),
        ])
      );
      if (!names.length) return true;

      // Jika sedang offline di sawah, simpan ke antrean lokal agar otomatis tersinkron saat sinyal kembali
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const queued = writePendingSections(names);
        setPendingCount(queued.length);
        setStatus('offline');
        return false;
      }

      const sections = {};
      const strings = {};
      names.forEach((n) => {
        sections[n] = stateRef.current[n];
        strings[n] = serialize(n);
      });

      try {
        setStatus('saving');
        const res = await fetchApi(
          API_URL,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ deviceId: deviceIdRef.current, sections }),
          },
          pinRef.current
        );
        if (handleFailure(res)) return false;
        names.forEach((n) => {
          syncedRef.current[n] = strings[n];
          if (res.versions?.[n]) knownRef.current[n] = res.versions[n];
        });
        writePendingSections([]);
        setPendingCount(0);
        setLastSyncedAt(new Date());
        setStatus('synced');
        setErrorMessage(null);
        return true;
      } catch (err) {
        const queued = writePendingSections(names);
        setPendingCount(queued.length);
        setStatus(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error');
        setErrorMessage(err?.message || 'Koneksi MySQL terputus — tersimpan di antrean offline');
        return false;
      }
    },
    [handleFailure]
  );

  const pull = useCallback(async () => {
    try {
      const res = await fetchApi(API_URL, {}, pinRef.current);
      if (handleFailure(res)) {
        hydratedRef.current = true;
        return;
      }

      apiReadyRef.current = true;
      setPinOpen(false);

      if (res.empty) {
        hydratedRef.current = true;
        firstPullRef.current = false;
        await pushDirty(true);
        return;
      }

      const pendingSet = new Set(readPendingSections());
      const versions = res.versions || {};
      SECTIONS.forEach((name) => {
        const remoteV = versions[name] || 0;
        const known = knownRef.current[name] || 0;
        const remoteData = res.data?.[name];
        if (remoteV <= known || !isApplicable(name, remoteData)) return;

        const localDirty = pendingSet.has(name) || (!firstPullRef.current && serialize(name) !== syncedRef.current[name]);
        if (localDirty) {
          // Edit lokal / antrean offline belum terkirim -> menang, akan dikirim ulang
          knownRef.current[name] = remoteV;
          return;
        }
        const normalized = normalizers[name](remoteData);
        settersRef.current[name](normalized);
        syncedRef.current[name] = JSON.stringify(normalized);
        knownRef.current[name] = remoteV;
      });

      firstPullRef.current = false;
      hydratedRef.current = true;
      if (pendingSet.size > 0) {
        await pushDirty(false);
        return;
      }
      setLastSyncedAt(new Date());
      setStatus('synced');
      setErrorMessage(null);
    } catch (err) {
      apiReadyRef.current = false;
      hydratedRef.current = true;
      setStatus(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'local');
      setErrorMessage(err?.message || null);
    }
  }, [handleFailure, pushDirty]);

  useEffect(() => {
    pull();
  }, [pull]);

  // Dengarkan sinyal kembali online -> langsung flush antrean offline ke MySQL!
  useEffect(() => {
    const onOnline = () => {
      if (apiReadyRef.current) {
        pushDirty(false).then(() => pull());
      } else {
        pull();
      }
    };
    const onOffline = () => {
      setStatus('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [pull, pushDirty]);

  // Debounced auto-push untuk bagian yang berubah (termasuk offline queue)
  useEffect(() => {
    if (!hydratedRef.current) return undefined;
    const dirtyNames = SECTIONS.filter((n) => serialize(n) !== syncedRef.current[n]);
    if (!dirtyNames.length) return undefined;
    if (!apiReadyRef.current || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      const queued = writePendingSections([...readPendingSections(), ...dirtyNames]);
      setPendingCount(queued.length);
      setStatus('offline');
      return undefined;
    }
    const timer = setTimeout(() => pushDirty(false), 650);
    return () => clearTimeout(timer);
  }, [state.settings, state.sawahData, state.transactions, state.debts, state.goals, state.plannerData, pushDirty]);

  // Polling ringan tiap 8 detik
  useEffect(() => {
    const timer = setInterval(async () => {
      if (!apiReadyRef.current || document.visibilityState !== 'visible') return;
      try {
        const ver = await fetchApi(`${API_URL}?action=version`, {}, pinRef.current);
        if (!ver.ok || !ver.versions) return;
        const newer = SECTIONS.some((n) => (ver.versions[n] || 0) > (knownRef.current[n] || 0));
        if (newer) pull();
      } catch {
        // abaikan, coba lagi di siklus berikutnya
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [pull]);

  const syncNow = useCallback(async () => {
    if (!apiReadyRef.current) {
      setStatus('connecting');
      await pull();
      return;
    }
    await pushDirty(false);
    await pull();
  }, [pull, pushDirty]);

  const submitPin = useCallback(
    (pin) => {
      pinRef.current = String(pin || '').trim();
      try {
        window.localStorage.setItem(PIN_KEY, pinRef.current);
      } catch {
        // abaikan
      }
      setStatus('connecting');
      return pull();
    },
    [pull]
  );

  return {
    status,
    pendingCount,
    errorMessage,
    lastSyncedAt,
    syncNow,
    submitPin,
    pinOpen,
    openPin: () => setPinOpen(true),
    closePin: () => setPinOpen(false),
  };
}
