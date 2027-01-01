import React, { useMemo, useState, useEffect } from 'react';
import { X, Trash2, TrendingUp, TrendingDown, Wheat } from 'lucide-react';
import {
  formatRupiah,
  formatNumber,
  formatShortDate,
  bataToBau,
  getPlotSeasonRent,
  getOffsetIsoDate,
} from '../utils/format';

export default function HarvestModal({
  open,
  onClose,
  sawahData,
  setSawahData,
  settings,
  activeSeasonId = 'mt-2026-1',
  seasons = [],
}) {
  const plots = sawahData.plots || [];
  const expenses = sawahData.expenses || [];
  const harvests = sawahData.harvests || [];
  const bataPerBau = settings.bataPerBau || 500;
  const firstSeasonId = seasons[0]?.id || 'mt-2026-1';
  const seasonLookup = useMemo(() => {
    const map = {};
    seasons.forEach((s) => {
      map[s.id] = s.name;
    });
    return map;
  }, [seasons]);

  const [form, setForm] = useState({
    plotId: '',
    date: getOffsetIsoDate(0),
    kg: '',
    price: 6600,
    modal: '',
    note: '',
  });

  const plotCost = (plotId) => {
    const plot = plots.find((p) => p.id === plotId);
    const ops = expenses
      .filter((e) => e.plotId === plotId && (e.seasonId || firstSeasonId) === activeSeasonId)
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    return ops + getPlotSeasonRent(plot);
  };

  useEffect(() => {
    if (!open) return;
    const id = plots[0]?.id || '';
    setForm((f) => ({
      ...f,
      plotId: id,
      date: getOffsetIsoDate(0),
      kg: '',
      note: '',
      modal: String(Math.round(plotCost(id))),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeSeasonId]);

  const records = useMemo(() => {
    const asc = [...harvests].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const lastByPlot = {};
    const enriched = asc.map((h) => {
      const bau = bataToBau(h.luasBata, bataPerBau);
      const omzet = (Number(h.kg) || 0) * (Number(h.price) || 0);
      const profit = omzet - (Number(h.modal) || 0);
      const yieldTon = bau > 0 ? (Number(h.kg) || 0) / 1000 / bau : 0;
      const prev = lastByPlot[h.plotId];
      const row = {
        ...h,
        omzet,
        profit,
        yieldTon,
        profitPerBata: h.luasBata > 0 ? profit / h.luasBata : 0,
        yieldDelta: prev && prev.yieldTon > 0 ? ((yieldTon - prev.yieldTon) / prev.yieldTon) * 100 : null,
        profitDelta: prev ? profit - prev.profit : null,
      };
      lastByPlot[h.plotId] = row;
      return row;
    });
    return enriched.reverse();
  }, [harvests, bataPerBau]);

  const totals = useMemo(() => {
    const totalProfit = records.reduce((s, r) => s + r.profit, 0);
    // Weighted average berdasarkan luas aktual (totalKg / 1000 / totalBau) agar akurat antar petak berbeda ukuran
    const totalKg = records.reduce((s, r) => s + (Number(r.kg) || 0), 0);
    const totalBau = records.reduce((s, r) => s + bataToBau(r.luasBata, bataPerBau), 0);
    const avgYield = totalBau > 0 ? totalKg / 1000 / totalBau : 0;
    return { totalProfit, avgYield };
  }, [records, bataPerBau]);

  if (!open) return null;

  const handleSave = (e) => {
    e.preventDefault();
    const kg = Number(form.kg);
    const price = Number(form.price);
    const plot = plots.find((p) => p.id === form.plotId);
    if (!plot || !kg || !price) return;

    const rec = {
      id: `hv-${Date.now()}`,
      seasonId: activeSeasonId,
      plotId: plot.id,
      plotName: plot.name,
      date: form.date || getOffsetIsoDate(0),
      kg,
      price,
      modal: Number(form.modal) || 0,
      luasBata: Number(plot.luasBata) || 0,
      note: form.note.trim(),
    };

    setSawahData((prev) => ({
      ...prev,
      harvests: [rec, ...(prev.harvests || [])],
    }));
    setForm((f) => ({ ...f, kg: '', note: '' }));
  };

  const handleDelete = (id) => {
    setSawahData((prev) => ({ ...prev, harvests: (prev.harvests || []).filter((h) => h.id !== id) }));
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
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-semibold inline-flex items-center gap-2">
              <Wheat className="w-4 h-4" style={{ color: 'var(--accent-sawah)' }} />
              Catatan Panen Aktual
            </h3>
            <p className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
              {records.length} musim · total profit {formatRupiah(totals.totalProfit)} · rata-rata{' '}
              {formatNumber(totals.avgYield, 2)} ton/bau
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-0 flex-1 overflow-y-auto slim-scroll">
          <form onSubmit={handleSave} className="md:col-span-5 bento-inset p-4 flex flex-col gap-2.5 self-start">
            <span className="text-xs font-semibold">Catat panen baru</span>
            <label className="text-xs flex flex-col gap-1">
              <span style={{ color: 'var(--text-secondary)' }}>Petak</span>
              <select
                value={form.plotId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, plotId: e.target.value, modal: String(Math.round(plotCost(e.target.value))) }))
                }
                className="bento-card px-2.5 py-2 text-xs outline-none"
              >
                {plots.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.ownership === 'sewa' ? 'Sewa' : 'Milik'})
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Tanggal panen</span>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                  className="bento-card px-2.5 py-2 text-xs font-mono-num outline-none"
                />
              </label>
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Hasil (kg GKP)</span>
                <input
                  type="number"
                  min="1"
                  value={form.kg}
                  onChange={(e) => setForm((f) => ({ ...f, kg: e.target.value }))}
                  className="bento-card px-2.5 py-2 text-xs font-mono-num outline-none"
                  required
                />
              </label>
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Harga jual (Rp/kg)</span>
                <input
                  type="number"
                  min="1"
                  value={form.price}
                  onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                  className="bento-card px-2.5 py-2 text-xs font-mono-num outline-none"
                  required
                />
              </label>
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Total modal (Rp)</span>
                <input
                  type="number"
                  min="0"
                  value={form.modal}
                  onChange={(e) => setForm((f) => ({ ...f, modal: e.target.value }))}
                  className="bento-card px-2.5 py-2 text-xs font-mono-num outline-none"
                />
              </label>
            </div>
            <input
              type="text"
              placeholder="Catatan (opsional)"
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              className="bento-card px-2.5 py-2 text-xs outline-none"
            />
            <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              Tersimpan di musim aktif: <strong>{seasonLookup[activeSeasonId] || activeSeasonId}</strong>. Gunakan tombol <strong>Musim</strong> untuk mulai musim baru tanpa menghapus data lama.
            </p>
            <button
              type="submit"
              className="py-2 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
            >
              Simpan Panen
            </button>
          </form>

          <div className="md:col-span-7 flex flex-col gap-2 max-h-[420px] overflow-y-auto slim-scroll pr-1">
            {records.length === 0 ? (
              <p className="text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                Belum ada catatan panen. Isi formulir di samping setelah panen.
              </p>
            ) : (
              records.map((r) => {
                const good = r.profit >= 0;
                return (
                  <div key={r.id} className="bento-inset p-3 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">
                        {r.plotName || 'Petak'} · {formatShortDate(r.date)}
                        {r.seasonId && seasonLookup[r.seasonId] ? ` · ${seasonLookup[r.seasonId]}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDelete(r.id)}
                        className="opacity-45 hover:opacity-100 cursor-pointer"
                        style={{ color: 'var(--accent-danger)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px] font-mono-num">
                      <div>
                        <span className="block text-[10px]" style={{ color: 'var(--text-muted)' }}>Hasil</span>
                        {formatNumber(r.kg)} kg
                        <span className="block text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {formatNumber(r.yieldTon, 2)} ton/bau
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px]" style={{ color: 'var(--text-muted)' }}>Omzet / Modal</span>
                        {formatRupiah(r.omzet, true)}
                        <span className="block text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {formatRupiah(r.modal, true)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px]" style={{ color: 'var(--text-muted)' }}>Profit</span>
                        <span style={{ color: good ? 'var(--accent-sawah)' : 'var(--accent-danger)' }} className="font-bold">
                          {formatRupiah(r.profit, true)}
                        </span>
                        <span className="block text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {formatRupiah(r.profitPerBata)}/bata
                        </span>
                      </div>
                    </div>
                    {r.yieldDelta !== null && (
                      <div
                        className="text-[10px] font-mono-num inline-flex items-center gap-1"
                        style={{ color: r.yieldDelta >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}
                      >
                        {r.yieldDelta >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {r.yieldDelta >= 0 ? '+' : ''}
                        {formatNumber(r.yieldDelta, 1)}% hasil, profit {r.profitDelta >= 0 ? '+' : ''}
                        {formatRupiah(r.profitDelta, true)} vs musim lalu
                      </div>
                    )}
                    {r.note && (
                      <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {r.note}
                      </p>
                    )}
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
