import React, { useState, useEffect } from 'react';
import { Droplets, Sprout, X, Moon, Sparkles } from 'lucide-react';
import { formatIndonesianDate, calculateHST, getRicePhaseInfo } from '../utils/format';
import { usePrayerTimes, getNextPrayer, formatCountdown } from '../hooks/usePrayerTimes';

const SHIFT_OFFSETS = [
  [0, 0],
  [8, -5],
  [-7, 6],
  [6, 7],
  [-9, -4],
  [4, -8],
];

function readAiHeadline() {
  try {
    const saved = JSON.parse(window.localStorage.getItem('deskboard_v1_ai_briefing') || 'null');
    return saved?.briefing?.headline || '';
  } catch {
    return '';
  }
}

export default function StandbyOverlay({ settings, weather, plots, onClose }) {
  const [now, setNow] = useState(() => new Date());
  const [shiftIdx, setShiftIdx] = useState(0);
  const [aiHeadline] = useState(readAiHeadline);

  const prayer = usePrayerTimes(settings.weatherLocations?.[0]);
  const nextPrayer = getNextPrayer(prayer.timings, now);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), settings.showSeconds ? 1000 : 15000);
    return () => clearInterval(timer);
  }, [settings.showSeconds]);

  // Subtle pixel shift every 2 minutes to protect screen from static burn-in
  useEffect(() => {
    const shiftTimer = setInterval(() => {
      setShiftIdx((i) => (i + 1) % SHIFT_OFFSETS.length);
    }, 120_000);
    return () => clearInterval(shiftTimer);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const rawHours = now.getHours();
  const displayHours = settings.clock24h ? rawHours : rawHours % 12 || 12;
  const hh = String(displayHours).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');

  const mainPlot = plots[0];
  const mainHst = mainPlot ? calculateHST(mainPlot.tanggalTanam) : null;
  const mainPhase = mainPlot ? getRicePhaseInfo(mainHst, mainPlot.targetPanenHST) : null;
  const [dx, dy] = SHIFT_OFFSETS[shiftIdx];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-8 select-none cursor-pointer"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <div
        className="flex flex-col items-center justify-center max-w-4xl w-full"
        style={{ transform: `translate3d(${dx}px, ${dy}px, 0)`, transition: 'transform 1.2s ease' }}
      >
        <button
          type="button"
          onClick={onClose}
          className="fixed top-6 right-6 p-2 rounded-full border transition opacity-70 hover:opacity-100 cursor-pointer"
          style={{
            borderColor: 'var(--border-strong)',
            backgroundColor: 'var(--bg-card)',
            color: 'var(--text-secondary)',
          }}
          title="Tutup mode StandBy (Esc)"
        >
          <X className="w-5 h-5" />
        </button>

        <p
          className="text-sm sm:text-base uppercase tracking-[0.28em] mb-3 font-medium"
          style={{ color: 'var(--text-secondary)' }}
        >
          {formatIndonesianDate(now)}
        </p>

        <div
          className="font-mono-num font-bold tracking-tight leading-none flex items-baseline"
          style={{ fontSize: 'clamp(5.2rem, 18vw, 14rem)', color: 'var(--accent-clock)' }}
        >
          <span>{hh}</span>
          <span className="mx-2" style={{ opacity: now.getSeconds() % 2 === 1 ? 0.35 : 0.75 }}>:</span>
          <span>{mm}</span>
          {settings.showSeconds && (
            <span
              className="ml-4 font-medium"
              style={{ fontSize: 'clamp(1.7rem, 4.2vw, 3.5rem)', color: 'var(--text-muted)' }}
            >
              {ss}
            </span>
          )}
        </div>

        {/* AI Priority Headline Strip */}
        {aiHeadline && (
          <div
            className="mt-6 px-4 py-2 rounded-full border max-w-2xl text-center inline-flex items-center gap-2 text-xs sm:text-sm"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span className="truncate">{aiHeadline}</span>
          </div>
        )}

        {/* Bottom ambient strip: Dual Weather + Next Prayer + Primary Sawah HST */}
        <div
          className="mt-8 px-5 py-3 rounded-2xl border flex flex-wrap items-center justify-center gap-5 sm:gap-7"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
        >
          {weather.locations.map((loc) => (
            <div key={loc.id} className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
                {loc.name}
              </span>
              <span className="font-mono-num text-lg sm:text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
                {typeof loc.temp === 'number' ? `${loc.temp}°` : '--'}
              </span>
              {typeof loc.rainChance === 'number' && (
                <span className="inline-flex items-center gap-1 text-xs font-mono-num" style={{ color: 'var(--accent-weather)' }}>
                  <Droplets className="w-3.5 h-3.5" />
                  {loc.rainChance}%
                </span>
              )}
            </div>
          ))}

          {nextPrayer && (
            <div className="flex items-center gap-2 border-l pl-5" style={{ borderColor: 'var(--border-subtle)' }}>
              <Moon className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span className="text-xs uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                {nextPrayer.label}
              </span>
              <span className="font-mono-num text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                {nextPrayer.time}
              </span>
              <span className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
                ({formatCountdown(nextPrayer.diffMin)})
              </span>
            </div>
          )}

          {mainPlot && mainPhase && (
            <div className="flex items-center gap-2 border-l pl-5" style={{ borderColor: 'var(--border-subtle)' }}>
              <Sprout className="w-4 h-4" style={{ color: 'var(--accent-sawah)' }} />
              <span className="text-xs uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                {mainPlot.name}
              </span>
              <span className="font-mono-num text-sm font-semibold" style={{ color: 'var(--accent-sawah)' }}>
                {mainHst} HST
              </span>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                · {mainPhase.phase}
              </span>
            </div>
          )}
        </div>
      </div>

      <p
        className="absolute bottom-6 text-[11px] tracking-[0.2em] uppercase"
        style={{ color: 'var(--text-muted)', opacity: 0.7 }}
      >
        Ketuk layar atau tekan Esc untuk kembali ke Bento Dashboard
      </p>
    </div>
  );
}
