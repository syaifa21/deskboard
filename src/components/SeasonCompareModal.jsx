import React, { useState, useMemo } from 'react';
import {
  X,
  Plus,
  CalendarRange,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Trash2,
  Copy,
} from 'lucide-react';
import { SAWAH_CATEGORIES } from '../data/defaultData';
import {
  formatRupiah,
  formatNumber,
  formatShortDate,
  bataToBau,
  getPlotSeasonRent,
  getOffsetIsoDate,
} from '../utils/format';

function getCategoryLabel(catId) {
  const found = SAWAH_CATEGORIES.find((c) => c.id === catId);
  return found ? found.label.split(' ')[0] : catId;
}

export default function SeasonCompareModal({
  open,
  onClose,
  sawahData,
  setSawahData,
  seasons,
  activeSeasonId,
  settings,
}) {
  const [tab, setTab] = useState('compare'); // 'compare' | 'new'
  const [form, setForm] = useState({
    name: '',
    startDate: getOffsetIsoDate(0),
    note: '',
    copyExpenses: true,
    resetPlantDate: false,
  });

  const plots = sawahData.plots || [];
  const expenses = sawahData.expenses || [];
  const harvests = sawahData.harvests || [];
  const bataPerBau = settings.bataPerBau || 500;
  const totalBata = plots.reduce((s, p) => s + (Number(p.luasBata) || 0), 0);
  const totalBau = bataToBau(totalBata, bataPerBau);
  const seasonRent = plots.reduce((s, p) => s + getPlotSeasonRent(p), 0);
  const firstSeasonId = seasons[0]?.id || 'mt-2026-1';

  // Aggregate per-season metrics & all used categories (including custom ones!)
  const { seasonStats, allCategories } = useMemo(() => {
    const catSet = new Set();

    const stats = seasons.map((season) => {
      const sExpenses = expenses.filter((e) => (e.seasonId || firstSeasonId) === season.id);
      const sHarvests = harvests.filter((h) => (h.seasonId || firstSeasonId) === season.id);

      const byCat = {};
      let opCost = 0;
      sExpenses.forEach((e) => {
        const amt = Number(e.amount) || 0;
        const cat = e.category || 'lainnya';
        catSet.add(cat);
        byCat[cat] = (byCat[cat] || 0) + amt;
        opCost += amt;
      });

      const totalModal = opCost + seasonRent;
      const costPerBata = totalBata > 0 ? totalModal / totalBata : 0;
      const costPerBau = totalBau > 0 ? totalModal / totalBau : 0;

      const harvestKg = sHarvests.reduce((s, h) => s + (Number(h.kg) || 0), 0);
      const harvestOmzet = sHarvests.reduce((s, h) => s + (Number(h.kg) || 0) * (Number(h.price) || 0), 0);
      const harvestProfit = sHarvests.length > 0
        ? sHarvests.reduce((s, h) => s + ((Number(h.kg) || 0) * (Number(h.price) || 0) - (Number(h.modal) || 0)), 0)
        : null;

      return {
        season,
        itemCount: sExpenses.length,
        opCost,
        rent: seasonRent,
        totalModal,
        costPerBata,
        costPerBau,
        byCat,
        harvestKg,
        harvestOmzet,
        harvestProfit,
      };
    });

    // Add delta % vs previous season
    const withDelta = stats.map((st, idx) => {
      const prev = idx > 0 ? stats[idx - 1] : null;
      const modalDeltaPct =
        prev && prev.totalModal > 0 ? ((st.totalModal - prev.totalModal) / prev.totalModal) * 100 : null;
      return { ...st, modalDeltaPct };
    });

    return {
      seasonStats: withDelta,
      allCategories: Array.from(catSet),
    };
  }, [seasons, expenses, harvests, firstSeasonId, seasonRent, totalBata, totalBau]);

  if (!open) return null;

  const handleCreateSeason = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return;

    const newId = `mt-${Date.now()}`;
    const newSeason = {
      id: newId,
      name,
      startDate: form.startDate || getOffsetIsoDate(0),
      note: form.note.trim(),
    };

    setSawahData((prev) => {
      const prevSeasons = Array.isArray(prev.seasons) && prev.seasons.length > 0 ? prev.seasons : seasons;
      const prevExpenses = prev.expenses || [];
      let addedExpenses = [];

      if (form.copyExpenses) {
        const sourceExpenses = prevExpenses.filter(
          (ex) => (ex.seasonId || prevSeasons[0]?.id) === activeSeasonId
        );
        addedExpenses = sourceExpenses.map((ex, i) => ({
          ...ex,
          id: `exp-${Date.now()}-${i}`,
          seasonId: newId,
          date: form.startDate || getOffsetIsoDate(0),
        }));
      }

      const nextPlots = form.resetPlantDate
        ? (prev.plots || []).map((p) => ({
            ...p,
            tanggalTanam: form.startDate || getOffsetIsoDate(0),
            stageOverride: 'pra-tanam',
          }))
        : prev.plots || [];

      return {
        ...prev,
        activeSeasonId: newId,
        seasons: [...prevSeasons, newSeason],
        plots: nextPlots,
        expenses: [...addedExpenses, ...prevExpenses],
      };
    });

    setForm({
      name: '',
      startDate: getOffsetIsoDate(0),
      note: '',
      copyExpenses: true,
      resetPlantDate: false,
    });
    setTab('compare');
  };

  const handleSelectSeason = (id) => {
    setSawahData((prev) => ({
      ...prev,
      activeSeasonId: id,
    }));
  };

  const handleDeleteSeason = (id) => {
    if (seasons.length <= 1) return;
    if (!window.confirm('Hapus musim ini beserta catatan biaya di musim ini?')) return;
    setSawahData((prev) => {
      const nextSeasons = seasons.filter((s) => s.id !== id);
      const nextActive = prev.activeSeasonId === id ? nextSeasons[nextSeasons.length - 1]?.id || '' : prev.activeSeasonId;
      return {
        ...prev,
        activeSeasonId: nextActive,
        seasons: nextSeasons,
        expenses: (prev.expenses || []).filter((e) => (e.seasonId || firstSeasonId) !== id),
        harvests: (prev.harvests || []).filter((h) => (h.seasonId || firstSeasonId) !== id),
      };
    });
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bento-card w-full max-w-4xl p-5 flex flex-col gap-4 max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarRange className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
            <div>
              <h3 className="font-display text-base font-semibold">Musim Tanam &amp; Perbandingan Biaya</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {seasons.length} musim tersimpan · ganti musim tanpa menghapus data musim sebelumnya
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="inline-flex p-0.5 rounded-lg border"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-inset)' }}
            >
              <button
                type="button"
                onClick={() => setTab('compare')}
                className="px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: tab === 'compare' ? 'var(--bg-card-elevated)' : 'transparent',
                  color: tab === 'compare' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                Bandingkan ({seasons.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('new')}
                className="px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: tab === 'new' ? 'var(--bg-card-elevated)' : 'transparent',
                  color: tab === 'new' ? 'var(--accent-sawah)' : 'var(--text-secondary)',
                }}
              >
                <Plus className="w-3 h-3" />
                Ganti / Musim Baru
              </button>
            </div>
            <button type="button" onClick={onClose} className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {tab === 'new' ? (
          <form onSubmit={handleCreateSeason} className="bento-inset p-4 flex flex-col gap-3.5 max-w-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold">Wizard Tutup Musim &amp; Mulai Musim Baru</h4>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Data biaya &amp; panen musim lama tetap terarsip untuk perbandingan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const yr = new Date().getFullYear();
                  setForm({
                    name: `MT ${seasons.length + 1} ${yr}`,
                    startDate: getOffsetIsoDate(0),
                    note: 'Mulai dari fase Pra-Tanam (Olah Lahan)',
                    copyExpenses: false,
                    resetPlantDate: true,
                  });
                }}
                className="px-2.5 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer shrink-0"
                style={{ borderColor: 'var(--accent-primary)', backgroundColor: 'var(--bg-card)', color: 'var(--accent-primary)' }}
              >
                Preset Tutup Musim → Pra-Tanam
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Nama Musim</span>
                <input
                  type="text"
                  placeholder="cth: MT 2 2026 (Gadu)"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="bento-card px-2.5 py-2 text-xs outline-none"
                  required
                />
              </label>
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Tanggal Mulai</span>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                  className="bento-card px-2.5 py-2 text-xs font-mono-num outline-none"
                />
              </label>
            </div>

            <label className="text-xs flex flex-col gap-1">
              <span style={{ color: 'var(--text-secondary)' }}>Catatan Musim (opsional)</span>
              <input
                type="text"
                placeholder="cth: Harga pupuk naik, fokus irigasi pompa"
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                className="bento-card px-2.5 py-2 text-xs outline-none"
              />
            </label>

            <label className="flex items-start gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={form.copyExpenses}
                onChange={(e) => setForm((f) => ({ ...f, copyExpenses: e.target.checked }))}
                className="accent-amber-500 w-4 h-4 mt-0.5"
              />
              <div>
                <span className="font-medium inline-flex items-center gap-1">
                  <Copy className="w-3 h-3" /> Salin pos biaya dari musim aktif
                </span>
                <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Daftar pos biaya musim sekarang ikut disalin ke musim baru supaya tinggal edit nominal yang berubah.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={form.resetPlantDate}
                onChange={(e) => setForm((f) => ({ ...f, resetPlantDate: e.target.checked }))}
                className="accent-amber-500 w-4 h-4 mt-0.5"
              />
              <div>
                <span className="font-medium">Reset tanggal tanam semua petak ke tanggal mulai ini</span>
                <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  HST otomatis mulai dari 0 lagi untuk musim baru (bisa tetap diubah manual per petak nanti).
                </p>
              </div>
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTab('compare')}
                className="px-3.5 py-2 rounded-lg text-xs border cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Buat &amp; Aktifkan Musim
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-4 overflow-y-auto slim-scroll pr-1">
            {/* Grafik Tren Modal vs Laba & Produktivitas Antar Musim */}
            {seasonStats.length > 0 && (() => {
              const maxMoney = Math.max(1, ...seasonStats.map((s) => Math.max(s.totalModal || 0, Math.abs(s.harvestProfit || 0))));
              return (
                <div className="bento-inset p-3.5 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">Grafik Tren Modal &amp; Laba Antar Musim</span>
                    <span className="text-[10px] flex items-center gap-3" style={{ color: 'var(--text-muted)' }}>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--accent-primary)' }} /> Modal</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--accent-sawah)' }} /> Laba Panen</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end pt-2">
                    {seasonStats.map((st) => {
                      const modalH = Math.max(6, Math.round(((st.totalModal || 0) / maxMoney) * 72));
                      const profitVal = st.harvestProfit ?? 0;
                      const profitH = profitVal !== 0 ? Math.max(6, Math.round((Math.abs(profitVal) / maxMoney) * 72)) : 4;
                      const tonPerBau = st.harvestKg > 0 && totalBau > 0 ? st.harvestKg / 1000 / totalBau : null;
                      return (
                        <div key={`ch-${st.season.id}`} className="flex flex-col items-center gap-1.5">
                          <div className="h-20 flex items-end gap-1.5">
                            <div
                              className="w-5 rounded-t"
                              style={{ height: `${modalH}px`, backgroundColor: 'var(--accent-primary)' }}
                              title={`Modal: ${formatRupiah(st.totalModal)}`}
                            />
                            <div
                              className="w-5 rounded-t"
                              style={{
                                height: `${profitH}px`,
                                backgroundColor: profitVal >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)',
                                opacity: st.harvestProfit === null ? 0.25 : 1,
                              }}
                              title={st.harvestProfit !== null ? `Laba: ${formatRupiah(profitVal)}` : 'Belum panen'}
                            />
                          </div>
                          <span className="text-[10px] font-semibold truncate max-w-full">{st.season.name}</span>
                          <span className="text-[9px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                            {tonPerBau !== null ? `${formatNumber(tonPerBau, 1)} t/bau` : formatRupiah(st.totalModal, true)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Summary Cards per Season */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {seasonStats.map((st) => {
                const isActive = st.season.id === activeSeasonId;
                return (
                  <div
                    key={st.season.id}
                    className="bento-inset p-3.5 flex flex-col justify-between gap-2.5 border"
                    style={{
                      borderColor: isActive ? 'var(--accent-sawah)' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold truncate">{st.season.name}</span>
                          {isActive && (
                            <span
                              className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded"
                              style={{ backgroundColor: 'var(--glow-primary)', color: 'var(--accent-sawah)' }}
                            >
                              Aktif
                            </span>
                          )}
                        </div>
                        <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {st.season.startDate ? `Mulai ${formatShortDate(st.season.startDate)}` : ''} · {st.itemCount} pos biaya
                        </span>
                      </div>
                      {seasons.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteSeason(st.season.id)}
                          className="opacity-40 hover:opacity-100 p-1 cursor-pointer"
                          style={{ color: 'var(--accent-danger)' }}
                          title="Hapus musim"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 font-mono-num">
                      <div className="rounded-lg p-2 border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}>
                        <span className="text-[9px] uppercase block" style={{ color: 'var(--text-muted)' }}>Total RAB</span>
                        <span className="text-xs font-bold" style={{ color: 'var(--accent-primary)' }}>
                          {formatRupiah(st.totalModal, true)}
                        </span>
                        {st.modalDeltaPct !== null && (
                          <span
                            className="text-[9px] flex items-center gap-0.5 mt-0.5"
                            style={{ color: st.modalDeltaPct > 0 ? 'var(--accent-danger)' : 'var(--accent-sawah)' }}
                          >
                            {st.modalDeltaPct > 0 ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
                            {st.modalDeltaPct > 0 ? '+' : ''}{formatNumber(st.modalDeltaPct, 1)}% vs lalu
                          </span>
                        )}
                      </div>
                      <div className="rounded-lg p-2 border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}>
                        <span className="text-[9px] uppercase block" style={{ color: 'var(--text-muted)' }}>Per Bata / Bau</span>
                        <span className="text-xs font-bold block">{formatRupiah(st.costPerBata)}</span>
                        <span className="text-[9px] block" style={{ color: 'var(--text-muted)' }}>
                          {formatRupiah(st.costPerBau, true)}/bau
                        </span>
                      </div>
                    </div>

                    {st.harvestProfit !== null && (
                      <div className="text-[11px] font-mono-num flex items-center justify-between px-2 py-1 rounded" style={{ backgroundColor: 'var(--bg-card)' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Panen {formatNumber(st.harvestKg)} kg</span>
                        <span style={{ color: st.harvestProfit >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)' }} className="font-bold">
                          Profit {formatRupiah(st.harvestProfit, true)}
                        </span>
                      </div>
                    )}

                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => handleSelectSeason(st.season.id)}
                        className="w-full py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer hover:border-[var(--accent-sawah)]"
                        style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-card)' }}
                      >
                        Buka Musim Ini
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Category-by-Category Comparison Table */}
            {allCategories.length > 0 && (
              <div className="bento-inset p-3.5 overflow-x-auto">
                <h4 className="text-xs font-semibold mb-2">Perbandingan Rincian Pos Biaya Antar Musim</h4>
                <table className="w-full text-xs font-mono-num border-collapse">
                  <thead>
                    <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                      <th className="text-left py-1.5 pr-3 font-sans font-semibold">Pos Biaya</th>
                      {seasonStats.map((st) => (
                        <th key={st.season.id} className="text-right py-1.5 px-2 font-sans font-semibold">
                          {st.season.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {allCategories.map((cat) => (
                      <tr key={cat} className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                        <td className="py-1.5 pr-3 font-sans capitalize" style={{ color: 'var(--text-secondary)' }}>
                          {getCategoryLabel(cat)}
                        </td>
                        {seasonStats.map((st) => (
                          <td key={st.season.id} className="text-right py-1.5 px-2">
                            {st.byCat[cat] ? formatRupiah(st.byCat[cat], true) : '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                    <tr className="font-bold">
                      <td className="py-2 pr-3 font-sans">Total Operasional</td>
                      {seasonStats.map((st) => (
                        <td key={st.season.id} className="text-right py-2 px-2" style={{ color: 'var(--accent-primary)' }}>
                          {formatRupiah(st.opCost, true)}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
