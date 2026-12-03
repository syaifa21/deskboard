import { useState, useEffect, useCallback } from 'react';

export const WEATHER_LOCATIONS = [
  {
    id: 'kuningan',
    name: 'Kuningan',
    role: 'Meja Kerja',
    lat: -6.9766,
    lon: 108.4831,
  },
  {
    id: 'indramayu',
    name: 'Indramayu',
    role: 'Area Sawah',
    lat: -6.3276,
    lon: 108.3249,
  },
];

const CACHE_KEY = 'deskboard_v1_weather_cache';

export function describeWmoCode(code) {
  if (code === 0) return { label: 'Cerah', icon: 'sun' };
  if (code === 1 || code === 2) return { label: 'Cerah Berawan', icon: 'partly-cloudy' };
  if (code === 3) return { label: 'Berawan', icon: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Berkabut', icon: 'fog' };
  if ([51, 53, 55, 56, 57].includes(code)) return { label: 'Gerimis', icon: 'drizzle' };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { label: 'Hujan', icon: 'rain' };
  if ([95, 96, 99].includes(code)) return { label: 'Hujan Petir', icon: 'storm' };
  return { label: 'Berawan', icon: 'cloud' };
}

async function fetchLocationWeather(loc) {
  const params = new URLSearchParams({
    latitude: String(loc.lat),
    longitude: String(loc.lon),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,is_day',
    hourly: 'precipitation_probability,temperature_2m,weather_code',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: 'Asia/Jakarta',
    forecast_days: '2',
  });

  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();

  const currentHourIso = data.current?.time?.slice(0, 13);
  const hourlyTimes = data.hourly?.time || [];
  let startIndex = hourlyTimes.findIndex((t) => t.startsWith(currentHourIso));
  if (startIndex < 0) startIndex = 0;

  const nextHours = [];
  for (let i = startIndex; i < Math.min(startIndex + 6, hourlyTimes.length); i += 1) {
    nextHours.push({
      hour: hourlyTimes[i].slice(11, 13),
      rainChance: data.hourly?.precipitation_probability?.[i] ?? 0,
      temp: Math.round(data.hourly?.temperature_2m?.[i] ?? 0),
    });
  }

  const currentRainChance = nextHours[0]?.rainChance ?? data.daily?.precipitation_probability_max?.[0] ?? 0;

  return {
    ...loc,
    temp: Math.round(data.current?.temperature_2m ?? 0),
    feelsLike: Math.round(data.current?.apparent_temperature ?? 0),
    humidity: Math.round(data.current?.relative_humidity_2m ?? 0),
    windSpeed: Math.round(data.current?.wind_speed_10m ?? 0),
    weatherCode: data.current?.weather_code ?? 0,
    isDay: data.current?.is_day === 1,
    rainChance: currentRainChance,
    todayMaxRain: data.daily?.precipitation_probability_max?.[0] ?? currentRainChance,
    tempMin: Math.round(data.daily?.temperature_2m_min?.[0] ?? 0),
    tempMax: Math.round(data.daily?.temperature_2m_max?.[0] ?? 0),
    nextHours,
    updatedAt: new Date().toISOString(),
  };
}

export function useDualWeather() {
  const [weatherMap, setWeatherMap] = useState(() => {
    try {
      const cached = window.localStorage.getItem(CACHE_KEY);
      if (cached) return JSON.parse(cached);
    } catch {
      // ignore cache parse errors
    }
    return {};
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastSynced, setLastSynced] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.all(WEATHER_LOCATIONS.map(fetchLocationWeather));
      const nextMap = {};
      results.forEach((item) => {
        nextMap[item.id] = item;
      });
      setWeatherMap(nextMap);
      setLastSynced(new Date());
      try {
        window.localStorage.setItem(CACHE_KEY, JSON.stringify(nextMap));
      } catch {
        // ignore storage quota errors
      }
    } catch (err) {
      setError(err?.message || 'Gagal memuat cuaca Open-Meteo');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 15 * 60 * 1000); // every 15 minutes
    return () => clearInterval(timer);
  }, [refresh]);

  return {
    locations: WEATHER_LOCATIONS.map((loc) => weatherMap[loc.id] || loc),
    loading,
    error,
    lastSynced,
    refresh,
  };
}
