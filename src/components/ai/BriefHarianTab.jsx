import React from 'react';
import { RefreshCw } from 'lucide-react';
import { getOffsetIsoDate } from '../../utils/format';

export default function BriefHarianTab({ briefing, loading, isNightTheme, onRefresh }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="bento-inset p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <span
            className="text-[10px] uppercase tracking-wider font-bold px-1.5 py-0.5 rounded inline-block"
            style={{ backgroundColor: 'var(--glow-primary)', color: 'var(--accent-primary)' }}
          >
            Briefing Harian Terpisah
          </span>
          <p className="text-xs font-semibold mt-1" style={{ color: 'var(--text-primary)' }}>
            {briefing?.briefing?.headline || 'Ringkasan harian sawah, keuangan, tugas & fokus.'}
          </p>
          {briefing?.generatedAt && (
            <p className="text-[10px] font-mono-num mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Tanggal: {briefing.date || getOffsetIsoDate(0)}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-50 shrink-0"
          style={{ borderColor: 'var(--accent-primary)', backgroundColor: 'var(--bg-card)', color: 'var(--accent-primary)' }}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Membuat...' : 'Perbarui Brief'}
        </button>
      </div>

      {briefing?.briefing ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {(briefing.briefing.items || []).map((item, idx) => {
            const areaColor = isNightTheme
              ? 'var(--accent-primary)'
              : item.area === 'Sawah'
                ? 'var(--accent-sawah)'
                : item.area === 'Keuangan'
                  ? 'var(--accent-primary)'
                  : item.area === 'Tugas'
                    ? 'var(--accent-weather)'
                    : item.area === 'Fokus'
                      ? 'var(--accent-music)'
                      : 'var(--accent-sawah)';
            return (
              <div key={idx} className="bento-inset p-3 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded"
                    style={{ backgroundColor: 'var(--bg-card)', color: areaColor }}
                  >
                    {item.area}
                  </span>
                  {item.priority === 'high' && (
                    <span className="text-[9px] uppercase font-bold" style={{ color: 'var(--accent-danger)' }}>
                      Penting
                    </span>
                  )}
                </div>
                <p className="text-xs font-semibold">{item.title}</p>
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {item.tip}
                </p>
              </div>
            );
          })}
          {briefing.briefing.quote && (
            <div className="bento-inset p-3 flex flex-col justify-between gap-1.5 border sm:col-span-2" style={{ borderColor: 'var(--border-strong)' }}>
              <span
                className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded w-fit"
                style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent-primary)' }}
              >
                Quote Hari Ini
              </span>
              <p className="text-xs italic leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                &ldquo;{briefing.briefing.quote}&rdquo;
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="bento-inset p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          {loading ? 'Sedang menyusun brief harian...' : 'Belum ada brief harian hari ini. Klik "Perbarui Brief".'}
        </div>
      )}
    </div>
  );
}
