import { useState, useEffect, useMemo } from 'react';
import { DEFAULT_WEATHER_LOCATIONS } from '../data/defaultData';

const CACHE_KEY = 'deskboard_v1_prayer_cache';

const PRAYER_LIST = [
  { key: 'Fajr', label: 'Subuh' },
  { key: 'Dhuhr', label: 'Dzuhur' },
  { key: 'Asr', label: 'Ashar' },
  { key: 'Maghrib', label: 'Maghrib' },
  { key: 'Isha', label: 'Isya' },
];

function cleanTime(str) {
  return String(str || '').replace(/\s*\(.+\)$/, '').slice(0, 5);
}

function toMinutes(hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function getNextPrayer(timings, now = new Date()) {
  if (!timings) return null;
  const nowMin = now.getHours() * 60 + now.getMinutes();

  for (const item of PRAYER_LIST) {
    const t = cleanTime(timings[item.key]);
    const mins = toMinutes(t);
    if (mins > nowMin) {
      return {
        ...item,
        time: t,
        diffMin: mins - nowMin,
      };
    }
  }

  // Setelah Isya -> Subuh besok
  const fajr = cleanTime(timings.Fajr);
  const diffMin = 24 * 60 - nowMin + toMinutes(fajr);
  return {
    key: 'Fajr',
    label: 'Subuh',
    time: fajr,
    diffMin,
    tomorrow: true,
  };
}

export function formatCountdown(diffMin) {
  if (diffMin == null) return '';
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  if (h <= 0) return `${m} mnt lagi`;
  if (m === 0) return `${h} jam lagi`;
  return `${h}j ${m}m lagi`;
}

export function usePrayerTimes(primaryLocation) {
  const loc = primaryLocation || DEFAULT_WEATHER_LOCATIONS[0];
  const lat = Number.isFinite(Number(loc?.lat)) ? Number(loc.lat) : -6.9766;
  const lon = Number.isFinite(Number(loc?.lon)) ? Number(loc.lon) : 108.4831;
  const todayKey = new Date().toISOString().slice(0, 10);
  const sig = `${todayKey}|${lat.toFixed(3)},${lon.toFixed(3)}`;

  const [timings, setTimings] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(CACHE_KEY) || 'null');
      if (saved && saved.sig === sig && saved.timings) return saved.timings;
    } catch {
      // ignore
    }
    return null;
  });

  useEffect(() => {
    let cancelled = false;
    try {
      const saved = JSON.parse(window.localStorage.getItem(CACHE_KEY) || 'null');
      if (saved && saved.sig === sig && saved.timings) {
        setTimings(saved.timings);
        return undefined;
      }
    } catch {
      // ignore
    }

    // Method 20 = Kemenag RI
    const url = `https://api.aladhan.com/v1/timings?latitude=${lat}&longitude=${lon}&method=20`;
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled || !json?.data?.timings) return;
        const t = json.data.timings;
        setTimings(t);
        try {
          window.localStorage.setItem(CACHE_KEY, JSON.stringify({ sig, timings: t }));
        } catch {
          // ignore
        }
      })
      .catch(() => {
        // offline fallback
      });

    return () => {
      cancelled = true;
    };
  }, [sig, lat, lon]);

  const schedule = useMemo(() => {
    if (!timings) return [];
    return PRAYER_LIST.map((p) => ({
      ...p,
      time: cleanTime(timings[p.key]),
    }));
  }, [timings]);

  return {
    timings,
    schedule,
    locationName: loc?.name || 'Kuningan',
  };
}
