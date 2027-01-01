import React, { useMemo, useState, useEffect, useRef } from 'react';
import { X, Search, Sprout, Wallet, BookMarked, CheckSquare, CalendarDays, StickyNote, Target, Phone } from 'lucide-react';
import { formatRupiah } from '../utils/format';

export default function GlobalSearchModal({
  open,
  onClose,
  sawahData,
  transactions,
  debts,
  goals,
  plannerData,
  settings,
}) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const hits = [];
    const match = (...fields) => fields.some((f) => String(f || '').toLowerCase().includes(q));

    (sawahData?.expenses || []).forEach((e) => {
      if (match(e.note, e.category, e.date)) {
        hits.push({
          id: `se-${e.id}`,
          group: 'Biaya Sawah',
          icon: Sprout,
          color: 'var(--accent-sawah)',
          title: e.note || e.category,
          sub: `${e.category} · ${e.date}`,
          right: formatRupiah(e.amount),
        });
      }
    });

    (sawahData?.logs || []).forEach((l) => {
      if (match(l.product, l.dose, l.note, l.type)) {
        hits.push({
          id: `sl-${l.id}`,
          group: 'Jurnal Sawah',
          icon: Sprout,
          color: 'var(--accent-weather)',
          title: l.product || l.type,
          sub: `${l.hst} HST · ${l.date}${l.dose ? ` · ${l.dose}` : ''}`,
          right: l.type,
        });
      }
    });

    (sawahData?.kasbon || []).forEach((k) => {
      if (match(k.person, k.note, k.category)) {
        const rem = Math.max(0, (Number(k.totalAmount) || 0) - (Number(k.paidAmount) || 0));
        hits.push({
          id: `sk-${k.id}`,
          group: 'Kasbon Sawah',
          icon: BookMarked,
          color: 'var(--accent-primary)',
          title: k.person,
          sub: `${k.category}${k.note ? ` · ${k.note}` : ''}`,
          right: rem > 0 ? `Sisa ${formatRupiah(rem)}` : 'Lunas',
        });
      }
    });

    (transactions || []).forEach((t) => {
      if (match(t.note, t.pot, t.date)) {
        hits.push({
          id: `tx-${t.id}`,
          group: 'Keuangan',
          icon: Wallet,
          color: t.type === 'income' || t.type === 'transfer_in' ? 'var(--accent-sawah)' : 'var(--accent-danger)',
          title: t.note || t.pot,
          sub: `${t.pot} · ${t.date}`,
          right: `${t.type === 'income' || t.type === 'transfer_in' ? '+' : '-'}${formatRupiah(t.amount)}`,
        });
      }
    });

    (debts || []).forEach((d) => {
      if (match(d.person, d.note, d.type)) {
        const rem = Math.max(0, (Number(d.totalAmount) || 0) - (Number(d.paidAmount) || 0));
        hits.push({
          id: `db-${d.id}`,
          group: d.type === 'piutang' ? 'Piutang' : 'Utang Saya',
          icon: BookMarked,
          color: d.type === 'piutang' ? 'var(--accent-sawah)' : 'var(--accent-danger)',
          title: d.person,
          sub: `${d.note || 'Tanpa catatan'}${d.dueDate ? ` · tempo ${d.dueDate}` : ''}`,
          right: rem > 0 ? formatRupiah(rem) : 'Lunas',
        });
      }
    });

    (plannerData?.todos || []).forEach((t) => {
      if (match(t.title, t.dueDate)) {
        hits.push({
          id: `td-${t.id}`,
          group: 'To-Do',
          icon: CheckSquare,
          color: 'var(--accent-primary)',
          title: t.title,
          sub: t.done ? 'Selesai' : `Aktif${t.dueDate ? ` · ${t.dueDate}` : ''}`,
          right: t.priority,
        });
      }
    });

    (plannerData?.events || []).forEach((ev) => {
      if (match(ev.title, ev.note, ev.date)) {
        hits.push({
          id: `ev-${ev.id}`,
          group: 'Agenda',
          icon: CalendarDays,
          color: 'var(--accent-weather)',
          title: ev.title,
          sub: `${ev.date}${ev.time ? ` · ${ev.time}` : ''}`,
          right: ev.category,
        });
      }
    });

    (plannerData?.memos || []).forEach((m) => {
      if (match(m.title, m.content)) {
        hits.push({
          id: `mm-${m.id}`,
          group: 'Memo',
          icon: StickyNote,
          color: 'var(--accent-primary)',
          title: m.title,
          sub: (m.content || '').slice(0, 70),
          right: m.pinned ? 'Pinned' : '',
        });
      }
    });

    (goals || []).forEach((g) => {
      if (match(g.title, g.category)) {
        const pct = Math.round(((Number(g.current) || 0) / Math.max(1, Number(g.target) || 1)) * 100);
        hits.push({
          id: `gl-${g.id}`,
          group: 'Target',
          icon: Target,
          color: 'var(--accent-sawah)',
          title: g.title,
          sub: g.category,
          right: `${pct}%`,
        });
      }
    });

    (settings?.sawahContacts || []).forEach((c) => {
      if (match(c.name, c.role, c.phone, c.rate)) {
        hits.push({
          id: `ct-${c.id}`,
          group: 'Kontak Sawah',
          icon: Phone,
          color: 'var(--accent-sawah)',
          title: `${c.name} (${c.role})`,
          sub: `${c.phone}${c.rate ? ` · ${c.rate}` : ''}`,
          right: 'WA',
        });
      }
    });

    return hits.slice(0, 30);
  }, [query, sawahData, transactions, debts, goals, plannerData, settings]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/80 flex items-start justify-center p-4 pt-14"
      onClick={onClose}
    >
      <div
        className="bento-card w-full max-w-xl p-4 flex flex-col gap-3 max-h-[80vh] overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 bento-inset px-3 py-2">
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <input
            ref={inputRef}
            type="text"
            placeholder="Cari transaksi, urea, obat, nama utang, memo, kontak..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-xs sm:text-sm outline-none"
          />
          <button type="button" onClick={onClose} className="p-1 opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto slim-scroll flex flex-col gap-1.5">
          {!query.trim() ? (
            <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
              Ketik kata kunci untuk mencari di seluruh Sawah, Keuangan, Buku Utang, Jurnal, To-Do, Memo &amp; Kontak.
            </p>
          ) : results.length === 0 ? (
            <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
              Tidak ditemukan hasil untuk &ldquo;{query}&rdquo;.
            </p>
          ) : (
            results.map((r) => {
              const Icon = r.icon;
              return (
                <div key={r.id} className="bento-inset px-3 py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: r.color }} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-card)', color: r.color }}>
                          {r.group}
                        </span>
                        <span className="text-xs font-medium truncate">{r.title}</span>
                      </div>
                      <p className="text-[10px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {r.sub}
                      </p>
                    </div>
                  </div>
                  {r.right && (
                    <span className="privacy-val text-xs font-mono-num font-semibold shrink-0" style={{ color: r.color }}>
                      {r.right}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
