import React, { useState, useMemo } from 'react';
import {
  Sprout,
  Plus,
  Trash2,
  Edit3,
  AlertTriangle,
  Calendar,
  TrendingUp,
  Layers,
  Sliders,
  X,
  CheckCircle2,
  ChevronRight,
} from 'lucide-react';
import { SAWAH_CATEGORIES } from '../data/defaultData';
import {
  formatRupiah,
  formatNumber,
  formatShortDate,
  calculateHST,
  getEstimatedHarvestDate,
  getRicePhaseInfo,
  bataToBau,
  bataToM2,
  getPlotSeasonRent,
  getOffsetIsoDate,
} from '../utils/format';

const RICE_STAGES = ['Vegetatif', 'Anakan', 'Primordia', 'Bunting', 'Masak', 'Panen'];

export default function SawahWidget({
  sawahData,
  setSawahData,
  settings,
  isNightTheme,
}) {
  const { plots, expenses } = sawahData;
  const [selectedPlotId, setSelectedPlotId] = useState('all');
  const [globalSimTonPerBau, setGlobalSimTonPerBau] = useState(5.5);
  const [globalSimHargaGKP, setGlobalSimHargaGKP] = useState(6600);

  // Pop-Up Modals
  const [simModalOpen, setSimModalOpen] = useState(false);
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [plotModalOpen, setPlotModalOpen] = useState(false);
  const [editingPlot, setEditingPlot] = useState(null);

  const [expForm, setExpForm] = useState({
    plotId: plots[0]?.id || '',
    category: 'pupuk',
    note: '',
    amount: '',
    date: getOffsetIsoDate(0),
  });

  const [plotForm, setPlotForm] = useState({
    name: '',
    lokasi: 'Indramayu',
    ownership: 'milik',
    luasBata: 500,
    varietas: 'Inpari 32',
    tanggalTanam: getOffsetIsoDate(10),
    targetPanenHST: 110,
    sewaAmount: 14000000,
    sewaPeriode: 'tahun',
    musimPerTahun: 2,
  });

  const bataPerBau = settings.bataPerBau || 500;
  const m2PerBata = settings.m2PerBata || 14;

  const activePlot = useMemo(
    () => (selectedPlotId === 'all' ? null : plots.find((p) => p.id === selectedPlotId) || null),
    [plots, selectedPlotId]
  );

  const visiblePlots = useMemo(
    () => (activePlot ? [activePlot] : plots),
    [activePlot, plots]
  );

  const visiblePlotIds = useMemo(() => new Set(visiblePlots.map((p) => p.id)), [visiblePlots]);

  const visibleExpenses = useMemo(
    () =>
      expenses
        .filter((e) => visiblePlotIds.has(e.plotId))
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [expenses, visiblePlotIds]
  );

  const simTonPerBau = activePlot ? activePlot.simTonPerBau ?? globalSimTonPerBau : globalSimTonPerBau;
  const simHargaGKP = activePlot ? activePlot.simHargaGKP ?? globalSimHargaGKP : globalSimHargaGKP;

  const updateSimValues = (patch) => {
    if (activePlot) {
      setSawahData((prev) => ({
        ...prev,
        plots: prev.plots.map((p) => (p.id === activePlot.id ? { ...p, ...patch } : p)),
      }));
    } else {
      if (patch.simTonPerBau !== undefined) setGlobalSimTonPerBau(patch.simTonPerBau);
      if (patch.simHargaGKP !== undefined) setGlobalSimHargaGKP(patch.simHargaGKP);
    }
  };

  const metrics = useMemo(() => {
    const totalBata = visiblePlots.reduce((sum, p) => sum + (Number(p.luasBata) || 0), 0);
    const totalBau = bataToBau(totalBata, bataPerBau);
    const totalM2 = bataToM2(totalBata, m2PerBata);

    const operationalCost = visibleExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const rentCost = visiblePlots.reduce((sum, p) => sum + getPlotSeasonRent(p), 0);
    const totalCost = operationalCost + rentCost;

    const costPerBata = totalBata > 0 ? totalCost / totalBata : 0;
    const costPerBau = totalBau > 0 ? totalCost / totalBau : 0;

    const estimatedTon = totalBau * simTonPerBau;
    const estimatedKg = estimatedTon * 1000;
    const grossRevenue = estimatedKg * simHargaGKP;
    const netProfit = grossRevenue - totalCost;
    const roiPercent = totalCost > 0 ? (netProfit / totalCost) * 100 : 0;

    const bepHargaGKP = estimatedKg > 0 ? totalCost / estimatedKg : 0;
    const bepKg = simHargaGKP > 0 ? totalCost / simHargaGKP : 0;
    const bepTonPerBau = totalBau > 0 ? bepKg / 1000 / totalBau : 0;

    const byCategory = {};
    SAWAH_CATEGORIES.forEach((c) => {
      byCategory[c.id] = 0;
    });
    visibleExpenses.forEach((e) => {
      byCategory[e.category] = (byCategory[e.category] || 0) + (Number(e.amount) || 0);
    });
    if (rentCost > 0) {
      byCategory.sewa = rentCost;
    }

    const computeGroup = (ownershipType) => {
      const grpPlots = plots.filter((p) => p.ownership === ownershipType);
      const grpIds = new Set(grpPlots.map((p) => p.id));
      const grpBata = grpPlots.reduce((s, p) => s + (Number(p.luasBata) || 0), 0);
      const grpBau = bataToBau(grpBata, bataPerBau);
      const grpOpCost = expenses
        .filter((e) => grpIds.has(e.plotId))
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
      const grpRent = grpPlots.reduce((s, p) => s + getPlotSeasonRent(p), 0);
      const grpTotalCost = grpOpCost + grpRent;
      const grpRevenue = grpBau * simTonPerBau * 1000 * simHargaGKP;
      const grpProfit = grpRevenue - grpTotalCost;
      const grpBepHarga = grpBau * simTonPerBau * 1000 > 0 ? grpTotalCost / (grpBau * simTonPerBau * 1000) : 0;
      return {
        count: grpPlots.length,
        bata: grpBata,
        bau: grpBau,
        opCost: grpOpCost,
        rent: grpRent,
        totalCost: grpTotalCost,
        costPerBata: grpBata > 0 ? grpTotalCost / grpBata : 0,
        profit: grpProfit,
        bepHarga: grpBepHarga,
      };
    };

    return {
      totalBata,
      totalBau,
      totalM2,
      operationalCost,
      rentCost,
      totalCost,
      costPerBata,
      costPerBau,
      estimatedTon,
      estimatedKg,
      grossRevenue,
      netProfit,
      roiPercent,
      bepHargaGKP,
      bepKg,
      bepTonPerBau,
      byCategory,
      milikGroup: computeGroup('milik'),
      sewaGroup: computeGroup('sewa'),
    };
  }, [visiblePlots, visibleExpenses, plots, expenses, bataPerBau, m2PerBata, simTonPerBau, simHargaGKP]);

  const openAddExpense = () => {
    setExpForm({
      plotId: activePlot?.id || plots[0]?.id || '',
      category: 'pupuk',
      note: '',
      amount: '',
      date: getOffsetIsoDate(0),
    });
    setExpenseModalOpen(true);
  };

  const handleSaveExpense = (e) => {
    e.preventDefault();
    const numericAmount = Number(String(expForm.amount).replace(/[^\d]/g, ''));
    if (!expForm.plotId || !numericAmount) return;

    const newExp = {
      id: `exp-${Date.now()}`,
      plotId: expForm.plotId,
      category: expForm.category,
      note: expForm.note.trim() || SAWAH_CATEGORIES.find((c) => c.id === expForm.category)?.label || 'Biaya sawah',
      amount: numericAmount,
      date: expForm.date || getOffsetIsoDate(0),
    };

    setSawahData((prev) => ({
      ...prev,
      expenses: [newExp, ...prev.expenses],
    }));
    setExpenseModalOpen(false);
  };

  const handleDeleteExpense = (id) => {
    setSawahData((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((item) => item.id !== id),
    }));
  };

  const openPlotModal = (plotToEdit = null) => {
    if (plotToEdit) {
      setEditingPlot(plotToEdit);
      setPlotForm({
        name: plotToEdit.name,
        lokasi: plotToEdit.lokasi || 'Indramayu',
        ownership: plotToEdit.ownership || 'milik',
        luasBata: plotToEdit.luasBata || 500,
        varietas: plotToEdit.varietas || 'Inpari 32',
        tanggalTanam: plotToEdit.tanggalTanam || getOffsetIsoDate(10),
        targetPanenHST: plotToEdit.targetPanenHST || 110,
        sewaAmount: plotToEdit.sewaAmount || 0,
        sewaPeriode: plotToEdit.sewaPeriode || 'tahun',
        musimPerTahun: plotToEdit.musimPerTahun || 2,
      });
    } else {
      setEditingPlot(null);
      setPlotForm({
        name: '',
        lokasi: 'Indramayu',
        ownership: 'milik',
        luasBata: 300,
        varietas: 'Inpari 32',
        tanggalTanam: getOffsetIsoDate(0),
        targetPanenHST: 110,
        sewaAmount: 10000000,
        sewaPeriode: 'tahun',
        musimPerTahun: 2,
      });
    }
    setPlotModalOpen(true);
  };

  const handleSavePlot = (e) => {
    e.preventDefault();
    if (!plotForm.name.trim()) return;

    const payload = {
      name: plotForm.name.trim(),
      lokasi: plotForm.lokasi.trim() || 'Indramayu',
      ownership: plotForm.ownership,
      luasBata: Math.max(1, Number(plotForm.luasBata) || 100),
      varietas: plotForm.varietas.trim() || 'Inpari 32',
      tanggalTanam: plotForm.tanggalTanam,
      targetPanenHST: Math.max(60, Number(plotForm.targetPanenHST) || 110),
      sewaAmount: plotForm.ownership === 'sewa' ? Math.max(0, Number(plotForm.sewaAmount) || 0) : 0,
      sewaPeriode: plotForm.sewaPeriode,
      musimPerTahun: Math.max(1, Number(plotForm.musimPerTahun) || 2),
    };

    if (editingPlot) {
      setSawahData((prev) => ({
        ...prev,
        plots: prev.plots.map((p) => (p.id === editingPlot.id ? { ...p, ...payload } : p)),
      }));
    } else {
      const created = {
        ...payload,
        id: `plot-${Date.now()}`,
        simTonPerBau: 5.5,
        simHargaGKP: 6600,
      };
      setSawahData((prev) => ({
        ...prev,
        plots: [...prev.plots, created],
      }));
      setSelectedPlotId(created.id);
    }

    setPlotModalOpen(false);
  };

  const handleDeletePlot = (plotId) => {
    if (plots.length <= 1) return;
    setSawahData((prev) => ({
      plots: prev.plots.filter((p) => p.id !== plotId),
      expenses: prev.expenses.filter((e) => e.plotId !== plotId),
    }));
    if (selectedPlotId === plotId) {
      setSelectedPlotId('all');
    }
  };

  const plotLookup = useMemo(() => {
    const map = {};
    plots.forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }, [plots]);

  const isProfitable = metrics.netProfit >= 0;

  return (
    <section className="bento-card p-5 lg:p-6 flex flex-col justify-between gap-4 h-full min-h-[290px] lg:min-h-0 overflow-hidden">
      {/* Header + Compact Plot Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--bg-inset)', border: '1px solid var(--border-subtle)' }}
          >
            <Sprout className="w-4 h-4" style={{ color: 'var(--accent-sawah)' }} />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold leading-tight">Monitor Sawah</h2>
            <p className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
              {formatNumber(metrics.totalBata)} bata · {formatNumber(metrics.totalBau, 2)} bau
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setSelectedPlotId('all')}
            className="px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer"
            style={{
              backgroundColor: selectedPlotId === 'all' ? 'var(--bg-card-elevated)' : 'var(--bg-inset)',
              borderColor: selectedPlotId === 'all' ? 'var(--accent-sawah)' : 'var(--border-subtle)',
              color: selectedPlotId === 'all' ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            Semua
          </button>

          {plots.map((plot) => {
            const active = selectedPlotId === plot.id;
            const isSewa = plot.ownership === 'sewa';
            return (
              <button
                key={plot.id}
                type="button"
                onClick={() => setSelectedPlotId(plot.id)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium border transition inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--bg-card-elevated)' : 'var(--bg-inset)',
                  borderColor: active
                    ? isSewa
                      ? 'var(--accent-rent)'
                      : 'var(--accent-sawah)'
                    : 'var(--border-subtle)',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: isSewa ? 'var(--accent-rent)' : 'var(--accent-sawah)' }}
                />
                <span className="max-w-[105px] truncate">{plot.name.split(' ')[0]} {plot.name.split(' ')[1] || ''}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => openPlotModal(null)}
            className="p-1.5 rounded-lg border transition hover:opacity-100 opacity-75 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-inset)', color: 'var(--text-secondary)' }}
            title="Tambah petak sawah"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Glanceable HST Strip */}
      {activePlot ? (
        (() => {
          const hst = calculateHST(activePlot.tanggalTanam);
          const phase = getRicePhaseInfo(hst, activePlot.targetPanenHST);
          const harvestDate = getEstimatedHarvestDate(activePlot.tanggalTanam, activePlot.targetPanenHST);
          const daysLeft = Math.max(0, (activePlot.targetPanenHST || 110) - hst);

          return (
            <div className="bento-inset px-4 py-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="font-mono-num text-lg font-bold px-2.5 py-0.5 rounded-lg shrink-0"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      color: 'var(--accent-sawah)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    {hst} HST
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold truncate">{phase.phase}</span>
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded shrink-0"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          color: activePlot.ownership === 'sewa' ? 'var(--accent-rent)' : 'var(--accent-sawah)',
                        }}
                      >
                        {activePlot.ownership === 'sewa' ? 'Sewa' : 'Milik'} · {activePlot.varietas}
                      </span>
                    </div>
                    <p className="text-[11px] truncate mt-0.5 flex items-center gap-1" style={{ color: 'var(--accent-primary)' }}>
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span className="truncate">{phase.reminder}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <div className="text-xs font-mono-num font-bold">H-{daysLeft}</div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {harvestDate ? formatShortDate(harvestDate.toISOString()) : '-'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openPlotModal(activePlot)}
                    className="p-1.5 rounded-lg border opacity-75 hover:opacity-100 cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    title="Edit petak"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-6 gap-1.5">
                {RICE_STAGES.map((stage, idx) => {
                  const done = idx < phase.stageIndex;
                  const current = idx === phase.stageIndex;
                  return (
                    <div key={stage} className="flex flex-col gap-1">
                      <div
                        className="h-1.5 rounded-full"
                        style={{
                          backgroundColor: current
                            ? 'var(--accent-primary)'
                            : done
                              ? 'var(--accent-sawah)'
                              : 'var(--slider-track)',
                        }}
                      />
                      <span
                        className="text-[9px] truncate"
                        style={{ color: current ? 'var(--text-primary)' : 'var(--text-muted)' }}
                      >
                        {stage}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {plots.map((plot) => {
            const hst = calculateHST(plot.tanggalTanam);
            const phase = getRicePhaseInfo(hst, plot.targetPanenHST);
            const daysLeft = Math.max(0, (plot.targetPanenHST || 110) - hst);
            const pct = Math.min(100, Math.round((hst / (plot.targetPanenHST || 110)) * 100));
            const isSewa = plot.ownership === 'sewa';

            return (
              <button
                key={plot.id}
                type="button"
                onClick={() => setSelectedPlotId(plot.id)}
                className="bento-inset px-3.5 py-2.5 text-left flex flex-col gap-1.5 hover:border-[var(--border-strong)] transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="text-[9px] font-semibold px-1.5 py-0.5 rounded uppercase shrink-0"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        color: isSewa ? 'var(--accent-rent)' : 'var(--accent-sawah)',
                      }}
                    >
                      {isSewa ? 'Sewa' : 'Milik'}
                    </span>
                    <span className="text-xs font-semibold truncate">{plot.name}</span>
                  </div>
                  <span className="font-mono-num text-sm font-bold shrink-0" style={{ color: 'var(--accent-sawah)' }}>
                    {hst} HST
                  </span>
                </div>

                <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--slider-track)' }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: isSewa ? 'var(--accent-rent)' : 'var(--accent-sawah)',
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="truncate" style={{ color: 'var(--accent-primary)' }}>
                    {phase.phase} · {phase.reminder}
                  </span>
                  <span className="font-mono-num shrink-0" style={{ color: 'var(--text-muted)' }}>
                    H-{daysLeft}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 3 Clean Glance KPI Cards (Click to Open Popups) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => setSimModalOpen(true)}
          className="bento-inset p-3.5 text-left flex flex-col justify-between gap-1 hover:border-[var(--border-strong)] transition cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Proyeksi Profit
            </span>
            <span
              className="text-[10px] font-mono-num font-bold"
              style={{ color: isProfitable ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}
            >
              ROI {metrics.roiPercent >= 0 ? '+' : ''}{formatNumber(metrics.roiPercent, 0)}%
            </span>
          </div>
          <span
            className="font-mono-num text-xl lg:text-2xl font-bold leading-tight"
            style={{ color: isProfitable ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}
          >
            {formatRupiah(metrics.netProfit, true)}
          </span>
          <span className="text-[10px] font-mono-num flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
            <span>{formatNumber(simTonPerBau, 1)}t/bau × {formatRupiah(simHargaGKP)}</span>
            <ChevronRight className="w-3 h-3 opacity-50 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setLedgerModalOpen(true)}
          className="bento-inset p-3.5 text-left flex flex-col justify-between gap-1 hover:border-[var(--border-strong)] transition cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Total Modal
            </span>
            <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
              {visibleExpenses.length} item
            </span>
          </div>
          <span className="font-mono-num text-xl lg:text-2xl font-bold leading-tight" style={{ color: 'var(--accent-primary)' }}>
            {formatRupiah(metrics.totalCost, true)}
          </span>
          <span className="text-[10px] font-mono-num flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
            <span>{formatRupiah(metrics.costPerBata)}/bata</span>
            <ChevronRight className="w-3 h-3 opacity-50 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSimModalOpen(true)}
          className="bento-inset p-3.5 text-left flex flex-col justify-between gap-1 hover:border-[var(--border-strong)] transition cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              BEP Harga GKP
            </span>
            <TrendingUp className="w-3.5 h-3.5 opacity-60" style={{ color: 'var(--accent-weather)' }} />
          </div>
          <span className="font-mono-num text-xl lg:text-2xl font-bold leading-tight">
            {formatRupiah(metrics.bepHargaGKP)}
            <span className="text-xs font-normal opacity-60">/kg</span>
          </span>
          <span className="text-[10px] font-mono-num flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
            <span>BEP {formatNumber(metrics.bepTonPerBau, 2)} ton/bau</span>
            <ChevronRight className="w-3 h-3 opacity-50 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </button>
      </div>

      {/* Compact Action Footer Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center gap-3 text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
          {metrics.milikGroup.count > 0 && (
            <span>
              <strong style={{ color: 'var(--accent-sawah)' }}>Milik:</strong> {formatRupiah(metrics.milikGroup.profit, true)}
            </span>
          )}
          {metrics.sewaGroup.count > 0 && (
            <span>
              <strong style={{ color: 'var(--accent-rent)' }}>Sewa:</strong> {formatRupiah(metrics.sewaGroup.profit, true)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSimModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <Sliders className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            Simulasi BEP
          </button>

          <button
            type="button"
            onClick={() => setLedgerModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <Layers className="w-3.5 h-3.5" style={{ color: 'var(--accent-sawah)' }} />
            Ledger Biaya
          </button>

          <button
            type="button"
            onClick={openAddExpense}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer"
            style={{
              backgroundColor: isNightTheme ? 'rgba(245,158,11,0.18)' : 'rgba(16,185,129,0.18)',
              color: isNightTheme ? '#fbbf24' : '#34d399',
              border: '1px solid var(--border-strong)',
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            Biaya
          </button>
        </div>
      </div>

      {/* ================= POPUP 1: SIMULASI PROFIT & BEP ================= */}
      {simModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSimModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-xl p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto slim-scroll"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold">
                  Simulasi Profit &amp; BEP · {activePlot ? activePlot.name : 'Semua Lahan'}
                </h3>
                <p className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  Luas aktif: {formatNumber(metrics.totalBata)} bata ({formatNumber(metrics.totalBau, 2)} bau · {formatNumber(metrics.totalM2)} m²)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSimModalOpen(false)}
                className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Interactive Sliders */}
            <div className="bento-inset p-4 flex flex-col gap-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span style={{ color: 'var(--text-secondary)' }}>Estimasi Panen (Ton GKP / Bau)</span>
                  <span className="font-mono-num text-sm font-bold">
                    {formatNumber(simTonPerBau, 1)} ton/bau{' '}
                    <span className="text-[11px] font-normal opacity-70">
                      (Total {formatNumber(metrics.estimatedTon, 2)} ton / {formatNumber(metrics.estimatedKg)} kg)
                    </span>
                  </span>
                </div>
                <input
                  type="range"
                  min="3.0"
                  max="8.0"
                  step="0.1"
                  value={simTonPerBau}
                  onChange={(e) => updateSimValues({ simTonPerBau: Number(e.target.value) })}
                  className="desk-slider"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span style={{ color: 'var(--text-secondary)' }}>Harga GKP (Gabah Kering Panen)</span>
                  <span className="font-mono-num text-sm font-bold" style={{ color: 'var(--accent-primary)' }}>
                    {formatRupiah(simHargaGKP)} / kg
                  </span>
                </div>
                <input
                  type="range"
                  min="4500"
                  max="9500"
                  step="100"
                  value={simHargaGKP}
                  onChange={(e) => updateSimValues({ simHargaGKP: Number(e.target.value) })}
                  className="desk-slider"
                />
              </div>
            </div>

            {/* Big Margin Result */}
            <div
              className="rounded-xl p-4 border flex items-center justify-between gap-3"
              style={{
                backgroundColor: 'var(--bg-inset)',
                borderColor: isProfitable ? 'var(--accent-sawah)' : 'var(--accent-danger)',
              }}
            >
              <div>
                <span className="text-[11px] uppercase tracking-wider block" style={{ color: 'var(--text-muted)' }}>
                  Proyeksi Margin Bersih
                </span>
                <span
                  className="font-mono-num text-2xl sm:text-3xl font-bold block mt-0.5"
                  style={{ color: isProfitable ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}
                >
                  {formatRupiah(metrics.netProfit)}
                </span>
              </div>
              <div className="text-right font-mono-num">
                <span
                  className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    color: isProfitable ? 'var(--accent-sawah)' : 'var(--accent-danger)',
                  }}
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  ROI {metrics.roiPercent >= 0 ? '+' : ''}{formatNumber(metrics.roiPercent, 0)}%
                </span>
                <div className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
                  Omzet {formatRupiah(metrics.grossRevenue)}
                </div>
              </div>
            </div>

            {/* Breakdown Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bento-inset p-3">
                <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Biaya Operasional</span>
                <span className="font-mono-num text-xs font-bold mt-0.5 block">{formatRupiah(metrics.operationalCost, true)}</span>
              </div>
              <div className="bento-inset p-3">
                <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Sewa / Musim</span>
                <span className="font-mono-num text-xs font-bold mt-0.5 block" style={{ color: 'var(--accent-rent)' }}>
                  {formatRupiah(metrics.rentCost, true)}
                </span>
              </div>
              <div className="bento-inset p-3">
                <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>BEP Harga GKP</span>
                <span className="font-mono-num text-xs font-bold mt-0.5 block">{formatRupiah(metrics.bepHargaGKP)}/kg</span>
              </div>
              <div className="bento-inset p-3">
                <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>BEP Tonase</span>
                <span className="font-mono-num text-xs font-bold mt-0.5 block">{formatNumber(metrics.bepTonPerBau, 2)} t/bau</span>
              </div>
            </div>

            {/* Split Comparison: Milik Sendiri vs Lahan Sewa */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="bento-inset p-3.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold" style={{ color: 'var(--accent-sawah)' }}>Lahan Milik Sendiri</span>
                  <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    {formatNumber(metrics.milikGroup.bata)} bata ({formatNumber(metrics.milikGroup.bau, 2)} bau)
                  </span>
                </div>
                <div className="flex justify-between text-[11px] font-mono-num">
                  <span style={{ color: 'var(--text-muted)' }}>Modal ({formatRupiah(metrics.milikGroup.costPerBata)}/bata)</span>
                  <span>{formatRupiah(metrics.milikGroup.totalCost)}</span>
                </div>
                <div className="flex justify-between text-[11px] font-mono-num">
                  <span style={{ color: 'var(--text-muted)' }}>BEP GKP</span>
                  <span>{formatRupiah(metrics.milikGroup.bepHarga)}/kg</span>
                </div>
                <div className="flex justify-between text-xs font-mono-num font-bold pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span>Proyeksi Profit</span>
                  <span style={{ color: 'var(--accent-sawah)' }}>{formatRupiah(metrics.milikGroup.profit)}</span>
                </div>
              </div>

              <div className="bento-inset p-3.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold" style={{ color: 'var(--accent-rent)' }}>Lahan Sewa</span>
                  <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    {formatNumber(metrics.sewaGroup.bata)} bata ({formatNumber(metrics.sewaGroup.bau, 2)} bau)
                  </span>
                </div>
                <div className="flex justify-between text-[11px] font-mono-num">
                  <span style={{ color: 'var(--text-muted)' }}>Modal + Sewa ({formatRupiah(metrics.sewaGroup.costPerBata)}/bata)</span>
                  <span>{formatRupiah(metrics.sewaGroup.totalCost)}</span>
                </div>
                <div className="flex justify-between text-[11px] font-mono-num">
                  <span style={{ color: 'var(--text-muted)' }}>BEP GKP</span>
                  <span>{formatRupiah(metrics.sewaGroup.bepHarga)}/kg</span>
                </div>
                <div className="flex justify-between text-xs font-mono-num font-bold pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span>Proyeksi Profit</span>
                  <span style={{ color: metrics.sewaGroup.profit >= 0 ? 'var(--accent-rent)' : 'var(--accent-danger)' }}>
                    {formatRupiah(metrics.sewaGroup.profit)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= POPUP 2: LEDGER BIAYA SAWAH ================= */}
      {ledgerModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLedgerModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-2xl p-5 flex flex-col gap-4 max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold">
                  Ledger Biaya Sawah · {activePlot ? activePlot.name : 'Semua Lahan'}
                </h3>
                <p className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  1 bau = {bataPerBau} bata ({formatNumber(bataPerBau * m2PerBata)} m²)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openAddExpense}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Catat Biaya
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerModalOpen(false)}
                  className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="bento-inset p-3">
                <span className="text-[10px] uppercase block" style={{ color: 'var(--text-muted)' }}>Biaya / Bata</span>
                <span className="font-mono-num text-sm font-bold">{formatRupiah(metrics.costPerBata)}</span>
              </div>
              <div className="bento-inset p-3">
                <span className="text-[10px] uppercase block" style={{ color: 'var(--text-muted)' }}>Biaya / Bau</span>
                <span className="font-mono-num text-sm font-bold">{formatRupiah(metrics.costPerBau, true)}</span>
              </div>
              <div className="bento-inset p-3">
                <span className="text-[10px] uppercase block" style={{ color: 'var(--text-muted)' }}>Total Modal</span>
                <span className="font-mono-num text-sm font-bold" style={{ color: 'var(--accent-primary)' }}>
                  {formatRupiah(metrics.totalCost)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SAWAH_CATEGORIES.map((cat) => {
                const val = metrics.byCategory[cat.id] || 0;
                if (val <= 0) return null;
                return (
                  <span
                    key={cat.id}
                    className="text-[11px] font-mono-num px-2.5 py-1 rounded-lg border"
                    style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  >
                    {cat.label.split(' ')[0]}: <strong style={{ color: 'var(--text-primary)' }}>{formatRupiah(val, true)}</strong>
                  </span>
                );
              })}
              {metrics.rentCost > 0 && (
                <span
                  className="text-[11px] font-mono-num px-2.5 py-1 rounded-lg border"
                  style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--accent-rent)', color: 'var(--accent-rent)' }}
                >
                  Sewa/musim: <strong>{formatRupiah(metrics.rentCost, true)}</strong>
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto slim-scroll pr-1 flex flex-col gap-2 min-h-[200px]">
              {visibleExpenses.length === 0 ? (
                <p className="text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Belum ada catatan biaya operasional.
                </p>
              ) : (
                visibleExpenses.map((item) => {
                  const plot = plotLookup[item.plotId];
                  const catLabel = SAWAH_CATEGORIES.find((c) => c.id === item.category)?.label.split(' ')[0] || item.category;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border"
                      style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded"
                            style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent-sawah)' }}
                          >
                            {catLabel}
                          </span>
                          <span className="text-xs font-medium truncate">{item.note}</span>
                        </div>
                        <span className="text-[10px] block mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {plot?.name || 'Petak'} · {plot?.ownership === 'sewa' ? 'Lahan Sewa' : 'Milik Sendiri'} · {formatShortDate(item.date)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num text-xs font-bold">{formatRupiah(item.amount)}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(item.id)}
                          className="opacity-45 hover:opacity-100 p-1 rounded transition cursor-pointer"
                          style={{ color: 'var(--accent-danger)' }}
                          title="Hapus catatan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= POPUP 3: CATAT BIAYA SAWAH ================= */}
      {expenseModalOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setExpenseModalOpen(false)}
        >
          <form
            onSubmit={handleSaveExpense}
            onClick={(e) => e.stopPropagation()}
            className="bento-card w-full max-w-md p-5 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">Catat Biaya Sawah</h3>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Petak Lahan</span>
                <select
                  value={expForm.plotId}
                  onChange={(e) => setExpForm((f) => ({ ...f, plotId: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs outline-none"
                  required
                >
                  {plots.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.ownership === 'sewa' ? 'Sewa' : 'Milik'})
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Kategori</span>
                <select
                  value={expForm.category}
                  onChange={(e) => setExpForm((f) => ({ ...f, category: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs outline-none"
                >
                  {SAWAH_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Nominal (Rp)</span>
                <input
                  type="number"
                  min="1000"
                  step="1000"
                  placeholder="cth: 850000"
                  value={expForm.amount}
                  onChange={(e) => setExpForm((f) => ({ ...f, amount: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs font-mono-num outline-none"
                  required
                />
              </label>

              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Tanggal</span>
                <input
                  type="date"
                  value={expForm.date}
                  onChange={(e) => setExpForm((f) => ({ ...f, date: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs font-mono-num outline-none"
                />
              </label>
            </div>

            <label className="text-xs flex flex-col gap-1">
              <span style={{ color: 'var(--text-secondary)' }}>Keterangan</span>
              <input
                type="text"
                placeholder="cth: Urea 2 sak + Phonska 1 sak"
                value={expForm.note}
                onChange={(e) => setExpForm((f) => ({ ...f, note: e.target.value }))}
                className="bento-inset px-2.5 py-2 text-xs outline-none"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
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
                Simpan Biaya
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= POPUP 4: TAMBAH / EDIT PETAK ================= */}
      {plotModalOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPlotModalOpen(false)}
        >
          <form
            onSubmit={handleSavePlot}
            onClick={(e) => e.stopPropagation()}
            className="bento-card w-full max-w-md p-5 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">
                {editingPlot ? 'Edit Petak Sawah' : 'Tambah Petak Sawah'}
              </h3>
              <button
                type="button"
                onClick={() => setPlotModalOpen(false)}
                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs flex flex-col gap-1 col-span-2">
                <span style={{ color: 'var(--text-secondary)' }}>Nama Petak</span>
                <input
                  type="text"
                  placeholder="cth: Blok Tengah"
                  value={plotForm.name}
                  onChange={(e) => setPlotForm((f) => ({ ...f, name: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs outline-none"
                  required
                />
              </label>

              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Status Kepemilikan</span>
                <select
                  value={plotForm.ownership}
                  onChange={(e) => setPlotForm((f) => ({ ...f, ownership: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs outline-none"
                >
                  <option value="milik">Milik Sendiri</option>
                  <option value="sewa">Lahan Sewa</option>
                </select>
              </label>

              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Luas (Bata)</span>
                <input
                  type="number"
                  min="1"
                  value={plotForm.luasBata}
                  onChange={(e) => setPlotForm((f) => ({ ...f, luasBata: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs font-mono-num outline-none"
                  required
                />
                <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  = {formatNumber(bataToBau(plotForm.luasBata, bataPerBau), 2)} bau · {formatNumber(bataToM2(plotForm.luasBata, m2PerBata))} m²
                </span>
              </label>

              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Varietas Padi</span>
                <input
                  type="text"
                  value={plotForm.varietas}
                  onChange={(e) => setPlotForm((f) => ({ ...f, varietas: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs outline-none"
                />
              </label>

              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Tanggal Tanam</span>
                <input
                  type="date"
                  value={plotForm.tanggalTanam}
                  onChange={(e) => setPlotForm((f) => ({ ...f, tanggalTanam: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs font-mono-num outline-none"
                  required
                />
              </label>

              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Target Panen (HST)</span>
                <input
                  type="number"
                  min="75"
                  max="150"
                  value={plotForm.targetPanenHST}
                  onChange={(e) => setPlotForm((f) => ({ ...f, targetPanenHST: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs font-mono-num outline-none"
                />
              </label>

              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Lokasi</span>
                <input
                  type="text"
                  value={plotForm.lokasi}
                  onChange={(e) => setPlotForm((f) => ({ ...f, lokasi: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs outline-none"
                />
              </label>
            </div>

            {plotForm.ownership === 'sewa' && (
              <div className="bento-inset p-3 grid grid-cols-3 gap-2">
                <label className="text-xs flex flex-col gap-1 col-span-2">
                  <span style={{ color: 'var(--text-secondary)' }}>Biaya Sewa (Rp)</span>
                  <input
                    type="number"
                    min="0"
                    step="100000"
                    value={plotForm.sewaAmount}
                    onChange={(e) => setPlotForm((f) => ({ ...f, sewaAmount: e.target.value }))}
                    className="bento-card px-2.5 py-1.5 text-xs font-mono-num outline-none"
                  />
                </label>
                <label className="text-xs flex flex-col gap-1">
                  <span style={{ color: 'var(--text-secondary)' }}>Periode</span>
                  <select
                    value={plotForm.sewaPeriode}
                    onChange={(e) => setPlotForm((f) => ({ ...f, sewaPeriode: e.target.value }))}
                    className="bento-card px-2 py-1.5 text-xs outline-none"
                  >
                    <option value="tahun">/ Tahun</option>
                    <option value="musim">/ Musim</option>
                  </select>
                </label>
                {plotForm.sewaPeriode === 'tahun' && (
                  <label className="text-[11px] flex items-center justify-between col-span-3 pt-1">
                    <span style={{ color: 'var(--text-muted)' }}>Dibagi berapa musim tanam per tahun?</span>
                    <input
                      type="number"
                      min="1"
                      max="3"
                      value={plotForm.musimPerTahun}
                      onChange={(e) => setPlotForm((f) => ({ ...f, musimPerTahun: e.target.value }))}
                      className="bento-card w-16 px-2 py-1 text-xs font-mono-num text-center outline-none"
                    />
                  </label>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              {editingPlot && plots.length > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    handleDeletePlot(editingPlot.id);
                    setPlotModalOpen(false);
                  }}
                  className="text-xs inline-flex items-center gap-1 cursor-pointer"
                  style={{ color: 'var(--accent-danger)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Petak
                </button>
              ) : (
                <span />
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPlotModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-xs border cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                >
                  Simpan Petak
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
