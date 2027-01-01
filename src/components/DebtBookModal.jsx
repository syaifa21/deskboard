import React, { useMemo, useState } from 'react';
import { X, Plus, Trash2, CheckCircle2, BookMarked, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import { formatRupiah, getOffsetIsoDate } from '../utils/format';

export default function DebtBookModal({ open, onClose, debts = [], setDebts }) {
  const [filter, setFilter] = useState('active'); // 'active' | 'utang' | 'piutang' | 'done'
  const [formOpen, setFormOpen] = useState(false);
  const [payTarget, setPayTarget] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [form, setForm] = useState({
    type: 'utang', // 'utang' (saya berutang) | 'piutang' (orang berutang ke saya)
    person: '',
    totalAmount: '',
    dueDate: '',
    note: '',
    date: getOffsetIsoDate(0),
  });

  const stats = useMemo(() => {
    let utangSisa = 0;
    let piutangSisa = 0;
    let activeCount = 0;
    debts.forEach((d) => {
      const rem = Math.max(0, (Number(d.totalAmount) || 0) - (Number(d.paidAmount) || 0));
      if (rem > 0) {
        activeCount += 1;
        if (d.type === 'piutang') piutangSisa += rem;
        else utangSisa += rem;
      }
    });
    return { utangSisa, piutangSisa, activeCount };
  }, [debts]);

  const filtered = useMemo(() => {
    return debts.filter((d) => {
      const rem = Math.max(0, (Number(d.totalAmount) || 0) - (Number(d.paidAmount) || 0));
      if (filter === 'done') return rem === 0;
      if (filter === 'utang') return rem > 0 && d.type !== 'piutang';
      if (filter === 'piutang') return rem > 0 && d.type === 'piutang';
      return rem > 0;
    });
  }, [debts, filter]);

  if (!open) return null;

  const handleAdd = (e) => {
    e.preventDefault();
    const amt = Number(String(form.totalAmount).replace(/[^\d]/g, ''));
    if (!form.person.trim() || !amt) return;
    const item = {
      id: `debt-${Date.now()}`,
      type: form.type === 'piutang' ? 'piutang' : 'utang',
      person: form.person.trim(),
      totalAmount: amt,
      paidAmount: 0,
      dueDate: form.dueDate || '',
      note: form.note.trim(),
      date: form.date || getOffsetIsoDate(0),
    };
    setDebts((prev) => [item, ...(prev || [])]);
    setForm({
      type: form.type,
      person: '',
      totalAmount: '',
      dueDate: '',
      note: '',
      date: getOffsetIsoDate(0),
    });
    setFormOpen(false);
  };

  const handlePaySubmit = (e) => {
    e.preventDefault();
    if (!payTarget) return;
    const amt = Number(String(payAmount).replace(/[^\d]/g, ''));
    if (!amt) return;
    setDebts((prev) =>
      (prev || []).map((d) =>
        d.id === payTarget.id
          ? { ...d, paidAmount: Math.min(Number(d.totalAmount) || 0, (Number(d.paidAmount) || 0) + amt) }
          : d
      )
    );
    setPayTarget(null);
    setPayAmount('');
  };

  const handleMarkPaid = (debt) => {
    setDebts((prev) =>
      (prev || []).map((d) => (d.id === debt.id ? { ...d, paidAmount: Number(d.totalAmount) || 0 } : d))
    );
  };

  const handleDelete = (id) => {
    setDebts((prev) => (prev || []).filter((d) => d.id !== id));
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bento-card w-full max-w-2xl p-5 flex flex-col gap-3.5 max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookMarked className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
            <div>
              <h3 className="font-display text-base font-semibold">Buku Utang &amp; Piutang</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Catat utang, piutang, cicilan &amp; jatuh tempo (tersinkron ke MySQL &amp; Telegram)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFormOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
            >
              <Plus className="w-3.5 h-3.5" />
              Catat
            </button>
            <button type="button" onClick={onClose} className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 gap-2">
          <div className="bento-inset p-2.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] uppercase tracking-wider block" style={{ color: 'var(--text-muted)' }}>
                Sisa Utang Saya
              </span>
              <span className="font-mono-num text-base font-bold" style={{ color: 'var(--accent-danger)' }}>
                {formatRupiah(stats.utangSisa)}
              </span>
            </div>
            <ArrowUpRight className="w-4 h-4 opacity-70" style={{ color: 'var(--accent-danger)' }} />
          </div>
          <div className="bento-inset p-2.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] uppercase tracking-wider block" style={{ color: 'var(--text-muted)' }}>
                Sisa Piutang (Tagihan)
              </span>
              <span className="font-mono-num text-base font-bold" style={{ color: 'var(--accent-sawah)' }}>
                {formatRupiah(stats.piutangSisa)}
              </span>
            </div>
            <ArrowDownLeft className="w-4 h-4 opacity-70" style={{ color: 'var(--accent-sawah)' }} />
          </div>
        </div>

        {/* Add Form */}
        {formOpen && (
          <form onSubmit={handleAdd} className="bento-inset p-3 flex flex-col gap-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'utang', label: 'Utang Saya (Harus Bayar)', color: 'var(--accent-danger)' },
                { id: 'piutang', label: 'Piutang (Orang Pinjam)', color: 'var(--accent-sawah)' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, type: t.id }))}
                  className="py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer"
                  style={{
                    backgroundColor: form.type === t.id ? 'var(--bg-card-elevated)' : 'var(--bg-card)',
                    borderColor: form.type === t.id ? t.color : 'var(--border-subtle)',
                    color: form.type === t.id ? t.color : 'var(--text-secondary)',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                placeholder="Nama orang / toko"
                value={form.person}
                onChange={(e) => setForm((f) => ({ ...f, person: e.target.value }))}
                className="bento-card px-3 py-1.5 text-xs outline-none"
              />
              <input
                type="number"
                required
                min="1"
                placeholder="Nominal (Rp)"
                value={form.totalAmount}
                onChange={(e) => setForm((f) => ({ ...f, totalAmount: e.target.value }))}
                className="bento-card px-3 py-1.5 text-xs font-mono-num outline-none"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Keterangan (cth: Beli pupuk / Pinjam tunai)"
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                className="bento-card px-3 py-1.5 text-xs outline-none"
              />
              <label className="bento-card px-3 py-1.5 text-xs flex items-center justify-between gap-2">
                <span style={{ color: 'var(--text-muted)' }}>Jatuh Tempo</span>
                <input
                  type="date"
                  value={form.dueDate}
                  onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
                  className="bg-transparent outline-none font-mono-num text-xs"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-3 py-1.5 rounded-lg text-xs border cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
              >
                Simpan
              </button>
            </div>
          </form>
        )}

        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5">
          {[
            { id: 'active', label: `Belum Lunas (${stats.activeCount})` },
            { id: 'utang', label: 'Utang Saya' },
            { id: 'piutang', label: 'Piutang' },
            { id: 'done', label: 'Lunas' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer transition"
              style={{
                backgroundColor: filter === tab.id ? 'var(--bg-card-elevated)' : 'var(--bg-inset)',
                borderColor: filter === tab.id ? 'var(--accent-primary)' : 'var(--border-subtle)',
                color: filter === tab.id ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Inline Cicilan Form */}
        {payTarget && (
          <form onSubmit={handlePaySubmit} className="bento-inset p-2.5 flex items-center gap-2 border" style={{ borderColor: 'var(--accent-sawah)' }}>
            <span className="text-xs font-medium truncate">
              Bayar cicilan <strong>{payTarget.person}</strong>:
            </span>
            <input
              type="number"
              required
              min="1"
              placeholder="Nominal (Rp)"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="bento-card w-32 px-2.5 py-1 text-xs font-mono-num outline-none"
            />
            <button
              type="submit"
              className="px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
            >
              Bayar
            </button>
            <button
              type="button"
              onClick={() => {
                setPayTarget(null);
                setPayAmount('');
              }}
              className="text-xs px-2 py-1 opacity-70 cursor-pointer"
            >
              Batal
            </button>
          </form>
        )}

        {/* List */}
        <div className="flex-1 overflow-y-auto slim-scroll pr-1 flex flex-col gap-2">
          {filtered.length === 0 ? (
            <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
              Belum ada catatan di kategori ini.
            </p>
          ) : (
            filtered.map((d) => {
              const total = Number(d.totalAmount) || 0;
              const paid = Number(d.paidAmount) || 0;
              const rem = Math.max(0, total - paid);
              const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;
              const isPiutang = d.type === 'piutang';
              const accent = isPiutang ? 'var(--accent-sawah)' : 'var(--accent-danger)';

              return (
                <div key={d.id} className="bento-inset p-3 flex flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded"
                          style={{ backgroundColor: 'var(--bg-card)', color: accent }}
                        >
                          {isPiutang ? 'Piutang' : 'Utang'}
                        </span>
                        <span className="text-xs font-semibold truncate">{d.person}</span>
                        {d.dueDate && rem > 0 && (
                          <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                            · tempo {d.dueDate}
                          </span>
                        )}
                      </div>
                      {d.note && (
                        <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
                          {d.note}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-sm font-bold" style={{ color: rem > 0 ? accent : 'var(--accent-sawah)' }}>
                        {rem > 0 ? formatRupiah(rem) : 'LUNAS'}
                      </div>
                      <div className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                        {paid > 0 ? `Terbayar ${formatRupiah(paid, true)} / ` : ''}Total {formatRupiah(total, true)}
                      </div>
                    </div>
                  </div>

                  {total > 0 && (
                    <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--slider-track)' }}>
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: accent }} />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      Catat: {d.date || '-'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {rem > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setPayTarget(d);
                              setPayAmount('');
                            }}
                            className="px-2 py-0.5 rounded-md text-[10px] font-medium border cursor-pointer"
                            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-card)' }}
                          >
                            + Cicil
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMarkPaid(d)}
                            className="px-2 py-0.5 rounded-md text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Lunasi
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(d.id)}
                        className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                        style={{ color: 'var(--accent-danger)' }}
                        title="Hapus"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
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
