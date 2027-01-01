import React from 'react';
import { formatRupiah } from '../../utils/format';

export default function RabCashflowBar({ visibleExpenses = [], rentCost = 0 }) {
  const phaseBuckets = [
    { id: 'prep', label: 'Persiapan · 0 HST', cats: ['sewa', 'traktor', 'bibit'], amount: rentCost, color: 'var(--accent-rent)' },
    { id: 'fert', label: 'Pupuk · 10–25 HST', cats: ['pupuk', 'upah'], amount: 0, color: 'var(--accent-sawah)' },
    { id: 'care', label: 'Rawat · 35–60 HST', cats: ['obat', 'irigasi'], amount: 0, color: 'var(--accent-weather)' },
    { id: 'harv', label: 'Panen · 100+ HST', cats: ['panen'], amount: 0, color: 'var(--accent-primary)' },
  ];
  visibleExpenses.forEach((e) => {
    const cat = String(e.category || '').toLowerCase();
    const amt = Number(e.amount) || 0;
    const found = phaseBuckets.find((b) => b.cats.includes(cat));
    if (found) found.amount += amt;
    else phaseBuckets[2].amount += amt;
  });
  const totalPhase = Math.max(1, phaseBuckets.reduce((s, b) => s + b.amount, 0));

  return (
    <div className="bento-inset p-3 flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold">Arus Kas Musiman (Timeline per Fase HST)</span>
        <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
          Kapan modal besar cair
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {phaseBuckets.map((b) => {
          const pct = Math.round((b.amount / totalPhase) * 100);
          return (
            <div key={b.id} className="bento-card p-2 flex flex-col gap-1">
              <span className="text-[9px] font-semibold truncate" style={{ color: b.color }}>{b.label}</span>
              <span className="font-mono-num text-[11px] font-bold">{formatRupiah(b.amount, true)}</span>
              <div className="w-full h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--slider-track)' }}>
                <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: b.color }} />
              </div>
              <span className="text-[9px] font-mono-num" style={{ color: 'var(--text-muted)' }}>{pct}% dari RAB</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
