import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  X,
  CloudRain,
  RefreshCw,
  Download,
  Droplets,
  Wind,
  Thermometer,
  CalendarDays,
} from 'lucide-react';
import { describeWmoCode } from '../hooks/useDualWeather';
import { formatNumber, downloadCsv } from '../utils/format';

const LOG_CACHE_PREFIX = 'deskboard_v1_weather_log_90d_';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 jam

function formatShortIsoDate(iso) {
  if (!iso) return '-';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const m = months[Number(parts[1]) - 1] || parts[1];
  return `${parts[2]} ${m}`;
}

export default function WeatherLogModal({ open, onClose, locations = [], isNightTheme }) {
  const defaultIdx = locations.length > 1 ? 1 : 0; // default ke lokasi sawah
  const [locIdx, setLocIdx] = useState(defaultIdx);
  const [filter, setFilter] = useState('all'); // 'all' | 'rain' | 'heavy' | 'dry'
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastFetched, setLastFetched] = useState('');

  const activeLoc = locations[locIdx] || locations[0];

  const loadLog = useCallback(
    async (force = false) => {
      if (!activeLoc || !Number.isFinite(Number(activeLoc.lat)) || !Number.isFinite(Number(activeLoc.lon))) {
        return;
      }
      const lat = Number(activeLoc.lat);
      const lon = Number(activeLoc.lon);
      const cacheKey = `${LOG_CACHE_PREFIX}${lat.toFixed(3)}_${lon.toFixed(3)}`;

      if (!force) {
        try {
          const cached = JSON.parse(window.localStorage.getItem(cacheKey) || 'null');
          if (cached && Array.isArray(cached.rows) && Date.now() - (cached.ts || 0) < CACHE_TTL_MS) {
            setRows(cached.rows);
            setLastFetched(cached.fetchedAt || '');
            setError('');
            return;
          }
        } catch {
          // ignore cache error
        }
      }

      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          latitude: String(lat),
          longitude: String(lon),
          daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max',
          timezone: 'Asia/Jakarta',
          past_days: '90',
          forecast_days: '1',
        });
        const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const times = data.daily?.time || [];
        const parsed = times
          .map((date, i) => ({
            date,
            code: data.daily?.weather_code?.[i] ?? 0,
            tempMax: Math.round((data.daily?.temperature_2m_max?.[i] ?? 0) * 10) / 10,
            tempMin: Math.round((data.daily?.temperature_2m_min?.[i] ?? 0) * 10) / 10,
            rainMm: Math.round((data.daily?.precipitation_sum?.[i] ?? 0) * 10) / 10,
            rainProb: Math.round(data.daily?.precipitation_probability_max?.[i] ?? 0),
            windMax: Math.round((data.daily?.wind_speed_10m_max?.[i] ?? 0) * 10) / 10,
          }))
          .slice(-90)
          .reverse(); // terbaru di atas

        const fetchedAt = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        setRows(parsed);
        setLastFetched(fetchedAt);
        try {
          window.localStorage.setItem(cacheKey, JSON.stringify({ rows: parsed, ts: Date.now(), fetchedAt }));
        } catch {
          // ignore quota errors
        }
      } catch (err) {
        setError(err?.message || 'Gagal memuat riwayat cuaca 3 bulan dari Open-Meteo.');
      } finally {
        setLoading(false);
      }
    },
    [activeLoc]
  );

  useEffect(() => {
    if (open) {
      loadLog(false);
    }
  }, [open, loadLog]);

  const stats = useMemo(() => {
    const totalDays = rows.length;
    if (!totalDays) {
      return { totalDays: 0, rainyDays: 0, heavyDays: 0, totalRain: 0, avgMin: 0, avgMax: 0, maxWind: 0, sprayRiskDays: 0 };
    }
    let rainyDays = 0;
    let heavyDays = 0;
    let totalRain = 0;
    let sumMin = 0;
    let sumMax = 0;
    let maxWind = 0;
    let sprayRiskDays = 0;
    rows.forEach((r) => {
      if (r.rainMm >= 1) rainyDays += 1;
      if (r.rainMm >= 10) heavyDays += 1;
      totalRain += r.rainMm;
      sumMin += r.tempMin;
      sumMax += r.tempMax;
      if (r.windMax > maxWind) maxWind = r.windMax;
      if (r.windMax >= 15 || r.rainMm >= 10) sprayRiskDays += 1;
    });
    return {
      totalDays,
      rainyDays,
      heavyDays,
      totalRain,
      avgMin: sumMin / totalDays,
      avgMax: sumMax / totalDays,
      maxWind,
      sprayRiskDays,
    };
  }, [rows]);

  const chartRows = useMemo(() => [...rows].reverse(), [rows]); // kronologis kiri → kanan
  const maxRainBar = useMemo(() => Math.max(10, ...rows.map((r) => r.rainMm || 0)), [rows]);

  const filteredRows = useMemo(() => {
    if (filter === 'rain') return rows.filter((r) => r.rainMm >= 1);
    if (filter === 'heavy') return rows.filter((r) => r.rainMm >= 10);
    if (filter === 'dry') return rows.filter((r) => r.rainMm < 1);
    return rows;
  }, [rows, filter]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bento-card w-full max-w-2xl p-5 flex flex-col gap-3.5 max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4" style={{ color: 'var(--accent-weather)' }} />
            <div>
              <h3 className="font-display text-base font-semibold">Log Cuaca 3 Bulan Terakhir</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Riwayat 90 hari Open-Meteo (khusus data pendukung sawah{lastFetched ? ` · Update ${lastFetched}` : ''})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const csvRows = rows.map((r) => [
                  r.date,
                  activeLoc?.name || '',
                  describeWmoCode(r.code).label,
                  r.tempMin,
                  r.tempMax,
                  r.rainMm,
                  r.rainProb,
                  r.windMax,
                ]);
                downloadCsv(
                  `log-cuaca-90h-${String(activeLoc?.name || 'lokasi').toLowerCase().replace(/\s+/g, '-')}.csv`,
                  ['Tanggal', 'Lokasi', 'Kondisi', 'Suhu Min (C)', 'Suhu Maks (C)', 'Curah Hujan (mm)', 'Peluang Hujan (%)', 'Angin Maks (km/j)'],
                  csvRows
                );
              }}
              disabled={!rows.length}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer disabled:opacity-50"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-inset)' }}
              title="Unduh riwayat 90 hari ke CSV/Excel"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => loadLog(true)}
              disabled={loading}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer disabled:opacity-50"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-inset)' }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Location Switcher */}
        {locations.length > 1 && (
          <div className="flex items-center gap-1.5">
            {locations.map((loc, idx) => (
              <button
                key={loc.id || idx}
                type="button"
                onClick={() => setLocIdx(idx)}
                className="px-3 py-1 rounded-lg text-xs font-medium border cursor-pointer transition"
                style={
                  locIdx === idx
                    ? { backgroundColor: 'var(--bg-card-elevated)', borderColor: idx === 1 ? 'var(--accent-sawah)' : 'var(--accent-weather)', color: 'var(--text-primary)' }
                    : { backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                }
              >
                {loc.name} <span className="text-[10px] opacity-70">({loc.role})</span>
              </button>
            ))}
          </div>
        )}

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="bento-inset p-2.5">
            <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Hari Hujan (≥1 mm)</span>
            <span className="font-mono-num text-sm font-bold" style={{ color: 'var(--accent-weather)' }}>
              {stats.rainyDays}/{stats.totalDays} hari
            </span>
            <span className="text-[10px] font-mono-num block" style={{ color: 'var(--text-muted)' }}>
              {stats.heavyDays} hari lebat (≥10 mm)
            </span>
          </div>
          <div className="bento-inset p-2.5">
            <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Total Curah Hujan</span>
            <span className="font-mono-num text-sm font-bold" style={{ color: 'var(--accent-sawah)' }}>
              {formatNumber(stats.totalRain, 1)} mm
            </span>
            <span className="text-[10px] font-mono-num block" style={{ color: 'var(--text-muted)' }}>
              90 hari terakhir
            </span>
          </div>
          <div className="bento-inset p-2.5">
            <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Rata-rata Suhu</span>
            <span className="font-mono-num text-sm font-bold inline-flex items-center gap-1">
              <Thermometer className="w-3.5 h-3.5 opacity-60" />
              {formatNumber(stats.avgMin, 0)}°–{formatNumber(stats.avgMax, 0)}°C
            </span>
            <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>
              Min–Maks harian
            </span>
          </div>
          <div className="bento-inset p-2.5">
            <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Angin Tertinggi</span>
            <span className="font-mono-num text-sm font-bold inline-flex items-center gap-1" style={{ color: stats.maxWind >= 15 ? 'var(--accent-danger)' : 'var(--text-primary)' }}>
              <Wind className="w-3.5 h-3.5 opacity-60" />
              {formatNumber(stats.maxWind, 1)} km/j
            </span>
            <span className="text-[10px] font-mono-num block" style={{ color: 'var(--text-muted)' }}>
              {stats.sprayRiskDays} hari rawan semprot
            </span>
          </div>
        </div>

        {/* Mini 90-Day Rainfall Bar Chart */}
        {chartRows.length > 0 && (
          <div className="bento-inset p-3">
            <div className="flex items-center justify-between text-[10px] mb-1.5" style={{ color: 'var(--text-muted)' }}>
              <span>Grafik Curah Hujan 90 Hari ({formatShortIsoDate(chartRows[0]?.date)} – {formatShortIsoDate(chartRows[chartRows.length - 1]?.date)})</span>
              <span className="font-mono-num">Maks {formatNumber(maxRainBar, 1)} mm</span>
            </div>
            <div className="h-14 flex items-end gap-[1px] w-full overflow-hidden rounded" style={{ backgroundColor: 'var(--slider-track)' }}>
              {chartRows.map((r) => {
                const hPct = r.rainMm > 0 ? Math.max(8, Math.round((r.rainMm / maxRainBar) * 100)) : 2;
                const barColor =
                  r.rainMm >= 10
                    ? 'var(--accent-danger)'
                    : r.rainMm >= 1
                      ? isNightTheme ? 'var(--accent-primary)' : 'var(--accent-weather)'
                      : 'var(--border-subtle)';
                return (
                  <div
                    key={r.date}
                    title={`${r.date}: ${r.rainMm} mm · ${r.tempMin}°-${r.tempMax}°C · Angin ${r.windMax} km/j`}
                    className="flex-1 min-w-[1px] rounded-t-sm"
                    style={{ height: `${hPct}%`, backgroundColor: barColor }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Filter Pills */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'all', label: `Semua (${rows.length})` },
              { id: 'rain', label: `Hujan (${stats.rainyDays})` },
              { id: 'heavy', label: `Lebat ≥10mm (${stats.heavyDays})` },
              { id: 'dry', label: `Kering (${stats.totalDays - stats.rainyDays})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer"
                style={
                  filter === f.id
                    ? { backgroundColor: 'var(--bg-card-elevated)', borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }
                    : { backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                }
              >
                {f.label}
              </button>
            ))}
          </div>
          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            Otomatis simpan 90 hari terakhir saja
          </span>
        </div>

        {/* Daily List */}
        <div className="flex-1 overflow-y-auto slim-scroll pr-1 flex flex-col gap-1.5 min-h-[160px]">
          {loading ? (
            <p className="text-xs text-center py-8" style={{ color: 'var(--text-muted)' }}>
              Memuat log cuaca 90 hari terakhir...
            </p>
          ) : error ? (
            <p className="text-xs text-center py-8" style={{ color: 'var(--accent-danger)' }}>
              {error}
            </p>
          ) : filteredRows.length === 0 ? (
            <p className="text-xs text-center py-8" style={{ color: 'var(--text-muted)' }}>
              Tidak ada data untuk filter ini.
            </p>
          ) : (
            filteredRows.map((r) => {
              const info = describeWmoCode(r.code);
              const isHeavy = r.rainMm >= 10;
              const isRain = r.rainMm >= 1;
              return (
                <div
                  key={r.date}
                  className="bento-inset px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono-num text-[11px] font-semibold w-14 shrink-0" style={{ color: 'var(--text-secondary)' }}>
                      {formatShortIsoDate(r.date)}
                    </span>
                    <div className="min-w-0">
                      <span className="font-medium truncate block">{info.label}</span>
                      <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                        {r.tempMin}°–{r.tempMax}°C · Angin {r.windMax} km/j
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono-num">
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: isHeavy ? 'var(--accent-danger)' : isRain ? 'var(--accent-weather)' : 'var(--border-subtle)',
                        color: isHeavy ? 'var(--accent-danger)' : isRain ? 'var(--accent-weather)' : 'var(--text-muted)',
                      }}
                    >
                      {isRain ? <CloudRain className="w-3 h-3" /> : <Droplets className="w-3 h-3 opacity-60" />}
                      {formatNumber(r.rainMm, 1)} mm
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
