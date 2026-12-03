import React, { useEffect } from 'react';
import { Droplets, Sprout, X } from 'lucide-react';
import { formatIndonesianDate, calculateHST, getRicePhaseInfo } from '../utils/format';

export default function StandbyOverlay({ now, settings, weather, plots, onClose }) {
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

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center p-8 select-none cursor-pointer"
      style={{ color: '#f59e0b' }}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute top-6 right-6 p-2 rounded-full border border-amber-900/50 text-amber-600 hover:text-amber-400 transition"
        title="Tutup mode StandBy (Esc)"
      >
        <X className="w-5 h-5" />
      </button>

      <p className="text-sm sm:text-base uppercase tracking-[0.28em] text-amber-700 mb-3 font-medium">
        {formatIndonesianDate(now)}
      </p>

      <div
        className="font-mono-num font-bold tracking-tight leading-none flex items-baseline text-amber-400"
        style={{ fontSize: 'clamp(5.5rem, 19vw, 15rem)' }}
      >
        <span>{hh}</span>
        <span className="animate-colon mx-2 text-amber-600">:</span>
        <span>{mm}</span>
        {settings.showSeconds && (
          <span
            className="ml-4 text-amber-700 font-medium"
            style={{ fontSize: 'clamp(1.8rem, 4.5vw, 3.75rem)' }}
          >
            {ss}
          </span>
        )}
      </div>

      {/* Bottom ambient strip: Dual Weather + Primary Sawah HST */}
      <div className="mt-10 flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-amber-500/80">
        {weather.locations.map((loc) => (
          <div key={loc.id} className="flex items-center gap-2.5">
            <span className="text-xs uppercase tracking-widest text-amber-700">{loc.name}</span>
            <span className="font-mono-num text-xl font-semibold text-amber-400">
              {typeof loc.temp === 'number' ? `${loc.temp}°` : '--'}
            </span>
            {typeof loc.rainChance === 'number' && (
              <span className="inline-flex items-center gap-1 text-xs font-mono-num text-amber-600">
                <Droplets className="w-3.5 h-3.5" />
                {loc.rainChance}%
              </span>
            )}
          </div>
        ))}

        {mainPlot && mainPhase && (
          <div className="flex items-center gap-2 border-l border-amber-900/50 pl-6">
            <Sprout className="w-4 h-4 text-amber-500" />
            <span className="text-xs uppercase tracking-wider text-amber-700">{mainPlot.name}</span>
            <span className="font-mono-num text-sm font-semibold text-amber-400">
              {mainHst} HST
            </span>
            <span className="text-xs text-amber-600">· {mainPhase.phase}</span>
          </div>
        )}
      </div>

      <p className="absolute bottom-6 text-[11px] tracking-[0.2em] uppercase text-amber-900">
        Ketuk layar atau tekan Esc untuk kembali ke Bento Dashboard
      </p>
    </div>
  );
}
