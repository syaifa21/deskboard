import React, { useState, useMemo } from 'react';
import { X, HandCoins, Trash2, CheckCircle2, Plus } from 'lucide-react';
import { formatRupiah, formatShortDate, getOffsetIsoDate } from '../utils/format';

const KASBON_TYPES = [
  { id: 'buruh', label: 'Buruh / Upah' },
  { id: 'traktor', label: 'Traktor / Combine' },
  { id: 'sewa', label: 'Cicilan Sewa Lahan' },
  { id: 'lainnya', label: 'Lainnya' },
];

export default function SawahKasbonModal({
  open,
  onClose,
  sawahData,
  setSawahData,
  activeSeasonId,
  seasons = [],
}) {
  const kasbonList = sawahData.kasbon || [];
  const firstSeasonId = seasons[0]?.id || 'mt-2026-1';
  const activeSeasonName = seasons.find((s) => s.id === activeSeasonId)?.name || 'Musim Aktif';

  const [form, setForm] = useState({
    person: '',
    category: 'buruh',
    totalAmount: '',
    paidAmount: '',
    note: '',
    date: getOffsetIsoDate(0),
  });
  const [payingId, setPayingId] = useState(null);
  const [payInput, setPayInput] = useState('');

  const seasonItems = useMemo(
    () =>
      kasbonList
        .filter((k) => (k.seasonId || firstSeasonId) === activeSeasonId)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [kasbonList, activeSeasonId, firstSeasonId]
  );

  const totals = useMemo(() => {
    const total = seasonItems.reduce((s, k) => s + (Number(k.totalAmount) || 0), 0);
    const paid = seasonItems.reduce((s, k) => s + (Number(k.paidAmount) || 0), 0);
    return { total, paid, remaining: Math.max(0, total - paid) };
  }, [seasonItems]);

  if (!open) return null;

  const handleAdd = (e) => {
    e.preventDefault();
    const total = Number(String(form.totalAmount).replace(/[^\d]/g, ''));
    const paid = Number(String(form.paidAmount || '0').replace(/[^\d]/g, ''));
    if (!form.person.trim() || !total) return;

    const item = {
      id: `kb-${Date.now()}`,
      seasonId: activeSeasonId,
      person: form.person.trim(),
      category: form.category,
      totalAmount: total,
      paidAmount: Math.min(total, Math.max(0, paid)),
      note: form.note.trim(),
      date: form.date || getOffsetIsoDate(0),
    };

    setSawahData((prev) => ({
      ...prev,
      kasbon: [item, ...(prev.kasbon || [])],
    }));
    setForm({
      person: '',
      category: 'buruh',
      totalAmount: '',
      paidAmount: '',
      note: '',
      date: getOffsetIsoDate(0),
    });
  };

  const handleAddPayment = (id) => {
    const add = Number(String(payInput).replace(/[^\d]/g, ''));
    if (!add) return;
    setSawahData((prev) => ({
      ...prev,
      kasbon: (prev.kasbon || []).map((k) => {
        if (k.id !== id) return k;
        const nextPaid = Math.min(Number(k.totalAmount) || 0, (Number(k.paidAmount) || 0) + add);
        return { ...k, paidAmount: nextPaid };
      }),
    }));
    setPayingId(null);
    setPayInput('');
  };

  const handleMarkPaid = (id) => {
    setSawahData((prev) => ({
      ...prev,
      kasbon: (prev.kasbon || []).map((k) =>
        k.id === id ? { ...k, paidAmount: Number(k.totalAmount) || 0 } : k
      ),
    }));
  };

  const handleDelete = (id) => {
    setSawahData((prev) => ({
      ...prev,
      kasbon: (prev.kasbon || []).filter((k) => k.id !== id),
    }));
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bento-card w-full max-w-3xl p-5 flex flex-col gap-4 max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HandCoins className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
            <div>
              <h3 className="font-display text-base font-semibold">
                Kasbon / DP &amp; Cicilan · {activeSeasonName}
              </h3>
              <p className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                Total {formatRupiah(totals.total, true)} · Dibayar {formatRupiah(totals.paid, true)} · Sisa{' '}
                <strong style={{ color: totals.remaining > 0 ? 'var(--accent-danger)' : 'var(--accent-sawah)' }}>
                  {formatRupiah(totals.remaining, true)}
                </strong>
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-0 flex-1 overflow-y-auto slim-scroll">
          {/* Form Tambah Kasbon / DP */}
          <form onSubmit={handleAdd} className="md:col-span-5 bento-inset p-4 flex flex-col gap-2.5 self-start">
            <span className="text-xs font-semibold">Catat DP / Kasbon / Cicilan</span>

            <label className="text-xs flex flex-col gap-1">
              <span style={{ color: 'var(--text-secondary)' }}>Nama Penerima / Pemilik</span>
              <input
                type="text"
                placeholder="cth: Mang Darto (Traktor) / Haji Udin"
                value={form.person}
                onChange={(e) => setForm((f) => ({ ...f, person: e.target.value }))}
                className="bento-card px-2.5 py-2 text-xs outline-none"
                required
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Jenis</span>
                <select
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  className="bento-card px-2 py-2 text-xs outline-none"
                >
                  {KASBON_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Tanggal</span>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                  className="bento-card px-2 py-2 text-xs font-mono-num outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Total Kesepakatan (Rp)</span>
                <input
                  type="number"
                  min="1000"
                  step="1000"
                  placeholder="cth: 1500000"
                  value={form.totalAmount}
                  onChange={(e) => setForm((f) => ({ ...f, totalAmount: e.target.value }))}
                  className="bento-card px-2.5 py-2 text-xs font-mono-num outline-none"
                  required
                />
              </label>
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>DP / Sudah Bayar (Rp)</span>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="cth: 500000"
                  value={form.paidAmount}
                  onChange={(e) => setForm((f) => ({ ...f, paidAmount: e.target.value }))}
                  className="bento-card px-2.5 py-2 text-xs font-mono-num outline-none"
                />
              </label>
            </div>

            <label className="text-xs flex flex-col gap-1">
              <span style={{ color: 'var(--text-secondary)' }}>Keterangan (opsional)</span>
              <input
                type="text"
                placeholder="cth: Bajak Blok Kidul, pelunasan setelah selesai"
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                className="bento-card px-2.5 py-2 text-xs outline-none"
              />
            </label>

            <button
              type="submit"
              className="py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
            >
              <Plus className="w-3.5 h-3.5" />
              Simpan Catatan
            </button>
          </form>

          {/* Daftar Kasbon / DP */}
          <div className="md:col-span-7 flex flex-col gap-2.5 max-h-[420px] overflow-y-auto slim-scroll pr-1">
            {seasonItems.length === 0 ? (
              <p className="text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                Belum ada catatan kasbon, DP, atau cicilan di musim ini.
              </p>
            ) : (
              seasonItems.map((k) => {
                const total = Number(k.totalAmount) || 0;
                const paid = Number(k.paidAmount) || 0;
                const remaining = Math.max(0, total - paid);
                const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;
                const isLunas = remaining === 0;
                const catLabel = KASBON_TYPES.find((t) => t.id === k.category)?.label || k.category;

                return (
                  <div key={k.id} className="bento-inset p-3 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold truncate">{k.person}</span>
                          <span
                            className="text-[9px] uppercase font-semibold px-1.5 py-0.5 rounded"
                            style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-secondary)' }}
                          >
                            {catLabel}
                          </span>
                          <span
                            className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded"
                            style={{
                              backgroundColor: 'var(--bg-card)',
                              color: isLunas ? 'var(--accent-sawah)' : 'var(--accent-danger)',
                            }}
                          >
                            {isLunas ? 'Lunas' : `Sisa ${formatRupiah(remaining, true)}`}
                          </span>
                        </div>
                        <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {formatShortDate(k.date)}
                          {k.note ? ` · ${k.note}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(k.id)}
                        className="opacity-45 hover:opacity-100 p-1 cursor-pointer shrink-0"
                        style={{ color: 'var(--accent-danger)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--slider-track)' }}>
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: isLunas ? 'var(--accent-sawah)' : 'var(--accent-primary)',
                        }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        Dibayar <strong>{formatRupiah(paid)}</strong> / {formatRupiah(total)} ({pct}%)
                      </span>

                      {!isLunas && (
                        <div className="flex items-center gap-1.5">
                          {payingId === k.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min="1000"
                                step="1000"
                                placeholder="Nominal Rp"
                                value={payInput}
                                onChange={(e) => setPayInput(e.target.value)}
                                className="bento-card w-28 px-2 py-1 text-[11px] font-mono-num outline-none"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => handleAddPayment(k.id)}
                                className="px-2 py-1 rounded text-[11px] font-semibold cursor-pointer"
                                style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                              >
                                OK
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPayingId(null);
                                  setPayInput('');
                                }}
                                className="px-1.5 py-1 text-[11px] opacity-70 cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setPayingId(k.id);
                                  setPayInput('');
                                }}
                                className="px-2 py-1 rounded-md text-[10px] font-sans font-semibold border cursor-pointer"
                                style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-card)' }}
                              >
                                + Cicil
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMarkPaid(k.id)}
                                className="px-2 py-1 rounded-md text-[10px] font-sans font-semibold inline-flex items-center gap-1 cursor-pointer"
                                style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Lunasi
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
