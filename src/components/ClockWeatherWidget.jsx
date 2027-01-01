import React, { useState, useEffect, Suspense, lazy } from 'react';
import {
  Sun,
  Moon,
  Cloud,
  CloudSun,
  CloudRain,
  CloudDrizzle,
  CloudLightning,
  CloudFog,
  Droplets,
  Wind,
  RefreshCw,
  MapPin,
  X,
  Thermometer,
  ChevronRight,
  CalendarDays,
} from 'lucide-react';
import { formatIndonesianDate, getSprayWindowStatus } from '../utils/format';
import { describeWmoCode } from '../hooks/useDualWeather';
import { usePrayerTimes, getNextPrayer, formatCountdown } from '../hooks/usePrayerTimes';
const WeatherLogModal = lazy(() => import('./WeatherLogModal'));

function WeatherIcon({ icon, isDay, isNightTheme, className = 'w-5 h-5' }) {
  const colorClass = isNightTheme
    ? ''
    : icon === 'sun'
      ? 'text-amber-400'
      : icon === 'rain' || icon === 'drizzle' || icon === 'storm'
        ? 'text-sky-400'
        : 'text-slate-300';
  const style = isNightTheme ? { color: 'var(--accent-primary)' } : undefined;

  if (icon === 'sun') {
    return isDay === false
      ? <Moon className={`${className} ${colorClass}`} style={style} />
      : <Sun className={`${className} ${colorClass}`} style={style} />;
  }
  if (icon === 'partly-cloudy') return <CloudSun className={`${className} ${colorClass}`} style={style} />;
  if (icon === 'drizzle') return <CloudDrizzle className={`${className} ${colorClass}`} style={style} />;
  if (icon === 'rain') return <CloudRain className={`${className} ${colorClass}`} style={style} />;
  if (icon === 'storm') return <CloudLightning className={`${className} ${colorClass}`} style={style} />;
  if (icon === 'fog') return <CloudFog className={`${className} ${colorClass}`} style={style} />;
  return <Cloud className={`${className} ${colorClass}`} style={style} />;
}

export default React.memo(function ClockWeatherWidget({
  settings,
  weather,
  isNightTheme,
  compact = false,
  onOpenStandby,
  onOpenSettings,
}) {
  const [now, setNow] = useState(() => new Date());
  const [weatherModalOpen, setWeatherModalOpen] = useState(false);
  const [weatherLogOpen, setWeatherLogOpen] = useState(false);
  const [prayerModalOpen, setPrayerModalOpen] = useState(false);

  const prayer = usePrayerTimes(settings.weatherLocations?.[0]);
  const nextPrayer = getNextPrayer(prayer.timings, now);

  useEffect(() => {
    const intervalMs = settings.showSeconds ? 1000 : 15000;
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [settings.showSeconds]);

  const rawHours = now.getHours();
  const displayHours = settings.clock24h ? rawHours : rawHours % 12 || 12;
  const hh = String(displayHours).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const ampm = settings.clock24h ? '' : rawHours >= 12 ? 'PM' : 'AM';
  const secProgress = (now.getSeconds() / 59) * 100;
  const colonDim = settings.showSeconds && now.getSeconds() % 2 === 1;

  return (
    <section
      className={`bento-card flex flex-col justify-start h-full relative overflow-hidden ${
        compact ? 'p-2.5 sm:p-3 gap-2' : 'p-4 gap-2.5'
      }`}
    >
      {/* Lightweight radial glow (no expensive GPU blur filter) */}
      <div
        className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full"
        style={{
          background: 'radial-gradient(circle, var(--glow-primary) 0%, transparent 70%)',
        }}
      />

      {/* Top Date + StandBy */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="inline-block w-2 h-2 rounded-full"
            style={{ backgroundColor: isNightTheme ? 'var(--accent-primary)' : '#34d399' }}
          />
          <span
            className="text-xs uppercase tracking-[0.18em] font-semibold"
            style={{ color: 'var(--text-secondary)' }}
          >
            {formatIndonesianDate(now)}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenStandby}
          title="Mode Jam Layar Penuh (StandBy)"
          className="text-[11px] px-2.5 py-1 rounded-lg border transition hover:opacity-100 opacity-75 cursor-pointer"
          style={{
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
            backgroundColor: 'var(--bg-inset)',
          }}
        >
          StandBy
        </button>
      </div>

      {/* Proportional Digital Clock */}
      <div className="my-auto py-1">
        <div
          className="font-mono-num font-bold tracking-tight leading-none flex items-baseline select-none"
          style={{
            color: 'var(--accent-clock)',
            fontSize: compact ? 'clamp(2rem, 3.1vw, 2.85rem)' : 'clamp(2.35rem, 3.6vw, 3.45rem)',
          }}
        >
          <span>{hh}</span>
          <span className="mx-0.5" style={{ opacity: colonDim ? 0.35 : 0.85 }}>:</span>
          <span>{mm}</span>
          {settings.showSeconds && (
            <span
              className="font-mono-num font-medium ml-2 opacity-55"
              style={{ fontSize: 'clamp(1rem, 1.4vw, 1.35rem)' }}
            >
              {ss}
            </span>
          )}
          {ampm && (
            <span
              className="text-xs font-semibold ml-1.5 tracking-widest opacity-65"
              style={{ color: 'var(--text-secondary)' }}
            >
              {ampm}
            </span>
          )}
        </div>

        {/* Hairline seconds sweep bar */}
        <div
          className="w-full h-[2px] rounded-full overflow-hidden mt-2.5"
          style={{ backgroundColor: 'var(--border-subtle)' }}
        >
          <div
            className="h-full transition-all duration-300 ease-linear"
            style={{
              width: `${secProgress}%`,
              backgroundColor: 'var(--accent-primary)',
            }}
          />
        </div>

        {/* Compact Next Prayer Time Strip (Click for 5-Time Popup) */}
        {nextPrayer && (
          <button
            type="button"
            onClick={() => setPrayerModalOpen(true)}
            className="mt-2 inline-flex items-center justify-between w-full text-[11px] px-2.5 py-1 rounded-lg border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            title="Klik untuk lihat jadwal sholat 5 waktu (Kemenag RI)"
          >
            <span className="inline-flex items-center gap-1.5">
              <Moon className="w-3 h-3" style={{ color: 'var(--accent-primary)' }} />
              <strong style={{ color: 'var(--text-primary)' }}>{nextPrayer.label}</strong>
              <span className="font-mono-num">{nextPrayer.time}</span>
            </span>
            <span className="font-mono-num text-[10px]" style={{ color: 'var(--accent-primary)' }}>
              {formatCountdown(nextPrayer.diffMin)}
            </span>
          </button>
        )}
      </div>

      {/* Compact Dual-Location Weather Pills (Click for Hourly Popup) */}
      <div className="grid grid-cols-2 gap-2.5">
        {weather.locations.map((loc, idx) => {
          const info = describeWmoCode(loc.weatherCode);
          const hasData = typeof loc.temp === 'number';
          const highRainRisk = (loc.rainChance ?? 0) >= 40;
          const isSawahLoc = idx === 1;

          return (
            <button
              key={loc.id}
              type="button"
              onClick={() => setWeatherModalOpen(true)}
              className="bento-inset px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition hover:border-[var(--border-strong)] cursor-pointer group"
              title="Klik untuk lihat prakiraan cuaca detail per jam"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <MapPin
                    className="w-3 h-3 shrink-0"
                    style={{ color: isSawahLoc ? 'var(--accent-sawah)' : 'var(--accent-weather)' }}
                  />
                  <span className="text-xs font-semibold truncate">{loc.name}</span>
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="font-mono-num text-xl font-bold leading-none">
                    {hasData ? `${loc.temp}°` : '--'}
                  </span>
                  <span
                    className="inline-flex items-center gap-0.5 text-[10px] font-mono-num font-semibold px-1.5 py-0.5 rounded border"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: highRainRisk ? 'var(--accent-weather)' : 'var(--border-subtle)',
                      color: highRainRisk ? 'var(--accent-weather)' : 'var(--text-secondary)',
                    }}
                  >
                    <Droplets className="w-2.5 h-2.5" />
                    {hasData ? `${loc.rainChance}%` : '-'}
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1 shrink-0">
                {hasData ? (
                  <WeatherIcon icon={info.icon} isDay={loc.isDay} isNightTheme={isNightTheme} className="w-5 h-5" />
                ) : (
                  <Cloud className="w-5 h-5 opacity-40" />
                )}
                <span className="text-[10px] inline-flex items-center gap-0.5" style={{ color: 'var(--text-muted)' }}>
                  {hasData ? info.label.split(' ')[0] : 'Muat'}
                  <ChevronRight className="w-2.5 h-2.5 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Indikator Aman Semprot Real-Time (Cuaca Sawah + Jam Stomata) */}
      {(() => {
        const sawahLoc = weather.locations?.[1] || weather.locations?.[0];
        const spray = getSprayWindowStatus(sawahLoc, now);
        const color =
          spray.status === 'safe'
            ? 'var(--accent-sawah)'
            : spray.status === 'avoid'
              ? 'var(--accent-danger)'
              : 'var(--accent-primary)';
        return (
          <div
            className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg border text-[10px]"
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-subtle)',
            }}
            title={spray.detail}
          >
            <span className="font-semibold truncate" style={{ color }}>
              {spray.status === 'safe' ? '✅' : spray.status === 'avoid' ? '⛔' : '⏳'} {spray.label}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono-num" style={{ color: 'var(--text-muted)' }}>
                {sawahLoc?.name || 'Sawah'}
              </span>
              <button
                type="button"
                onClick={() => setWeatherLogOpen(true)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer hover:border-[var(--accent-weather)] transition"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)', color: 'var(--accent-weather)' }}
                title="Lihat log cuaca 3 bulan terakhir (90 hari)"
              >
                <CalendarDays className="w-2.5 h-2.5" />
                Log 3 Bln
              </button>
            </div>
          </div>
        );
      })()}

      {/* Prayer Times 5-Waktu Popup Modal */}
      {prayerModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPrayerModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-sm p-5 flex flex-col gap-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold">Jadwal Sholat Hari Ini</h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {prayer.locationName} · Metode Kemenag RI
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPrayerModalOpen(false)}
                className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {prayer.schedule.map((item) => {
                const isNext = nextPrayer && nextPrayer.key === item.key && !nextPrayer.tomorrow;
                return (
                  <div
                    key={item.key}
                    className="bento-inset px-3.5 py-2.5 flex items-center justify-between border"
                    style={{
                      borderColor: isNext ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: isNext ? 'var(--glow-primary)' : 'var(--bg-inset)',
                    }}
                  >
                    <span className="text-xs font-semibold" style={{ color: isNext ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                      {item.label}
                      {isNext && <span className="text-[10px] font-normal ml-2">({formatCountdown(nextPrayer.diffMin)})</span>}
                    </span>
                    <span className="font-mono-num text-sm font-bold">{item.time}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Weather Detail Popup Modal */}
      {weatherModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setWeatherModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-2xl p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto slim-scroll"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold">Detail Cuaca Dual-Lokasi</h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Open-Meteo Live · Sinkron terakhir{' '}
                  {weather.lastSynced
                    ? weather.lastSynced.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                    : '-'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setWeatherModalOpen(false);
                    setWeatherLogOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer"
                  style={{ borderColor: 'var(--accent-weather)', backgroundColor: 'var(--bg-inset)', color: 'var(--accent-weather)' }}
                  title="Buka log riwayat cuaca 90 hari terakhir"
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  Log 3 Bln
                </button>
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setWeatherModalOpen(false);
                      onOpenSettings();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-inset)' }}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Atur Titik
                  </button>
                )}
                <button
                  type="button"
                  onClick={weather.refresh}
                  disabled={weather.loading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-inset)' }}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${weather.loading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setWeatherModalOpen(false)}
                  className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {weather.locations.map((loc, idx) => {
                const info = describeWmoCode(loc.weatherCode);
                const hasData = typeof loc.temp === 'number';
                const isSawahLoc = idx === 1;

                return (
                  <div key={loc.id} className="bento-inset p-4 flex flex-col gap-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <MapPin
                            className="w-3.5 h-3.5"
                            style={{ color: isSawahLoc ? 'var(--accent-sawah)' : 'var(--accent-weather)' }}
                          />
                          <span className="font-display text-sm font-semibold">{loc.name}</span>
                        </div>
                        <span className="text-[11px] block" style={{ color: 'var(--text-muted)' }}>
                          {loc.role} · <span className="font-mono-num">{Number(loc.lat).toFixed(4)}, {Number(loc.lon).toFixed(4)}</span>
                        </span>
                      </div>
                      {hasData && (
                        <WeatherIcon icon={info.icon} isDay={loc.isDay} isNightTheme={isNightTheme} className="w-7 h-7" />
                      )}
                    </div>

                    {hasData ? (
                      <>
                        <div className="flex items-baseline justify-between">
                          <div>
                            <span className="font-mono-num text-4xl font-bold">{loc.temp}°C</span>
                            <span className="text-xs block mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                              {info.label} · Terasa {loc.feelsLike}°C
                            </span>
                          </div>
                          <div className="text-right text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                            <div>Min {loc.tempMin}° / Maks {loc.tempMax}°</div>
                            <div className="mt-0.5" style={{ color: 'var(--accent-weather)' }}>
                              Peluang hujan maks: {loc.todayMaxRain}%
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-[11px]">
                          <div className="rounded-lg p-2 border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}>
                            <span className="text-[9px] uppercase block" style={{ color: 'var(--text-muted)' }}>Hujan Kini</span>
                            <span className="font-mono-num font-semibold inline-flex items-center gap-1">
                              <Droplets className="w-3 h-3" /> {loc.rainChance}%
                            </span>
                          </div>
                          <div className="rounded-lg p-2 border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}>
                            <span className="text-[9px] uppercase block" style={{ color: 'var(--text-muted)' }}>Lembap</span>
                            <span className="font-mono-num font-semibold inline-flex items-center gap-1">
                              <Thermometer className="w-3 h-3" /> {loc.humidity}%
                            </span>
                          </div>
                          <div className="rounded-lg p-2 border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}>
                            <span className="text-[9px] uppercase block" style={{ color: 'var(--text-muted)' }}>Angin</span>
                            <span className="font-mono-num font-semibold inline-flex items-center gap-1">
                              <Wind className="w-3 h-3" /> {loc.windSpeed} km/j
                            </span>
                          </div>
                        </div>

                        {/* Hourly Rain Forecast */}
                        {loc.nextHours?.length > 0 && (
                          <div className="pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                            <span className="text-[10px] uppercase tracking-wider block mb-2" style={{ color: 'var(--text-muted)' }}>
                              Prakiraan 6 Jam Ke Depan (Peluang Hujan &amp; Suhu)
                            </span>
                            <div className="grid grid-cols-6 gap-1.5">
                              {loc.nextHours.map((h) => (
                                <div key={h.hour} className="flex flex-col items-center gap-1">
                                  <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                                    {h.temp}°
                                  </span>
                                  <div className="w-full h-10 flex items-end justify-center rounded overflow-hidden" style={{ backgroundColor: 'var(--slider-track)' }}>
                                    <div
                                      className="w-full rounded-t transition-all"
                                      style={{
                                        height: `${Math.max(10, h.rainChance)}%`,
                                        backgroundColor:
                                          h.rainChance >= 50
                                            ? isNightTheme
                                              ? 'var(--accent-primary)'
                                              : '#38bdf8'
                                            : isNightTheme
                                              ? 'var(--text-muted)'
                                              : 'rgba(148,163,184,0.4)',
                                      }}
                                    />
                                  </div>
                                  <span className="text-[9px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                                    {h.rainChance}%
                                  </span>
                                  <span className="text-[10px] font-mono-num font-semibold">
                                    {h.hour}:00
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                        {weather.error || 'Memuat data cuaca...'}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {weatherLogOpen && (
        <Suspense fallback={null}>
          <WeatherLogModal
            open={weatherLogOpen}
            onClose={() => setWeatherLogOpen(false)}
            locations={weather.locations}
            isNightTheme={isNightTheme}
          />
        </Suspense>
      )}
    </section>
  );
});
