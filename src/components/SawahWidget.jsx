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
  Wheat,
  CalendarRange,
  ClipboardList,
  HandCoins,
  BookOpen,
  FileSpreadsheet,
  ShieldCheck,
  Check,
  SearchCheck,
  Calculator,
  Download,
  ChevronDown,
  Copy,
  CheckCheck,
} from 'lucide-react';
import { SAWAH_CATEGORIES, FINANCE_POTS } from '../data/defaultData';
import HarvestModal from './HarvestModal';
import SeasonCompareModal from './SeasonCompareModal';
import SawahLogModal from './SawahLogModal';
import SawahKasbonModal from './SawahKasbonModal';
import SawahGuideModal from './SawahGuideModal';
import SeasonReportModal from './SeasonReportModal';
import SawahToolsModal from './SawahToolsModal';
import {
  formatRupiah,
  formatNumber,
  formatShortDate,
  calculateHST,
  getPlotHst,
  formatHstLabel,
  getEstimatedHarvestDate,
  getRicePhaseInfo,
  bataToBau,
  bataToM2,
  getPlotSeasonRent,
  getOffsetIsoDate,
  gkpToGkg,
  getHstSopChecklist,
  downloadCsv,
  PANTURA_VARIETIES,
} from '../utils/format';

const RICE_STAGES = ['Vegetatif', 'Anakan', 'Primordia', 'Bunting', 'Masak', 'Panen'];

const RAB_BENCHMARKS_INDRAMAYU = [
  { id: 'bibit', label: 'Bibit', note: 'RAB Standar Bibit Unggul', perBau: 300000 },
  { id: 'pupuk', label: 'Pupuk (Subsidi)', note: 'RAB Standar Urea + Phonska', perBau: 728000 },
  { id: 'obat', label: 'Obat / Pestisida', note: 'RAB Standar Pengendalian OPT', perBau: 1500000 },
  { id: 'traktor', label: 'Traktor / Olah', note: 'RAB Standar Olah Tanah', perBau: 1100000 },
  { id: 'upah', label: 'Upah / Tandur / Matun', note: 'RAB Standar Tenaga Kerja', perBau: 3650000 },
  { id: 'irigasi', label: 'Irigasi / Pompa', note: 'RAB Standar Air & Pompa', perBau: 600000 },
  { id: 'panen', label: 'Panen / Combine', note: 'RAB Standar Combine Harvester', perBau: 2800000 },
];

const BEP_SCENARIOS = [
  { id: 'pesimis', label: 'Pesimis', tonPerBau: 4.5, hargaGKP: 6500, color: 'var(--accent-danger)' },
  { id: 'normal', label: 'Normal', tonPerBau: 5.5, hargaGKP: 6800, color: 'var(--accent-primary)' },
  { id: 'optimis', label: 'Optimis', tonPerBau: 6.5, hargaGKP: 7200, color: 'var(--accent-sawah)' },
];

function formatPlotLabel(name) {
  const cleaned = String(name || '')
    .replace(/\s*\((sewa|milik)\)\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Petak';
  return cleaned
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

export default React.memo(function SawahWidget({
  sawahData,
  setSawahData,
  settings,
  onUpdateSettings,
  onNotifyUndo,
  transactions = [],
  onAddRealExpense,
  onRemoveRealExpense,
  financePots,
  isNightTheme,
  compact = false,
}) {
  const { plots, expenses } = sawahData;
  const seasons = useMemo(
    () =>
      Array.isArray(sawahData.seasons) && sawahData.seasons.length > 0
        ? sawahData.seasons
        : [{ id: 'mt-2026-1', name: 'MT 1 2026 (Rendeng)', startDate: '', note: '' }],
    [sawahData.seasons]
  );
  const firstSeasonId = seasons[0].id;
  const activeSeasonId =
    seasons.some((s) => s.id === sawahData.activeSeasonId) ? sawahData.activeSeasonId : firstSeasonId;
  const activeSeason = seasons.find((s) => s.id === activeSeasonId) || seasons[0];

  const [selectedPlotId, setSelectedPlotId] = useState('all');
  const [simModeAll, setSimModeAll] = useState('global'); // 'global' | 'perPlot'
  const [globalSimTonPerBau, setGlobalSimTonPerBau] = useState(5.5);
  const [globalSimHargaGKP, setGlobalSimHargaGKP] = useState(6600);

  // Pop-Up Modals
  const [simModalOpen, setSimModalOpen] = useState(false);
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [plotModalOpen, setPlotModalOpen] = useState(false);
  const [harvestModalOpen, setHarvestModalOpen] = useState(false);
  const [seasonModalOpen, setSeasonModalOpen] = useState(false);
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logModalMode, setLogModalMode] = useState('pengecekan');
  const [kasbonModalOpen, setKasbonModalOpen] = useState(false);
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [toolsModalOpen, setToolsModalOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [sopPlotOverrideId, setSopPlotOverrideId] = useState('');
  const [kaGkp, setKaGkp] = useState(24);
  const [kaGkg, setKaGkg] = useState(14);
  const [shareBasis, setShareBasis] = useState('net'); // 'net' | 'gross'
  const [mySharePct, setMySharePct] = useState(600 / 7);
  const [targetCapitalInput, setTargetCapitalInput] = useState('');
  const [simAdvancedOpen, setSimAdvancedOpen] = useState(false);
  const simExtra = settings?.simExtraParams || {};
  const rafaksiPct = simExtra.rafaksiPct ?? 0;
  const bawonPct = simExtra.bawonPct ?? 0;
  const angkutPerKarung = simExtra.angkutPerKarung ?? 0;
  const contingencyPct = simExtra.contingencyPct ?? 0;
  const targetProfitInput = simExtra.targetProfitInput ?? '';
  const updateSimExtra = (patch) => {
    if (!onUpdateSettings) return;
    onUpdateSettings({ simExtraParams: { ...(settings?.simExtraParams || {}), ...patch } });
  };
  const setRafaksiPct = (v) => updateSimExtra({ rafaksiPct: v });
  const setBawonPct = (v) => updateSimExtra({ bawonPct: v });
  const setAngkutPerKarung = (v) => updateSimExtra({ angkutPerKarung: v });
  const setContingencyPct = (v) => updateSimExtra({ contingencyPct: v });
  const setTargetProfitInput = (v) => updateSimExtra({ targetProfitInput: v });
  const [waCopied, setWaCopied] = useState(false);
  const [editingPlot, setEditingPlot] = useState(null);

  const [expForm, setExpForm] = useState({
    plotId: plots[0]?.id || '',
    category: 'pupuk',
    customCategory: '',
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
    stageOverride: '',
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

  const seasonExpenses = useMemo(
    () => expenses.filter((e) => (e.seasonId || firstSeasonId) === activeSeasonId),
    [expenses, activeSeasonId, firstSeasonId]
  );

  const visibleExpenses = useMemo(
    () =>
      seasonExpenses
        .filter((e) => visiblePlotIds.has(e.plotId))
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [seasonExpenses, visiblePlotIds]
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

    let estimatedTon = totalBau * simTonPerBau;
    let estimatedKg = estimatedTon * 1000;
    let grossRevenue = estimatedKg * simHargaGKP;
    if (!activePlot && simModeAll === 'perPlot') {
      estimatedKg = visiblePlots.reduce((s, p) => {
        const pBau = bataToBau(Number(p.luasBata) || 0, bataPerBau);
        const pTon = p.simTonPerBau ?? globalSimTonPerBau;
        return s + pBau * pTon * 1000;
      }, 0);
      estimatedTon = estimatedKg / 1000;
      grossRevenue = visiblePlots.reduce((s, p) => {
        const pBau = bataToBau(Number(p.luasBata) || 0, bataPerBau);
        const pTon = p.simTonPerBau ?? globalSimTonPerBau;
        const pHarga = p.simHargaGKP ?? globalSimHargaGKP;
        return s + pBau * pTon * 1000 * pHarga;
      }, 0);
    }
    const effectiveHargaGKP = estimatedKg > 0 ? grossRevenue / estimatedKg : simHargaGKP;
    const netProfit = grossRevenue - totalCost;
    const roiPercent = totalCost > 0 ? (netProfit / totalCost) * 100 : 0;

    const bepHargaGKP = estimatedKg > 0 ? totalCost / estimatedKg : 0;
    const bepKg = effectiveHargaGKP > 0 ? totalCost / effectiveHargaGKP : 0;
    const bepTonPerBau = totalBau > 0 ? bepKg / 1000 / totalBau : 0;

    // Parameter Lanjutan (Rafaksi, Bawon, Ongkos Angkut, Dana Cadangan)
    const rafPct = Math.max(0, Math.min(30, Number(rafaksiPct) || 0));
    const bwPct = Math.max(0, Math.min(40, Number(bawonPct) || 0));
    const sellFactor = (1 - rafPct / 100) * (1 - bwPct / 100);
    const sellableKg = estimatedKg * sellFactor;
    const karungCount = sellableKg > 0 ? Math.ceil(sellableKg / 55) : 0;
    const angkutCost = karungCount * Math.max(0, Number(angkutPerKarung) || 0);
    const contingencyCost = Math.round(operationalCost * (Math.max(0, Number(contingencyPct) || 0) / 100));
    const hasExtraParams = rafPct > 0 || bwPct > 0 || angkutCost > 0 || contingencyCost > 0;
    const adjCost = totalCost + angkutCost + contingencyCost;
    const adjRevenue = sellableKg * effectiveHargaGKP;
    const adjProfit = adjRevenue - adjCost;
    const adjRoi = adjCost > 0 ? (adjProfit / adjCost) * 100 : 0;
    const adjBepHarga = sellableKg > 0 ? adjCost / sellableKg : 0;
    const adjBepTonPerBau = totalBau > 0 && effectiveHargaGKP > 0 && sellFactor > 0
      ? (adjCost / (effectiveHargaGKP * sellFactor)) / 1000 / totalBau
      : 0;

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
      const grpPlots = visiblePlots.filter((p) => p.ownership === ownershipType);
      const grpIds = new Set(grpPlots.map((p) => p.id));
      const grpBata = grpPlots.reduce((s, p) => s + (Number(p.luasBata) || 0), 0);
      const grpBau = bataToBau(grpBata, bataPerBau);
      const grpOpCost = visibleExpenses
        .filter((e) => grpIds.has(e.plotId))
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
      const grpRent = grpPlots.reduce((s, p) => s + getPlotSeasonRent(p), 0);
      const grpTotalCost = grpOpCost + grpRent;
      const grpRevenue =
        !activePlot && simModeAll === 'perPlot'
          ? grpPlots.reduce((s, p) => {
              const pBau = bataToBau(Number(p.luasBata) || 0, bataPerBau);
              return s + pBau * (p.simTonPerBau ?? globalSimTonPerBau) * 1000 * (p.simHargaGKP ?? globalSimHargaGKP);
            }, 0)
          : grpBau * simTonPerBau * 1000 * simHargaGKP;
      const grpEstKg =
        !activePlot && simModeAll === 'perPlot'
          ? grpPlots.reduce((s, p) => {
              const pBau = bataToBau(Number(p.luasBata) || 0, bataPerBau);
              return s + pBau * (p.simTonPerBau ?? globalSimTonPerBau) * 1000;
            }, 0)
          : grpBau * simTonPerBau * 1000;
      const grpProfit = grpRevenue - grpTotalCost;
      const grpBepHarga = grpEstKg > 0 ? grpTotalCost / grpEstKg : 0;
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
      effectiveHargaGKP,
      netProfit,
      roiPercent,
      bepHargaGKP,
      bepKg,
      bepTonPerBau,
      sellableKg,
      karungCount,
      angkutCost,
      contingencyCost,
      hasExtraParams,
      adjCost,
      adjRevenue,
      adjProfit,
      adjRoi,
      adjBepHarga,
      adjBepTonPerBau,
      sellFactor,
      byCategory,
      milikGroup: computeGroup('milik'),
      sewaGroup: computeGroup('sewa'),
    };
  }, [visiblePlots, visibleExpenses, activePlot, simModeAll, globalSimTonPerBau, globalSimHargaGKP, bataPerBau, m2PerBata, simTonPerBau, simHargaGKP, rafaksiPct, bawonPct, angkutPerKarung, contingencyPct]);

  // Pengeluaran RIIL = transaksi expense di dompet Sawah (Keuangan), terpisah dari RAB
  const sawahPotIds = useMemo(() => {
    const pots = Array.isArray(financePots) && financePots.length > 0 ? financePots : FINANCE_POTS;
    return new Set(
      pots
        .filter((p) => p.id === 'sawah' || /sawah|tani|padi/i.test(`${p.id} ${p.label || ''}`))
        .map((p) => p.id)
    );
  }, [financePots]);

  const realSawah = useMemo(() => {
    const start = activeSeason?.startDate || '';
    let total = 0;
    let count = 0;
    let plotTotal = 0;
    let plotCount = 0;
    let unassignedTotal = 0;
    let unassignedCount = 0;
    (transactions || []).forEach((t) => {
      if (t.type !== 'expense') return;
      if (!sawahPotIds.has(t.pot)) return;
      if (start && (t.date || '') < start) return;
      const amt = Number(t.amount) || 0;
      total += amt;
      count += 1;
      if (activePlot && t.plotId === activePlot.id) {
        plotTotal += amt;
        plotCount += 1;
      } else if (!t.plotId) {
        unassignedTotal += amt;
        unassignedCount += 1;
      }
    });
    return { total, count, plotTotal, plotCount, unassignedTotal, unassignedCount };
  }, [transactions, sawahPotIds, activeSeason, activePlot]);

  // RAB seluruh blok (operasional + sewa musim) untuk dibandingkan dengan pengeluaran riil
  const rabAllBlocks = useMemo(() => {
    const op = seasonExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const rent = plots.reduce((s, p) => s + getPlotSeasonRent(p), 0);
    return op + rent;
  }, [seasonExpenses, plots]);

  // Rincian per blok: estimasi hasil dibagi sesuai persentase keterwakilan luas
  const blockBreakdown = useMemo(() => {
    const totalBataAll = plots.reduce((s, p) => s + (Number(p.luasBata) || 0), 0);
    if (!totalBataAll || plots.length === 0) return [];
    const totalKgAll = metrics.estimatedKg;
    return plots.map((p) => {
      const bata = Number(p.luasBata) || 0;
      const bau = bataToBau(bata, bataPerBau);
      const share = bata / totalBataAll;
      const kg =
        !activePlot && simModeAll === 'perPlot'
          ? bau * (p.simTonPerBau ?? globalSimTonPerBau) * 1000
          : totalKgAll * share;
      const plotHarga =
        !activePlot && simModeAll === 'perPlot'
          ? p.simHargaGKP ?? globalSimHargaGKP
          : simHargaGKP;
      const opCost = seasonExpenses
        .filter((e) => e.plotId === p.id)
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
      const rent = getPlotSeasonRent(p);
      const cost = opCost + rent;
      const revenue = kg * plotHarga;
      return {
        id: p.id,
        name: p.name,
        ownership: p.ownership,
        bata,
        bau,
        share,
        kg,
        ton: kg / 1000,
        opCost,
        rent,
        cost,
        revenue,
        profit: revenue - cost,
        bepHarga: kg > 0 ? cost / kg : 0,
      };
    });
  }, [plots, seasonExpenses, metrics.estimatedKg, activePlot, simModeAll, globalSimTonPerBau, globalSimHargaGKP, simHargaGKP, bataPerBau]);

  const openAddExpense = (expToEdit = null) => {
    if (expToEdit) {
      const isPreset = SAWAH_CATEGORIES.some((c) => c.id === expToEdit.category);
      setEditingExpense(expToEdit);
      setExpForm({
        plotId: expToEdit.plotId,
        category: isPreset ? expToEdit.category : 'lainnya',
        customCategory: isPreset ? '' : expToEdit.category,
        note: expToEdit.note || '',
        amount: String(expToEdit.amount || ''),
        date: expToEdit.date || getOffsetIsoDate(0),
      });
    } else {
      setEditingExpense(null);
      setExpForm({
        plotId: activePlot?.id || plots[0]?.id || '',
        category: 'pupuk',
        customCategory: '',
        note: '',
        amount: '',
        date: getOffsetIsoDate(0),
      });
    }
    setExpenseModalOpen(true);
  };

  const handleSaveExpense = (e) => {
    e.preventDefault();
    const numericAmount = Number(String(expForm.amount).replace(/[^\d]/g, ''));
    if (!expForm.plotId || !numericAmount) return;

    const finalCategory =
      expForm.category === 'lainnya' && expForm.customCategory.trim()
        ? expForm.customCategory.trim()
        : expForm.category;
    const presetLabel = SAWAH_CATEGORIES.find((c) => c.id === finalCategory)?.label;

    if (editingExpense) {
      setSawahData((prev) => ({
        ...prev,
        expenses: (prev.expenses || []).map((item) =>
          item.id === editingExpense.id
            ? {
                ...item,
                seasonId: item.seasonId || activeSeasonId,
                plotId: expForm.plotId,
                category: finalCategory,
                note: expForm.note.trim() || presetLabel || finalCategory,
                amount: numericAmount,
                date: expForm.date || getOffsetIsoDate(0),
              }
            : item
        ),
      }));
    } else {
      const newExp = {
        id: `exp-${Date.now()}`,
        seasonId: activeSeasonId,
        plotId: expForm.plotId,
        category: finalCategory,
        note: expForm.note.trim() || presetLabel || finalCategory,
        amount: numericAmount,
        date: expForm.date || getOffsetIsoDate(0),
      };
      setSawahData((prev) => ({
        ...prev,
        expenses: [newExp, ...(prev.expenses || [])],
      }));
    }

    setEditingExpense(null);
    setExpenseModalOpen(false);
  };

  const handleAutoFillRab = () => {
    const targetPlot = activePlot || plots[0];
    if (!targetPlot) return;
    const bau = bataToBau(Number(targetPlot.luasBata) || 0, bataPerBau);
    if (bau <= 0) return;
    const existingCats = new Set(
      seasonExpenses
        .filter((e) => e.plotId === targetPlot.id)
        .map((e) => e.category)
    );
    const today = getOffsetIsoDate(0);
    const newItems = RAB_BENCHMARKS_INDRAMAYU
      .filter((b) => !existingCats.has(b.id))
      .map((b, idx) => ({
        id: `exp-rab-${Date.now()}-${idx}`,
        seasonId: activeSeasonId,
        plotId: targetPlot.id,
        category: b.id,
        note: `${b.note} (${formatNumber(bau, 2)} bau)`,
        amount: Math.round((b.perBau * bau) / 1000) * 1000,
        date: today,
      }));
    if (newItems.length === 0) return;
    setSawahData((prev) => ({
      ...prev,
      expenses: [...newItems, ...(prev.expenses || [])],
    }));
    if (onNotifyUndo) {
      const addedIds = new Set(newItems.map((i) => i.id));
      onNotifyUndo(`${newItems.length} pos RAB standar ditambahkan ke ${formatPlotLabel(targetPlot.name)}`, () => {
        setSawahData((prev) => ({
          ...prev,
          expenses: (prev.expenses || []).filter((e) => !addedIds.has(e.id)),
        }));
      });
    }
  };

  const handlePayRabItem = (item) => {
    if (!onAddRealExpense || !item) return;
    const plot = plotLookup[item.plotId];
    const txId = `fin-rab-${Date.now()}`;
    const tx = {
      id: txId,
      type: 'expense',
      pot: Array.from(sawahPotIds)[0] || 'sawah',
      plotId: item.plotId,
      rabId: item.id,
      amount: Number(item.amount) || 0,
      note: `[RAB] ${item.note || item.category}${plot ? ` (${formatPlotLabel(plot.name)})` : ''}`,
      date: getOffsetIsoDate(0),
    };
    onAddRealExpense(tx);
    if (onNotifyUndo) {
      onNotifyUndo(`Dicatat ke Dompet Sawah: ${formatRupiah(item.amount)}`, () => {
        if (onRemoveRealExpense) onRemoveRealExpense(txId);
      });
    }
  };

  const handleCopyWaSummary = async () => {
    const title = activePlot ? formatPlotLabel(activePlot.name) : `Semua Lahan (${plots.length} petak)`;
    const pctMe = Math.max(0, Math.min(100, Number(mySharePct) || 0));
    const pctPartner = Math.max(0, 100 - pctMe);
    const lines = [
      `*SIMULASI RAB & BEP — ${activeSeason.name}*`,
      `Target: ${title}`,
      `Luas: ${formatNumber(metrics.totalBata)} bata (${formatNumber(metrics.totalBau, 2)} bau)`,
      ``,
      `• RAB Operasional: ${formatRupiah(metrics.operationalCost)}`,
      `• Sewa / Musim: ${formatRupiah(metrics.rentCost)}`,
      `• *Total RAB: ${formatRupiah(metrics.totalCost)}*`,
      `• Pengeluaran Riil: ${formatRupiah(activePlot ? realSawah.plotTotal : realSawah.total)}`,
      ``,
      `• Estimasi Panen: ${formatNumber(metrics.estimatedTon, 2)} ton GKP (${formatNumber(metrics.estimatedKg, 0)} kg)`,
      `• Harga GKP: ${formatRupiah(metrics.effectiveHargaGKP)}/kg`,
      `• Omzet Kotor: ${formatRupiah(metrics.grossRevenue)}`,
      `• BEP Harga: ${formatRupiah(metrics.bepHargaGKP)}/kg | BEP Ton: ${formatNumber(metrics.bepTonPerBau, 2)} t/bau`,
      `• *Proyeksi Profit: ${formatRupiah(metrics.netProfit)}* (ROI ${metrics.roiPercent >= 0 ? '+' : ''}${formatNumber(metrics.roiPercent, 0)}%)`,
    ];
    if (!activePlot && blockBreakdown.length > 1) {
      lines.push('', `*Pembagian per Blok (Saya ${formatNumber(pctMe, 1)}% / Partner ${formatNumber(pctPartner, 1)}%):*`);
      blockBreakdown.forEach((b) => {
        const mineKg = b.kg * (pctMe / 100);
        const partnerKg = b.kg - mineKg;
        lines.push(
          `- ${formatPlotLabel(b.name)} (${formatNumber(b.share * 100, 1)}%): ${formatNumber(b.ton, 2)} t | Saya ${formatNumber(mineKg, 0)} kg · Partner ${formatNumber(partnerKg, 0)} kg | Profit ${formatRupiah(b.profit)}`
        );
      });
    }
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setWaCopied(true);
    setTimeout(() => setWaCopied(false), 2200);
  };

  const handleDeleteExpense = (id) => {
    const removed = (sawahData.expenses || []).find((item) => item.id === id);
    setSawahData((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((item) => item.id !== id),
    }));
    if (removed && onNotifyUndo) {
      onNotifyUndo(`Pos RAB "${removed.note || removed.category}" dihapus`, () => {
        setSawahData((prev) => ({
          ...prev,
          expenses: [removed, ...(prev.expenses || [])],
        }));
      });
    }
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
        stageOverride: plotToEdit.stageOverride || '',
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
        stageOverride: 'pra-tanam',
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
      stageOverride: plotForm.stageOverride || '',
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
      ...prev,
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

  // SOP Checklist & Season Meta (e-RDKK / AUTP / HPP Bulog)
  const sopPlot =
    selectedPlotId !== 'all'
      ? plots.find((p) => p.id === selectedPlotId) || plots[0] || null
      : plots.find((p) => p.id === sopPlotOverrideId) || plots[0] || null;
  const sopHst = sopPlot ? getPlotHst(sopPlot) : 0;
  const sopTasks = useMemo(() => getHstSopChecklist(sopHst), [sopHst]);
  const sopChecks = sawahData.sopChecks || {};
  const seasonMeta = (sawahData.seasonMeta && sawahData.seasonMeta[activeSeasonId]) || {};
  const autpPremiRp = Math.round((metrics.totalM2 / 10000) * 180000);
  const hppMargin = 6500 - (Number(metrics.bepHargaGKP) || 0);

  const toggleSopTask = (task) => {
    if (!sopPlot) return;
    const key = `${activeSeasonId}:${sopPlot.id}:${task.id}`;
    const nextChecked = !sopChecks[key];
    setSawahData((prev) => {
      const nextChecks = { ...(prev.sopChecks || {}), [key]: nextChecked };
      let nextLogs = prev.logs || [];
      if (nextChecked) {
        const logEntry = {
          id: `log-sop-${Date.now()}`,
          seasonId: activeSeasonId,
          plotId: sopPlot.id,
          date: getOffsetIsoDate(0),
          hst: sopHst,
          type: task.type === 'pupuk' ? 'pupuk' : task.type === 'semprot' ? 'semprot' : 'lainnya',
          product: task.title,
          dose: 'SOP HST',
          note: task.detail,
        };
        nextLogs = [logEntry, ...nextLogs];
      }
      return { ...prev, sopChecks: nextChecks, logs: nextLogs };
    });
  };

  const toggleSeasonMeta = (field) => {
    setSawahData((prev) => ({
      ...prev,
      seasonMeta: {
        ...(prev.seasonMeta || {}),
        [activeSeasonId]: {
          ...((prev.seasonMeta && prev.seasonMeta[activeSeasonId]) || {}),
          [field]: !((prev.seasonMeta && prev.seasonMeta[activeSeasonId] && prev.seasonMeta[activeSeasonId][field]) || false),
        },
      },
    }));
  };

  return (
    <section
      className={`bento-card flex flex-col justify-start h-full ${
        compact ? 'p-2.5 sm:p-3 gap-2' : 'p-4 gap-2.5'
      }`}
    >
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
            <div className="flex items-center gap-1.5">
              <h2 className="font-display text-sm font-semibold leading-tight">Monitor Sawah</h2>
              <button
                type="button"
                onClick={() => setSeasonModalOpen(true)}
                className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md border transition hover:border-[var(--accent-primary)] cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--accent-primary)',
                }}
                title="Ganti musim tanam atau bandingkan biaya antar musim"
              >
                <CalendarRange className="w-2.5 h-2.5" />
                <span className="max-w-[120px] truncate">{activeSeason.name}</span>
              </button>
            </div>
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
                <span className="max-w-[105px] truncate">{formatPlotLabel(plot.name)}</span>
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
          const hst = getPlotHst(activePlot);
          const isPraTanam = hst < 0;
          const phase = getRicePhaseInfo(hst, activePlot.targetPanenHST);
          const harvestDate = isPraTanam ? null : getEstimatedHarvestDate(activePlot.tanggalTanam, activePlot.targetPanenHST);
          const daysLeft = isPraTanam ? Math.abs(hst) : Math.max(0, (activePlot.targetPanenHST || 110) - hst);

          return (
            <div className="bento-inset px-4 py-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="font-mono-num text-lg font-bold px-2.5 py-0.5 rounded-lg shrink-0"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      color: isPraTanam ? 'var(--accent-primary)' : 'var(--accent-sawah)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    {formatHstLabel(hst)}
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
                    <div className="text-xs font-mono-num font-bold">
                      {isPraTanam
                        ? activePlot.stageOverride === 'pra-tanam'
                          ? 'Olah Lahan'
                          : `Tanam H-${daysLeft}`
                        : `H-${daysLeft}`}
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {isPraTanam ? 'Belum tanam' : harvestDate ? formatShortDate(harvestDate.toISOString()) : '-'}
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
            const hst = getPlotHst(plot);
            const isPraTanam = hst < 0;
            const phase = getRicePhaseInfo(hst, plot.targetPanenHST);
            const daysLeft = isPraTanam ? Math.abs(hst) : Math.max(0, (plot.targetPanenHST || 110) - hst);
            const pct = isPraTanam ? 0 : Math.min(100, Math.round((hst / (plot.targetPanenHST || 110)) * 100));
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
                    <span className="text-xs font-semibold truncate">{formatPlotLabel(plot.name)}</span>
                  </div>
                  <span className="font-mono-num text-sm font-bold shrink-0" style={{ color: isPraTanam ? 'var(--accent-primary)' : 'var(--accent-sawah)' }}>
                    {formatHstLabel(hst)}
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
                    {isPraTanam
                      ? plot.stageOverride === 'pra-tanam'
                        ? 'Olah Lahan'
                        : `Tanam H-${daysLeft}`
                      : `H-${daysLeft}`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 3 Clean Glance KPI Cards (Click to Open Popups) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setSimModalOpen(true)}
          className="bento-inset px-3 py-2.5 text-left flex flex-col justify-between gap-0.5 hover:border-[var(--border-strong)] transition cursor-pointer group"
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
            className="privacy-val font-mono-num text-lg lg:text-xl font-bold leading-tight"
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
          className="bento-inset px-3 py-2.5 text-left flex flex-col justify-between gap-0.5 hover:border-[var(--border-strong)] transition cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Total RAB Modal
            </span>
            <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
              {visibleExpenses.length} pos
            </span>
          </div>
          <span className="privacy-val font-mono-num text-lg lg:text-xl font-bold leading-tight" style={{ color: 'var(--accent-primary)' }}>
            {formatRupiah(metrics.totalCost)}
          </span>
          <span className="text-[10px] font-mono-num flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
            <span>{formatRupiah(metrics.costPerBata)}/bata · RAB</span>
            <ChevronRight className="w-3 h-3 opacity-50 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSimModalOpen(true)}
          className="bento-inset px-3 py-2.5 text-left flex flex-col justify-between gap-0.5 hover:border-[var(--border-strong)] transition cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              BEP Harga GKP
            </span>
            <TrendingUp className="w-3.5 h-3.5 opacity-60" style={{ color: 'var(--accent-weather)' }} />
          </div>
          <span className="privacy-val font-mono-num text-lg lg:text-xl font-bold leading-tight">
            {formatRupiah(metrics.bepHargaGKP)}
            <span className="text-xs font-normal opacity-60">/kg</span>
          </span>
          <span className="text-[10px] font-mono-num flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
            <span>BEP {formatNumber(metrics.bepTonPerBau, 2)} ton/bau</span>
            <ChevronRight className="w-3 h-3 opacity-50 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </button>
      </div>

      {/* Checklist SOP Otomatis Sesuai HST + Status e-RDKK / AUTP / HPP Bulog */}
      {sopPlot && (
        <div className="bento-inset px-2.5 py-2 flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                <CheckCircle2 className="w-3 h-3" style={{ color: 'var(--accent-sawah)' }} />
                {selectedPlotId === 'all' && plots.length > 1
                  ? 'SOP Blok:'
                  : `SOP ${formatPlotLabel(sopPlot.name)}`}
              </span>
              {selectedPlotId === 'all' && plots.length > 1 && (
                <div className="inline-flex items-center gap-1">
                  {plots.map((pl) => {
                    const active = pl.id === sopPlot.id;
                    const pHst = getPlotHst(pl);
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => setSopPlotOverrideId(pl.id)}
                        className="px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer transition"
                        style={{
                          backgroundColor: active ? 'var(--bg-card-elevated)' : 'var(--bg-card)',
                          borderColor: active ? 'var(--accent-sawah)' : 'var(--border-subtle)',
                          color: active ? 'var(--accent-sawah)' : 'var(--text-secondary)',
                        }}
                      >
                        {formatPlotLabel(pl.name)} · {formatHstLabel(pHst)}
                      </button>
                    );
                  })}
                </div>
              )}
              <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                (centang = masuk Jurnal)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => toggleSeasonMeta('erdkk')}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border cursor-pointer transition"
                style={{
                  backgroundColor: seasonMeta.erdkk ? 'var(--bg-card-elevated)' : 'var(--bg-card)',
                  borderColor: seasonMeta.erdkk ? 'var(--accent-sawah)' : 'var(--border-subtle)',
                  color: seasonMeta.erdkk ? 'var(--accent-sawah)' : 'var(--text-muted)',
                }}
                title="Klik untuk tandai pendaftaran pupuk subsidi e-RDKK / iPubers 2026 (Urea Rp 1.800 / Phonska Rp 1.840)"
              >
                <ShieldCheck className="w-3 h-3" />
                e-RDKK {seasonMeta.erdkk ? '✓' : ''}
              </button>
              <button
                type="button"
                onClick={() => toggleSeasonMeta('autp')}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border cursor-pointer transition"
                style={{
                  backgroundColor: seasonMeta.autp ? 'var(--bg-card-elevated)' : 'var(--bg-card)',
                  borderColor: seasonMeta.autp ? 'var(--accent-weather)' : 'var(--border-subtle)',
                  color: seasonMeta.autp ? 'var(--accent-weather)' : 'var(--text-muted)',
                }}
                title={`Klik untuk tandai Asuransi AUTP (Premi est. ${formatRupiah(autpPremiRp)} · Klaim Puso Rp 6jt/ha)`}
              >
                <ShieldCheck className="w-3 h-3" />
                AUTP {seasonMeta.autp ? '✓' : `(${formatRupiah(autpPremiRp, true)})`}
              </button>
              <span
                className="px-2 py-0.5 rounded-md text-[10px] font-mono-num font-medium border"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: hppMargin >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)',
                  color: hppMargin >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)',
                }}
                title="Perbandingan BEP kamu dengan HPP Bulog GKP Rp6.500/kg"
              >
                HPP Bulog: {hppMargin >= 0 ? `+${formatRupiah(hppMargin)}/kg aman` : `${formatRupiah(hppMargin)}/kg`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
            {sopTasks.map((task) => {
              const key = `${activeSeasonId}:${sopPlot.id}:${task.id}`;
              const done = Boolean(sopChecks[key]);
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => toggleSopTask(task)}
                  className="bento-card px-2 py-1.5 text-left flex items-start gap-1.5 cursor-pointer transition hover:border-[var(--border-strong)]"
                  style={{ opacity: done ? 0.65 : 1 }}
                  title={task.detail}
                >
                  <span
                    className="mt-0.5 w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border"
                    style={{
                      backgroundColor: done ? 'var(--accent-sawah)' : 'transparent',
                      borderColor: done ? 'var(--accent-sawah)' : 'var(--border-strong)',
                      color: '#04120c',
                    }}
                  >
                    {done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </span>
                  <span className="min-w-0">
                    <span className={`text-[11px] font-medium block leading-tight ${done ? 'line-through' : ''}`}>
                      {task.title}
                    </span>
                    <span className="text-[10px] block truncate" style={{ color: 'var(--text-muted)' }}>
                      {task.detail}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Compact Action Footer Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center gap-3 text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
          {activePlot ? (
            <span>
              <strong style={{ color: activePlot.ownership === 'sewa' ? 'var(--accent-rent)' : 'var(--accent-sawah)' }}>
                {formatPlotLabel(activePlot.name)} ({activePlot.ownership === 'sewa' ? 'Sewa' : 'Milik'}):
              </strong>{' '}
              <span className="privacy-val">{formatRupiah(metrics.netProfit, true)}</span>
            </span>
          ) : (
            <>
              {metrics.milikGroup.count > 0 && (
                <span>
                  <strong style={{ color: 'var(--accent-sawah)' }}>Milik:</strong>{' '}
                  <span className="privacy-val">{formatRupiah(metrics.milikGroup.profit, true)}</span>
                </span>
              )}
              {metrics.sewaGroup.count > 0 && (
                <span>
                  <strong style={{ color: 'var(--accent-rent)' }}>Sewa:</strong>{' '}
                  <span className="privacy-val">{formatRupiah(metrics.sewaGroup.profit, true)}</span>
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => openAddExpense(null)}
            className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-sawah)',
              color: '#04120c',
            }}
          >
            <Plus className="w-3 h-3 shrink-0" />
            RAB
          </button>

          <button
            type="button"
            onClick={() => setSimModalOpen(true)}
            className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <Sliders className="w-3 h-3 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            Simulasi BEP
          </button>

          <button
            type="button"
            onClick={() => {
              setLogModalMode('pengecekan');
              setLogModalOpen(true);
            }}
            className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            title="Jurnal pengecekan lapangan (BWD, AWD, kondisi OPT & pertumbuhan)"
          >
            <SearchCheck className="w-3 h-3 shrink-0" style={{ color: 'var(--accent-weather)' }} />
            Cek Lahan
          </button>

          <button
            type="button"
            onClick={() => setHarvestModalOpen(true)}
            className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <Wheat className="w-3 h-3 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            Panen
          </button>

          <button
            type="button"
            onClick={() => setToolsModalOpen(true)}
            className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            title="Kalkulator dosis tangki semprot, takaran pupuk, benih, stok gudang, kontak WA & log harga GKP"
          >
            <Calculator className="w-3 h-3 shrink-0" style={{ color: 'var(--accent-weather)' }} />
            Alat &amp; Stok
          </button>

          {/* Dropdown Menu Sawah (Ringkas & Mobile-Friendly) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap border transition hover:border-[var(--border-strong)] cursor-pointer"
              style={{
                backgroundColor: moreMenuOpen ? 'var(--bg-card-elevated)' : 'var(--bg-inset)',
                borderColor: moreMenuOpen ? 'var(--accent-sawah)' : 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              Menu Sawah
              <ChevronDown className={`w-3 h-3 transition-transform ${moreMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {moreMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMoreMenuOpen(false)} />
                <div
                  className="bento-card absolute left-0 sm:left-auto sm:right-0 bottom-9 z-40 w-44 max-w-[calc(100vw-2rem)] p-1.5 shadow-xl flex flex-col gap-0.5"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  {[
                    { label: 'RAB per Petak', icon: Layers, color: 'var(--accent-sawah)', action: () => setLedgerModalOpen(true) },
                    { label: 'Jurnal Perawatan', icon: ClipboardList, color: 'var(--accent-sawah)', action: () => { setLogModalMode('perawatan'); setLogModalOpen(true); } },
                    { label: 'DP / Kasbon', icon: HandCoins, color: 'var(--accent-primary)', action: () => setKasbonModalOpen(true) },
                    { label: 'Panduan Padi', icon: BookOpen, color: 'var(--accent-sawah)', action: () => setGuideModalOpen(true) },
                    { label: 'Ganti Musim', icon: CalendarRange, color: 'var(--accent-weather)', action: () => setSeasonModalOpen(true) },
                    { label: 'Laporan Musim', icon: FileSpreadsheet, color: 'var(--accent-primary)', action: () => setReportModalOpen(true) },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          item.action();
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-2 text-left transition hover:bg-[var(--bg-inset)] cursor-pointer"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: item.color }} />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <SawahToolsModal
        open={toolsModalOpen}
        onClose={() => setToolsModalOpen(false)}
        plots={plots}
        settings={settings}
        onUpdateSettings={onUpdateSettings}
      />

      <SeasonReportModal
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        season={activeSeason}
        plots={plots}
        expenses={seasonExpenses}
        harvests={(sawahData.harvests || []).filter((h) => (h.seasonId || firstSeasonId) === activeSeasonId)}
        kasbon={(sawahData.kasbon || []).filter((k) => (k.seasonId || firstSeasonId) === activeSeasonId)}
        seasonMeta={seasonMeta}
        bataPerBau={bataPerBau}
      />

      <HarvestModal
        open={harvestModalOpen}
        onClose={() => setHarvestModalOpen(false)}
        sawahData={sawahData}
        setSawahData={setSawahData}
        settings={settings}
        activeSeasonId={activeSeasonId}
        seasons={seasons}
      />

      <SeasonCompareModal
        open={seasonModalOpen}
        onClose={() => setSeasonModalOpen(false)}
        sawahData={sawahData}
        setSawahData={setSawahData}
        seasons={seasons}
        activeSeasonId={activeSeasonId}
        settings={settings}
      />

      <SawahLogModal
        open={logModalOpen}
        onClose={() => setLogModalOpen(false)}
        sawahData={sawahData}
        setSawahData={setSawahData}
        activeSeasonId={activeSeasonId}
        seasons={seasons}
        initialMode={logModalMode}
        sawahStock={settings?.sawahStock || []}
        onChangeSawahStock={(sawahStock) => onUpdateSettings && onUpdateSettings({ sawahStock })}
      />

      <SawahKasbonModal
        open={kasbonModalOpen}
        onClose={() => setKasbonModalOpen(false)}
        sawahData={sawahData}
        setSawahData={setSawahData}
        activeSeasonId={activeSeasonId}
        seasons={seasons}
      />

      <SawahGuideModal
        open={guideModalOpen}
        onClose={() => setGuideModalOpen(false)}
        totalBata={metrics.totalBata}
        settings={settings}
        activeHst={activePlot ? calculateHST(activePlot.tanggalTanam) : plots[0] ? calculateHST(plots[0].tanggalTanam) : null}
      />

      {/* ================= POPUP 1: SIMULASI PROFIT & BEP ================= */}
      {simModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setSimModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-xl p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto slim-scroll"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold">
                    Simulasi Profit &amp; BEP · {activePlot ? formatPlotLabel(activePlot.name) : 'Semua Lahan'}
                  </h3>
                  <p className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    {activePlot
                      ? `Hanya menghitung 1 petak (${activePlot.ownership === 'sewa' ? 'Sewa' : 'Milik'}) · ${formatNumber(metrics.totalBata)} bata (${formatNumber(metrics.totalBau, 2)} bau)`
                      : `Gabungan ${plots.length} petak · ${formatNumber(metrics.totalBata)} bata (${formatNumber(metrics.totalBau, 2)} bau · ${formatNumber(metrics.totalM2)} m²)`}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyWaSummary}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition"
                    style={{
                      borderColor: waCopied ? 'var(--accent-sawah)' : 'var(--border-strong)',
                      backgroundColor: 'var(--bg-inset)',
                      color: waCopied ? 'var(--accent-sawah)' : 'var(--text-primary)',
                    }}
                    title="Salin ringkasan rapi siap kirim ke WhatsApp"
                  >
                    {waCopied ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {waCopied ? 'Tersalin' : 'Salin WA'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimModalOpen(false)}
                    className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Plot Switcher langsung di dalam modal Simulasi */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setSelectedPlotId('all')}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer"
                  style={{
                    backgroundColor: !activePlot ? 'var(--bg-card-elevated)' : 'var(--bg-inset)',
                    borderColor: !activePlot ? 'var(--accent-sawah)' : 'var(--border-subtle)',
                    color: !activePlot ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  Semua ({plots.length})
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
                          ? isSewa ? 'var(--accent-rent)' : 'var(--accent-sawah)'
                          : 'var(--border-subtle)',
                        color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                      }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: isSewa ? 'var(--accent-rent)' : 'var(--accent-sawah)' }}
                      />
                      <span>{formatPlotLabel(plot.name)}</span>
                      <span className="text-[10px] opacity-65 font-mono-num">({formatNumber(plot.luasBata)}b)</span>
                    </button>
                  );
                })}
                {activePlot && (activePlot.simTonPerBau !== undefined || activePlot.simHargaGKP !== undefined) && (
                  <button
                    type="button"
                    onClick={() => updateSimValues({ simTonPerBau: undefined, simHargaGKP: undefined })}
                    className="ml-auto px-2 py-1 rounded-lg text-[10px] font-medium border cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                    title="Reset slider petak ini agar ikut angka global"
                  >
                    Reset ke Global
                  </button>
                )}
              </div>
            </div>

            {/* Interactive Sliders + Skenario 3 Titik */}
            <div className="bento-inset p-4 flex flex-col gap-3.5">
              {/* Toggle Mode Global vs Asumsi Per Petak (khusus mode Semua) */}
              {!activePlot && plots.length > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    Basis asumsi gabungan:
                  </span>
                  <div className="inline-flex rounded-lg p-0.5 border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}>
                    {[
                      { id: 'global', label: 'Slider Global (100%)' },
                      { id: 'perPlot', label: 'Asumsi Per Petak' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSimModeAll(m.id)}
                        className="px-2.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer transition"
                        style={{
                          backgroundColor: simModeAll === m.id ? 'var(--bg-card-elevated)' : 'transparent',
                          color: simModeAll === m.id ? 'var(--accent-primary)' : 'var(--text-muted)',
                        }}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Skenario 3 Titik Cepat (Pesimis / Normal / Optimis) */}
              <div className="grid grid-cols-3 gap-1.5">
                {BEP_SCENARIOS.map((sc) => {
                  const scProfit = metrics.totalBau * sc.tonPerBau * 1000 * sc.hargaGKP - metrics.totalCost;
                  const active =
                    (activePlot || simModeAll === 'global') &&
                    Math.abs(simTonPerBau - sc.tonPerBau) < 0.05 &&
                    Math.abs(simHargaGKP - sc.hargaGKP) < 50;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => {
                        if (!activePlot) setSimModeAll('global');
                        updateSimValues({ simTonPerBau: sc.tonPerBau, simHargaGKP: sc.hargaGKP });
                      }}
                      className="bento-card px-2 py-1.5 text-left flex flex-col gap-0.5 cursor-pointer transition hover:border-[var(--border-strong)]"
                      style={{
                        borderColor: active ? sc.color : undefined,
                      }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-bold" style={{ color: sc.color }}>{sc.label}</span>
                        <span className="text-[9px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                          {formatNumber(sc.tonPerBau, 1)}t · {formatRupiah(sc.hargaGKP)}
                        </span>
                      </div>
                      <span
                        className="font-mono-num text-[11px] font-bold truncate"
                        style={{ color: scProfit >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}
                      >
                        {formatRupiah(scProfit, true)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {!activePlot && simModeAll === 'perPlot' ? (
                <div className="text-[11px] flex flex-col gap-1.5 pt-1">
                  <span style={{ color: 'var(--text-muted)' }}>
                    Menjumlahkan asumsi masing-masing petak (ubah di tab petak satuan):
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {plots.map((pl) => {
                      const pBau = bataToBau(Number(pl.luasBata) || 0, bataPerBau);
                      const pTon = pl.simTonPerBau ?? globalSimTonPerBau;
                      const pHarga = pl.simHargaGKP ?? globalSimHargaGKP;
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => setSelectedPlotId(pl.id)}
                          className="bento-card px-2.5 py-1.5 flex items-center justify-between text-left text-[11px] font-mono-num cursor-pointer hover:border-[var(--border-strong)]"
                        >
                          <span className="font-semibold truncate">{formatPlotLabel(pl.name)}</span>
                          <span style={{ color: 'var(--accent-primary)' }}>
                            {formatNumber(pTon, 1)}t/bau · {formatRupiah(pHarga)} ({formatNumber(pBau * pTon, 2)}t)
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : !activePlot ? (() => {
                const maxTotalTon = Math.max(10, Math.ceil(metrics.totalBau * 10));
                const minTotalTon = Math.max(0.5, Math.floor(metrics.totalBau * 1.0 * 2) / 2);
                const exactTotalTon = Math.round(metrics.estimatedTon * 100) / 100;
                const sliderTotalTon = Math.min(maxTotalTon, Math.max(minTotalTon, Math.round(exactTotalTon * 10) / 10));
                return (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        Total Panen 100% Luasan ({formatNumber(metrics.totalBata)} bata · {formatNumber(metrics.totalBau, 2)} bau)
                      </span>
                      <div className="inline-flex items-center gap-1.5 font-mono-num">
                        <input
                          type="number"
                          min="0.1"
                          max={maxTotalTon}
                          step="0.05"
                          value={exactTotalTon}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val) && val >= 0) {
                              const perBau = metrics.totalBau > 0 ? val / metrics.totalBau : 0;
                              updateSimValues({ simTonPerBau: perBau });
                            }
                          }}
                          className="bento-card w-20 px-2 py-0.5 text-right text-sm font-bold outline-none"
                          style={{ color: 'var(--accent-sawah)' }}
                          title="Ketik angka ton tepat (misal 10 atau 10.25)"
                        />
                        <span className="text-xs font-semibold" style={{ color: 'var(--accent-sawah)' }}>ton</span>
                        <span className="text-[10px] opacity-75">
                          ({formatNumber(metrics.estimatedKg, 0)} kg · {formatNumber(simTonPerBau, 2)} t/bau)
                        </span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={minTotalTon}
                      max={maxTotalTon}
                      step="0.1"
                      value={sliderTotalTon}
                      onChange={(e) => {
                        const targetTotalTon = Number(e.target.value);
                        const perBau = metrics.totalBau > 0 ? targetTotalTon / metrics.totalBau : 0;
                        updateSimValues({ simTonPerBau: perBau });
                      }}
                      className="desk-slider"
                    />
                    <div className="flex justify-between text-[10px] font-mono-num mt-1" style={{ color: 'var(--text-muted)' }}>
                      <span>{formatNumber(minTotalTon, 1)} ton</span>
                      <span>100% dibagi per luas blok ↓</span>
                      <span>{formatNumber(maxTotalTon, 1)} ton</span>
                    </div>
                  </div>
                );
              })() : (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5">
                    <span style={{ color: 'var(--text-secondary)' }}>Estimasi Panen (Ton GKP / Bau)</span>
                    <div className="inline-flex items-center gap-1.5 font-mono-num">
                      <input
                        type="number"
                        min="0.1"
                        max="15"
                        step="0.05"
                        value={Math.round(simTonPerBau * 100) / 100}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (Number.isFinite(val) && val >= 0) updateSimValues({ simTonPerBau: val });
                        }}
                        className="bento-card w-20 px-2 py-0.5 text-right text-sm font-bold outline-none"
                        style={{ color: 'var(--accent-sawah)' }}
                        title="Ketik angka ton/bau tepat"
                      />
                      <span className="text-xs font-semibold">t/bau</span>
                      <span className="text-[10px] opacity-70">
                        ({formatNumber(metrics.estimatedTon, 2)} t / {formatNumber(metrics.estimatedKg, 0)} kg)
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min="1.0"
                    max="10.0"
                    step="0.1"
                    value={Math.min(10, Math.max(1, simTonPerBau))}
                    onChange={(e) => updateSimValues({ simTonPerBau: Number(e.target.value) })}
                    className="desk-slider"
                  />
                  <div className="flex justify-between text-[10px] font-mono-num mt-1" style={{ color: 'var(--text-muted)' }}>
                    <span>1,0 ton/bau</span>
                    <span>5,5 ton/bau</span>
                    <span>10,0 ton/bau</span>
                  </div>
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5">
                  <span style={{ color: 'var(--text-secondary)' }}>Harga GKP (Gabah Kering Panen)</span>
                  <div className="inline-flex items-center gap-1 font-mono-num">
                    <span className="text-xs opacity-70">Rp</span>
                    <input
                      type="number"
                      min="1000"
                      max="30000"
                      step="50"
                      value={Math.round(metrics.effectiveHargaGKP)}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val) && val >= 0) {
                          if (!activePlot) setSimModeAll('global');
                          updateSimValues({ simHargaGKP: val });
                        }
                      }}
                      className="bento-card w-24 px-2 py-0.5 text-right text-sm font-bold outline-none"
                      style={{ color: 'var(--accent-primary)' }}
                      title="Ketik harga GKP per kg tepat"
                    />
                    <span className="text-xs opacity-70">/kg</span>
                  </div>
                </div>
                <input
                  type="range"
                  min="1000"
                  max="20000"
                  step="100"
                  value={simHargaGKP}
                  onChange={(e) => {
                    if (!activePlot) setSimModeAll('global');
                    updateSimValues({ simHargaGKP: Number(e.target.value) });
                  }}
                  className="desk-slider"
                />
                <div className="flex justify-between text-[10px] font-mono-num mt-1" style={{ color: 'var(--text-muted)' }}>
                  <span>Rp1.000</span>
                  <span>HPP Rp6.500</span>
                  <span>Rp20.000</span>
                </div>
              </div>
            </div>

            {/* Peringatan Risiko Sewa / Cashflow Defisit pada Skenario Pesimis */}
            {(() => {
              const pesimisProfit = metrics.totalBau * 4.5 * 1000 * 6500 - metrics.totalCost;
              const minTonPerBauBulog = metrics.totalBau > 0 ? metrics.totalCost / (metrics.totalBau * 1000 * 6500) : 0;
              if (pesimisProfit >= 0) return null;
              return (
                <div
                  className="rounded-xl px-3.5 py-2.5 border flex items-start gap-2.5 text-xs"
                  style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--accent-danger)' }}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-danger)' }} />
                  <div className="min-w-0">
                    <span className="font-bold block" style={{ color: 'var(--accent-danger)' }}>
                      Rawan Rugi di HPP Bulog (Skenario Pesimis: {formatRupiah(pesimisProfit)})
                    </span>
                    <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                      Pada harga GKP Rp6.500/kg, butuh minimal <strong>{formatNumber(minTonPerBauBulog, 2)} ton/bau</strong> agar tidak defisit (terutama biaya sewa/modal tinggi).
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Auto-Kalibrasi: Estimasi Simulasi vs Realisasi Panen */}
            {(() => {
              const matchedHarvests = (sawahData.harvests || []).filter(
                (h) => (h.seasonId || firstSeasonId) === activeSeasonId && visiblePlotIds.has(h.plotId)
              );
              if (matchedHarvests.length === 0) return null;
              const realKg = matchedHarvests.reduce((s, h) => s + (Number(h.kgGkp || h.weightKg || 0) || 0), 0);
              const realRev = matchedHarvests.reduce((s, h) => s + (Number(h.totalRevenue || h.revenue || 0) || 0), 0);
              if (realKg <= 0) return null;
              const realTonPerBau = metrics.totalBau > 0 ? realKg / 1000 / metrics.totalBau : 0;
              const realAvgPrice = realRev > 0 ? realRev / realKg : simHargaGKP;
              const diffKg = realKg - metrics.estimatedKg;
              return (
                <div className="bento-inset p-3 flex flex-wrap items-center justify-between gap-2 border" style={{ borderColor: 'var(--accent-sawah)' }}>
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold block" style={{ color: 'var(--accent-sawah)' }}>
                      Kalibrasi: Realisasi Panen ({matchedHarvests.length} catatan)
                    </span>
                    <span className="text-[10px] font-mono-num block" style={{ color: 'var(--text-secondary)' }}>
                      Realisasi <strong>{formatNumber(realKg, 0)} kg</strong> ({formatNumber(realTonPerBau, 2)} t/bau · {formatRupiah(realAvgPrice)}/kg) · Selisih{' '}
                      <strong style={{ color: diffKg >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}>
                        {diffKg >= 0 ? '+' : ''}{formatNumber(diffKg, 0)} kg
                      </strong> vs simulasi
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!activePlot) setSimModeAll('global');
                      updateSimValues({
                        simTonPerBau: Math.max(1, Math.min(10, Math.round(realTonPerBau * 10) / 10)),
                        simHargaGKP: Math.max(1000, Math.min(20000, Math.round(realAvgPrice / 100) * 100)),
                      });
                    }}
                    className="px-2.5 py-1 rounded-lg text-[10px] font-semibold cursor-pointer shrink-0"
                    style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                  >
                    Pakai Angka Realisasi
                  </button>
                </div>
              );
            })()}

            {/* Parameter Lanjutan (Rafaksi, Bawon, Angkut, Dana Cadangan, Target Profit) */}
            <div className="bento-inset rounded-xl border overflow-hidden" style={{ borderColor: metrics.hasExtraParams || targetProfitInput ? 'var(--accent-primary)' : 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setSimAdvancedOpen((v) => !v)}
                className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer text-xs"
              >
                <span className="font-semibold inline-flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                  Parameter Lapangan &amp; Target Profit
                  {metrics.hasExtraParams && (
                    <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--glow-primary)', color: 'var(--accent-primary)' }}>
                      Aktif
                    </span>
                  )}
                </span>
                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {simAdvancedOpen ? 'Tutup ▲' : 'Rafaksi · Bawon · Cadangan · Target ▼'}
                </span>
              </button>

              {simAdvancedOpen && (
                <div className="px-3.5 pb-3.5 pt-2 border-t flex flex-col gap-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Rafaksi Timbang (%)</span>
                      <input
                        type="number"
                        min="0"
                        max="30"
                        step="0.5"
                        value={rafaksiPct}
                        onChange={(e) => setRafaksiPct(e.target.value)}
                        className="bento-card px-2 py-1 text-xs font-mono-num outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Bawon Panen (%)</span>
                      <input
                        type="number"
                        min="0"
                        max="40"
                        step="0.5"
                        value={bawonPct}
                        onChange={(e) => setBawonPct(e.target.value)}
                        className="bento-card px-2 py-1 text-xs font-mono-num outline-none"
                        title="0% jika panen tunai di RAB; 10% = 1:10; 12.5% = 1:8"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Angkut (Rp/krg 55kg)</span>
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        value={angkutPerKarung}
                        onChange={(e) => setAngkutPerKarung(e.target.value)}
                        className="bento-card px-2 py-1 text-xs font-mono-num outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Dana Cadangan (%)</span>
                      <input
                        type="number"
                        min="0"
                        max="25"
                        step="1"
                        value={contingencyPct}
                        onChange={(e) => setContingencyPct(e.target.value)}
                        className="bento-card px-2 py-1 text-xs font-mono-num outline-none"
                        title="Cadangan tak terduga dari RAB operasional"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => updateSimExtra({ rafaksiPct: 3, bawonPct: 0, contingencyPct: 5 })} className="px-2 py-0.5 rounded border cursor-pointer" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}>
                        Standar (Raf 3% + Cad 5%)
                      </button>
                      <button type="button" onClick={() => updateSimExtra({ rafaksiPct: 0, bawonPct: 0, angkutPerKarung: 0, contingencyPct: 0 })} className="px-2 py-0.5 rounded border cursor-pointer" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}>
                        Reset 0
                      </button>
                    </div>
                    {metrics.hasExtraParams && (
                      <span>
                        Gabah bersih jual: <strong style={{ color: 'var(--text-primary)' }}>{formatNumber(metrics.sellableKg, 0)} kg</strong>
                        {metrics.angkutCost > 0 ? ` · Angkut ${formatRupiah(metrics.angkutCost, true)} (${metrics.karungCount} krg)` : ''}
                        {metrics.contingencyCost > 0 ? ` · Cadangan ${formatRupiah(metrics.contingencyCost, true)}` : ''}
                      </span>
                    )}
                  </div>

                  {/* Target Profit → Harga & Tonase Minimal */}
                  {(() => {
                    const targetP = Number(String(targetProfitInput).replace(/[^\d]/g, '')) || 0;
                    const needRev = metrics.adjCost + targetP;
                    const minPriceForTarget = metrics.sellableKg > 0 ? needRev / metrics.sellableKg : 0;
                    const minTonBauForTarget =
                      metrics.totalBau > 0 && metrics.effectiveHargaGKP > 0 && metrics.sellFactor > 0
                        ? (needRev / (metrics.effectiveHargaGKP * metrics.sellFactor)) / 1000 / metrics.totalBau
                        : 0;
                    return (
                      <div className="pt-2 border-t flex flex-col gap-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                        <label className="flex items-center justify-between gap-2 text-xs">
                          <span style={{ color: 'var(--text-secondary)' }}>Target Profit Bersih (Rp)</span>
                          <input
                            type="number"
                            min="0"
                            step="500000"
                            placeholder="cth: 10000000"
                            value={targetProfitInput}
                            onChange={(e) => setTargetProfitInput(e.target.value)}
                            className="bento-card w-36 px-2 py-1 text-xs font-mono-num text-right outline-none"
                          />
                        </label>
                        {targetP > 0 && (
                          <p className="text-[11px] font-mono-num" style={{ color: 'var(--accent-primary)' }}>
                            Untuk untung <strong>{formatRupiah(targetP)}</strong>: jual min. <strong>{formatRupiah(minPriceForTarget)}/kg</strong> atau panen min. <strong>{formatNumber(minTonBauForTarget, 2)} t/bau</strong>.
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* Big Margin Result */}
            {(() => {
              const displayProfit = metrics.hasExtraParams ? metrics.adjProfit : metrics.netProfit;
              const displayRoi = metrics.hasExtraParams ? metrics.adjRoi : metrics.roiPercent;
              const displayRev = metrics.hasExtraParams ? metrics.adjRevenue : metrics.grossRevenue;
              const profitOk = displayProfit >= 0;
              const perMonth = displayProfit / 4;
              return (
                <div
                  className="rounded-xl p-4 border flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: profitOk ? 'var(--accent-sawah)' : 'var(--accent-danger)',
                  }}
                >
                  <div>
                    <span className="text-[11px] uppercase tracking-wider block" style={{ color: 'var(--text-muted)' }}>
                      {metrics.hasExtraParams ? 'Proyeksi Margin Bersih (Setelah Potongan)' : 'Proyeksi Margin Bersih'}
                    </span>
                    <span
                      className="font-mono-num text-2xl sm:text-3xl font-bold block mt-0.5"
                      style={{ color: profitOk ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}
                    >
                      {formatRupiah(displayProfit)}
                    </span>
                    <span className="text-[11px] font-mono-num block mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      Setara <strong style={{ color: profitOk ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}>{formatRupiah(perMonth, true)}/bln</strong> (asumsi 4 bln/musim)
                    </span>
                  </div>
                  <div className="text-right font-mono-num">
                    <span
                      className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        color: profitOk ? 'var(--accent-sawah)' : 'var(--accent-danger)',
                      }}
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      ROI {displayRoi >= 0 ? '+' : ''}{formatNumber(displayRoi, 0)}%
                    </span>
                    <div className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
                      Omzet {formatRupiah(displayRev)}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Breakdown Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bento-inset p-3">
                <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>RAB Operasional</span>
                <span className="font-mono-num text-xs font-bold mt-0.5 block">{formatRupiah(metrics.operationalCost)}</span>
              </div>
              <div className="bento-inset p-3">
                <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Sewa / Musim</span>
                <span className="font-mono-num text-xs font-bold mt-0.5 block" style={{ color: 'var(--accent-rent)' }}>
                  {formatRupiah(metrics.rentCost)}
                </span>
              </div>
              <div className="bento-inset p-3">
                <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>BEP Harga GKP</span>
                <span className="font-mono-num text-xs font-bold mt-0.5 block">
                  {formatRupiah(metrics.hasExtraParams ? metrics.adjBepHarga : metrics.bepHargaGKP)}/kg
                </span>
              </div>
              <div className="bento-inset p-3">
                <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>BEP Tonase</span>
                <span className="font-mono-num text-xs font-bold mt-0.5 block">
                  {formatNumber(metrics.hasExtraParams ? metrics.adjBepTonPerBau : metrics.bepTonPerBau, 2)} t/bau
                </span>
              </div>
            </div>

            {/* Kalkulator Bagi Hasil & Target Balik Modal (Konek Live ke BEP) */}
            {(() => {
              const pctMe = Math.max(0, Math.min(100, Number(mySharePct) || 0));
              const pctPartner = Math.max(0, 100 - pctMe);
              const isCatu61 = Math.abs(pctMe - (600 / 7)) < 0.05;
              const basePool = shareBasis === 'net' ? Math.max(0, metrics.netProfit) : Math.max(0, metrics.grossRevenue);
              const myShare = Math.round(basePool * (pctMe / 100));
              const partnerShare = Math.round(basePool * (pctPartner / 100));
              // Jika bagi hasil kotor & modal ditanggung sendiri, bersih saya = myShare - totalCost
              const myNetPerSeason = shareBasis === 'net' ? myShare : myShare - metrics.totalCost;
              const customCap = Number(String(targetCapitalInput).replace(/[^\d]/g, ''));
              const targetCap = customCap > 0 ? customCap : metrics.totalCost;
              const paybackSeasons = myNetPerSeason > 0 && targetCap > 0 ? targetCap / myNetPerSeason : null;
              const paybackMonths = paybackSeasons !== null ? Math.ceil(paybackSeasons * 4) : null;

              return (
                <div className="bento-inset p-3.5 flex flex-col gap-2.5 border" style={{ borderColor: 'var(--border-strong)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold block">Kalkulator Bagi Hasil &amp; Target Balik Modal</span>
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        Otomatis mengikuti slider Tonase &amp; Harga GKP di atas
                      </span>
                    </div>
                    <div className="inline-flex rounded-lg p-0.5 border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}>
                      {[
                        { id: 'net', label: 'Laba Bersih' },
                        { id: 'gross', label: 'Omzet Kotor' },
                      ].map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setShareBasis(b.id)}
                          className="px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer"
                          style={{
                            backgroundColor: shareBasis === b.id ? 'var(--bg-card-elevated)' : 'transparent',
                            color: shareBasis === b.id ? 'var(--accent-primary)' : 'var(--text-muted)',
                          }}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Preset Bagi Hasil + Slider Porsi */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap gap-1">
                      {[
                        { label: '6:1 (Catu)', val: 600 / 7 },
                        { label: '50:50 (Maro)', val: 50 },
                        { label: '67:33 (Mertelu)', val: 200 / 3 },
                        { label: '70:30', val: 70 },
                      ].map((p) => {
                        const active = Math.abs(pctMe - p.val) < 0.05;
                        return (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => setMySharePct(p.val)}
                            className="px-2 py-0.5 rounded-md text-[10px] font-medium border cursor-pointer"
                            style={{
                              backgroundColor: active ? 'var(--bg-card-elevated)' : 'var(--bg-card)',
                              borderColor: active ? 'var(--accent-sawah)' : 'var(--border-subtle)',
                              color: active ? 'var(--accent-sawah)' : 'var(--text-secondary)',
                            }}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                    <span className="text-[11px] font-mono-num font-bold" style={{ color: 'var(--accent-primary)' }}>
                      Saya {formatNumber(pctMe, isCatu61 ? 1 : 0)}%{isCatu61 ? ' (6/7)' : ''} · Partner {formatNumber(pctPartner, isCatu61 ? 1 : 0)}%{isCatu61 ? ' (1/7)' : ''}
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="0.5"
                    value={pctMe}
                    onChange={(e) => setMySharePct(Number(e.target.value))}
                    className="desk-slider"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="bento-card p-2.5">
                      <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>
                        Bagian Saya ({isCatu61 ? '6/7' : `${formatNumber(pctMe, 1)}%`})
                      </span>
                      <span
                        className="font-mono-num text-sm font-bold block mt-0.5"
                        style={{ color: myNetPerSeason >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}
                      >
                        {formatRupiah(myShare)}
                      </span>
                      <span className="text-[10px] font-mono-num block" style={{ color: 'var(--accent-sawah)' }}>
                        {formatNumber(metrics.estimatedKg * (pctMe / 100), 0)} kg ({formatNumber((metrics.estimatedKg * (pctMe / 100)) / 1000, 2)} t) GKP
                      </span>
                      {shareBasis === 'gross' && (
                        <span className="text-[10px] font-mono-num block" style={{ color: 'var(--text-muted)' }}>
                          Bersih: {formatRupiah(myNetPerSeason)}
                        </span>
                      )}
                    </div>

                    <div className="bento-card p-2.5">
                      <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>
                        Bagian Partner ({isCatu61 ? '1/7' : `${formatNumber(pctPartner, 1)}%`})
                      </span>
                      <span className="font-mono-num text-sm font-bold block mt-0.5" style={{ color: 'var(--accent-weather)' }}>
                        {formatRupiah(partnerShare)}
                      </span>
                      <span className="text-[10px] font-mono-num block" style={{ color: 'var(--accent-weather)' }}>
                        {formatNumber(metrics.estimatedKg * (pctPartner / 100), 0)} kg ({formatNumber((metrics.estimatedKg * (pctPartner / 100)) / 1000, 2)} t) GKP
                      </span>
                      <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>
                        {shareBasis === 'net' ? 'Dari laba bersih' : 'Dari omzet kotor'}
                      </span>
                    </div>

                    <div className="bento-card p-2.5">
                      <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>
                        Est. Balik Modal
                      </span>
                      <span
                        className="font-mono-num text-sm font-bold block mt-0.5"
                        style={{ color: paybackSeasons !== null ? 'var(--accent-primary)' : 'var(--accent-danger)' }}
                      >
                        {paybackSeasons !== null ? `${formatNumber(paybackSeasons, 1)} musim` : 'Belum BEP'}
                      </span>
                      <span className="text-[10px] font-mono-num block" style={{ color: 'var(--text-muted)' }}>
                        {paybackMonths !== null ? `±${paybackMonths} bln (Target ${formatRupiah(targetCap, true)})` : 'Geser tonase / harga'}
                      </span>
                    </div>
                  </div>

                  <label className="flex items-center justify-between gap-2 text-[11px]">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Target Modal Balik (kosong = Modal Musim {formatRupiah(metrics.totalCost, true)})
                    </span>
                    <input
                      type="number"
                      min="0"
                      placeholder={String(Math.round(metrics.totalCost))}
                      value={targetCapitalInput}
                      onChange={(e) => setTargetCapitalInput(e.target.value)}
                      className="bento-card w-32 px-2 py-1 text-xs font-mono-num outline-none text-right"
                    />
                  </label>
                </div>
              );
            })()}

            {/* Konversi Susut GKP -> GKG & HPP per kg GKG (Rumus Pascapanen) */}
            {(() => {
              const estGkgKg = gkpToGkg(metrics.estimatedKg, kaGkp, kaGkg);
              const susutPct = metrics.estimatedKg > 0 ? ((metrics.estimatedKg - estGkgKg) / metrics.estimatedKg) * 100 : 0;
              const hppGkg = estGkgKg > 0 ? metrics.totalCost / estGkgKg : 0;
              return (
                <div className="bento-inset p-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div>
                    <span className="font-semibold block">Estimasi Susut GKP → GKG &amp; HPP GKG</span>
                    <span className="font-mono-num block" style={{ color: 'var(--text-secondary)' }}>
                      {formatNumber(metrics.estimatedKg)} kg GKP → <strong style={{ color: 'var(--accent-primary)' }}>{formatNumber(estGkgKg, 0)} kg GKG</strong> (susut {formatNumber(susutPct, 1)}%)
                    </span>
                    <span className="font-mono-num text-[10px]" style={{ color: 'var(--accent-sawah)' }}>
                      HPP GKP: <b>{formatRupiah(metrics.bepHargaGKP)}/kg</b> · HPP GKG: <b>{formatRupiah(hppGkg)}/kg</b>
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono-num">
                    <label className="inline-flex items-center gap-1">
                      <span style={{ color: 'var(--text-muted)' }}>KA GKP</span>
                      <input
                        type="number"
                        min="15"
                        max="35"
                        value={kaGkp}
                        onChange={(e) => setKaGkp(Number(e.target.value) || 24)}
                        className="bento-card w-12 px-1.5 py-0.5 text-center outline-none"
                      />%
                    </label>
                    <label className="inline-flex items-center gap-1">
                      <span style={{ color: 'var(--text-muted)' }}>KA GKG</span>
                      <input
                        type="number"
                        min="10"
                        max="18"
                        value={kaGkg}
                        onChange={(e) => setKaGkg(Number(e.target.value) || 14)}
                        className="bento-card w-12 px-1.5 py-0.5 text-center outline-none"
                      />%
                    </label>
                  </div>
                </div>
              );
            })()}

            {/* Split Comparison: Milik Sendiri vs Lahan Sewa (hanya mode Semua Lahan) */}
            {!activePlot && (metrics.milikGroup.count > 0 || metrics.sewaGroup.count > 0) && (
              <div className={`grid grid-cols-1 ${metrics.milikGroup.count > 0 && metrics.sewaGroup.count > 0 ? 'sm:grid-cols-2' : ''} gap-2.5`}>
                {metrics.milikGroup.count > 0 && (
                  <div className="bento-inset p-3.5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold" style={{ color: 'var(--accent-sawah)' }}>Lahan Milik Sendiri</span>
                      <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                        {formatNumber(metrics.milikGroup.bata)} bata ({formatNumber(metrics.milikGroup.bau, 2)} bau)
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px] font-mono-num">
                      <span style={{ color: 'var(--text-muted)' }}>RAB Modal ({formatRupiah(metrics.milikGroup.costPerBata)}/bata)</span>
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
                )}

                {metrics.sewaGroup.count > 0 && (
                  <div className="bento-inset p-3.5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold" style={{ color: 'var(--accent-rent)' }}>Lahan Sewa</span>
                      <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                        {formatNumber(metrics.sewaGroup.bata)} bata ({formatNumber(metrics.sewaGroup.bau, 2)} bau)
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px] font-mono-num">
                      <span style={{ color: 'var(--text-muted)' }}>RAB + Sewa ({formatRupiah(metrics.sewaGroup.costPerBata)}/bata)</span>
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
                )}
              </div>
            )}

            {/* RAB vs Pengeluaran Riil (Dompet Sawah) — mendukung Semua & Per Petak */}
            {(() => {
              const targetRab = activePlot ? metrics.totalCost : rabAllBlocks;
              const real = activePlot ? realSawah.plotTotal : realSawah.total;
              const realCount = activePlot ? realSawah.plotCount : realSawah.count;
              const diff = targetRab - real;
              const usedPct = targetRab > 0 ? Math.round((real / targetRab) * 100) : 0;
              const profitReal = metrics.grossRevenue - real;
              const bepReal = metrics.estimatedKg > 0 ? real / metrics.estimatedKg : 0;
              return (
                <div className="bento-inset p-3.5 flex flex-col gap-2 border" style={{ borderColor: 'var(--border-strong)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="text-xs font-semibold">
                      RAB vs Pengeluaran Riil {activePlot ? `· ${formatPlotLabel(activePlot.name)}` : ''}
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {activePlot
                        ? `Dompet Sawah bertag ${formatPlotLabel(activePlot.name)} (${realCount} tx)`
                        : `Dompet Sawah musim ini (${realCount} tx · semua blok)`}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="bento-card p-2.5">
                      <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>RAB (Rencana)</span>
                      <span className="font-mono-num text-xs font-bold block mt-0.5">{formatRupiah(targetRab)}</span>
                    </div>
                    <div className="bento-card p-2.5">
                      <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Pengeluaran Riil</span>
                      <span className="font-mono-num text-xs font-bold block mt-0.5" style={{ color: 'var(--accent-primary)' }}>{formatRupiah(real)}</span>
                    </div>
                    <div className="bento-card p-2.5">
                      <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>{diff >= 0 ? 'Sisa Anggaran' : 'Lebih dari RAB'}</span>
                      <span className="font-mono-num text-xs font-bold block mt-0.5" style={{ color: diff >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}>
                        {formatRupiah(Math.abs(diff))}
                      </span>
                    </div>
                    <div className="bento-card p-2.5">
                      <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>BEP Riil GKP</span>
                      <span className="font-mono-num text-xs font-bold block mt-0.5">{formatRupiah(bepReal)}/kg</span>
                    </div>
                  </div>
                  <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--slider-track)' }}>
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.min(100, usedPct)}%`, backgroundColor: usedPct > 100 ? 'var(--accent-danger)' : 'var(--accent-sawah)' }}
                    />
                  </div>
                  <div className="flex flex-wrap justify-between gap-1 text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    <span>{usedPct}% RAB terpakai</span>
                    <span style={{ color: profitReal >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}>
                      Profit berdasar Riil: {formatRupiah(profitReal)}
                    </span>
                  </div>
                  {activePlot && realSawah.unassignedCount > 0 && (
                    <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      Info: ada {realSawah.unassignedCount} transaksi Sawah ({formatRupiah(realSawah.unassignedTotal)}) belum diberi tag petak. Pilih petak saat catat pengeluaran di panel Keuangan agar masuk ke blok ini.
                    </p>
                  )}
                </div>
              );
            })()}

            {/* Rincian per Blok: proporsi luas, tonase & bagi hasil (mode Semua Lahan) */}
            {!activePlot && blockBreakdown.length > 1 && (() => {
              const pctMeB = Math.max(0, Math.min(100, Number(mySharePct) || 0));
              const pctPartnerB = 100 - pctMeB;
              const sumKg = blockBreakdown.reduce((s, b) => s + b.kg, 0);
              const sumCost = blockBreakdown.reduce((s, b) => s + b.cost, 0);
              const sumProfit = blockBreakdown.reduce((s, b) => s + b.profit, 0);
              return (
                <div className="bento-inset p-3.5 flex flex-col gap-2.5 border" style={{ borderColor: 'var(--border-strong)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <div>
                      <span className="text-xs font-semibold block">Rincian per Blok (Proporsi Luas)</span>
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        Estimasi {formatNumber(sumKg / 1000, 2)} ton dibagi sesuai persentase luas tiap blok
                      </span>
                    </div>
                    <span className="text-[10px] font-mono-num font-semibold" style={{ color: 'var(--accent-primary)' }}>
                      Saya {formatNumber(pctMeB, 1)}% · Partner {formatNumber(pctPartnerB, 1)}%
                    </span>
                  </div>

                  {blockBreakdown.map((b) => {
                    const mine = b.kg * (pctMeB / 100);
                    const partner = b.kg - mine;
                    return (
                      <div key={b.id} className="bento-card p-3 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="text-[9px] font-semibold px-1.5 py-0.5 rounded uppercase shrink-0"
                              style={{ backgroundColor: 'var(--bg-inset)', color: b.ownership === 'sewa' ? 'var(--accent-rent)' : 'var(--accent-sawah)' }}
                            >
                              {b.ownership === 'sewa' ? 'Sewa' : 'Milik'}
                            </span>
                            <span className="text-xs font-semibold truncate">{formatPlotLabel(b.name)}</span>
                          </div>
                          <span className="font-mono-num text-xs font-bold shrink-0" style={{ color: 'var(--accent-primary)' }}>
                            {formatNumber(b.share * 100, 1)}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--slider-track)' }}>
                          <div className="h-full rounded-full" style={{ width: `${b.share * 100}%`, backgroundColor: b.ownership === 'sewa' ? 'var(--accent-rent)' : 'var(--accent-sawah)' }} />
                        </div>
                        <div className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                          {formatNumber(b.bata)} bata · {formatNumber(b.bau, 2)} bau → {formatNumber(b.share * 100, 1)}% × {formatNumber(sumKg / 1000, 2)} t = <b style={{ color: 'var(--text-primary)' }}>{formatNumber(b.ton, 2)} t</b> ({formatNumber(b.kg, 0)} kg)
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-1 text-[11px] font-mono-num">
                          <div><span style={{ color: 'var(--text-muted)' }}>Hasil </span><b>{formatNumber(b.ton, 2)} t</b></div>
                          <div><span style={{ color: 'var(--text-muted)' }}>RAB </span><b>{formatRupiah(b.cost)}</b></div>
                          <div><span style={{ color: 'var(--text-muted)' }}>BEP </span><b>{formatRupiah(b.bepHarga)}/kg</b></div>
                          <div>
                            <span style={{ color: 'var(--text-muted)' }}>Profit </span>
                            <b style={{ color: b.profit >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}>{formatRupiah(b.profit)}</b>
                          </div>
                        </div>
                        <div className="flex flex-wrap justify-between gap-x-3 text-[10px] font-mono-num pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                          <span style={{ color: 'var(--text-muted)' }}>Bagi tonase GKP:</span>
                          <span>Saya <b>{formatNumber(mine, 0)} kg</b> ({formatNumber(mine / 1000, 2)} t)</span>
                          <span>Partner <b>{formatNumber(partner, 0)} kg</b> ({formatNumber(partner / 1000, 2)} t)</span>
                        </div>
                      </div>
                    );
                  })}

                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono-num font-bold pt-1.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <span>Total {formatNumber(sumKg / 1000, 2)} t</span>
                    <span>RAB {formatRupiah(sumCost)}</span>
                    <span style={{ color: sumProfit >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}>Profit {formatRupiah(sumProfit)}</span>
                    <span style={{ color: 'var(--accent-primary)' }}>
                      Saya {formatNumber((sumKg * pctMeB) / 100000, 2)} t · Partner {formatNumber((sumKg * pctPartnerB) / 100000, 2)} t
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ================= POPUP 2: LEDGER BIAYA SAWAH ================= */}
      {ledgerModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLedgerModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-2xl p-5 flex flex-col gap-4 max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Kontrol Pagu Budget vs RAB Indramayu 2026 (Skala Luas Bau Aktif) */}
            {(() => {
              const bau = Math.max(0.1, metrics.totalBau || 1);
              const rabBenchmarks = RAB_BENCHMARKS_INDRAMAYU;
              const actualMap = {};
              visibleExpenses.forEach((e) => {
                const c = e.category || 'lainnya';
                actualMap[c] = (actualMap[c] || 0) + (Number(e.amount) || 0);
              });
              const totalRab = rabBenchmarks.reduce((s, r) => s + r.perBau * bau, 0);
              const totalActual = metrics.operationalCost;
              const overallPct = Math.round((totalActual / Math.max(1, totalRab)) * 100);
              return (
                <div className="bento-inset p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold">RAB Petak vs Patokan Indramayu 2026 ({formatNumber(bau, 2)} bau)</span>
                    <span
                      className="font-mono-num font-bold"
                      style={{ color: overallPct > 100 ? 'var(--accent-danger)' : 'var(--accent-sawah)' }}
                    >
                      {overallPct}% ({formatRupiah(totalActual)} / {formatRupiah(totalRab)})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
                    {rabBenchmarks.map((r) => {
                      const limit = Math.round(r.perBau * bau);
                      const act = actualMap[r.id] || 0;
                      const pct = Math.min(100, Math.round((act / Math.max(1, limit)) * 100));
                      const over = act > limit;
                      return (
                        <div key={r.id} className="flex flex-col gap-0.5 text-[10px]">
                          <div className="flex justify-between font-mono-num">
                            <span style={{ color: 'var(--text-secondary)' }}>{r.label}</span>
                            <span style={{ color: over ? 'var(--accent-danger)' : 'var(--text-muted)' }}>
                              {formatRupiah(act, true)} / {formatRupiah(limit, true)} {over ? '⚠️' : ''}
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--slider-track)' }}>
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: over ? 'var(--accent-danger)' : 'var(--accent-sawah)',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold">
                  RAB Modal per Petak · {activeSeason.name}
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {activePlot ? activePlot.name : 'Semua Lahan'} · Hanya Rencana Anggaran Biaya (pengeluaran real dicatat di panel Keuangan)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const rows = visibleExpenses.map((e) => [
                      e.date || '',
                      plots.find((p) => p.id === e.plotId)?.name || e.plotId || '',
                      SAWAH_CATEGORIES.find((c) => c.id === e.category)?.label || e.category || '',
                      e.note || '',
                      Number(e.amount) || 0,
                    ]);
                    downloadCsv(`biaya-sawah-${activeSeason.id}.csv`, ['Tanggal', 'Petak', 'Kategori', 'Keterangan', 'Nominal (Rp)'], rows);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-inset)' }}
                  title="Unduh Ledger Biaya Sawah ke Excel (.csv)"
                >
                  <Download className="w-3.5 h-3.5" />
                  Excel
                </button>
                <button
                  type="button"
                  onClick={handleAutoFillRab}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer"
                  style={{ borderColor: 'var(--accent-sawah)', backgroundColor: 'var(--bg-inset)', color: 'var(--accent-sawah)' }}
                  title={`Isi otomatis pos RAB standar Indramayu 2026 yang belum ada untuk ${activePlot ? formatPlotLabel(activePlot.name) : formatPlotLabel(plots[0]?.name || 'petak')}`}
                >
                  <Calculator className="w-3.5 h-3.5" />
                  Isi RAB Standar
                </button>
                <button
                  type="button"
                  onClick={() => openAddExpense(null)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Pos RAB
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

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="bento-inset p-3">
                <span className="text-[10px] uppercase block" style={{ color: 'var(--text-muted)' }}>Operasional ({visibleExpenses.length} pos)</span>
                <span className="font-mono-num text-xs font-bold block mt-0.5">{formatRupiah(metrics.operationalCost)}</span>
              </div>
              <div className="bento-inset p-3">
                <span className="text-[10px] uppercase block" style={{ color: 'var(--text-muted)' }}>Sewa / Musim</span>
                <span className="font-mono-num text-xs font-bold block mt-0.5" style={{ color: 'var(--accent-rent)' }}>
                  {formatRupiah(metrics.rentCost)}
                </span>
              </div>
              <div className="bento-inset p-3">
                <span className="text-[10px] uppercase block" style={{ color: 'var(--text-muted)' }}>Total RAB</span>
                <span className="font-mono-num text-xs font-bold block mt-0.5" style={{ color: 'var(--accent-primary)' }}>
                  {formatRupiah(metrics.totalCost)}
                </span>
              </div>
              <div className="bento-inset p-3">
                <span className="text-[10px] uppercase block" style={{ color: 'var(--text-muted)' }}>Biaya / Bata</span>
                <span className="font-mono-num text-xs font-bold block mt-0.5">{formatRupiah(metrics.costPerBata)}</span>
                <span className="text-[10px] font-mono-num block" style={{ color: 'var(--text-muted)' }}>{formatRupiah(metrics.costPerBau, true)}/bau</span>
              </div>
            </div>

            {/* Arus Kas Musiman (Cashflow Timeline per Fase HST) */}
            {(() => {
              const phaseBuckets = [
                { id: 'prep', label: 'Persiapan · 0 HST', cats: ['sewa', 'traktor', 'bibit'], amount: metrics.rentCost, color: 'var(--accent-rent)' },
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
            })()}

            <div className="flex flex-wrap gap-1.5">
              {Object.entries(metrics.byCategory).map(([catKey, val]) => {
                if (catKey === 'sewa' || val <= 0) return null;
                const preset = SAWAH_CATEGORIES.find((c) => c.id === catKey);
                const label = preset ? preset.label.split(' ')[0] : catKey;
                return (
                  <span
                    key={catKey}
                    className="text-[11px] font-mono-num px-2.5 py-1 rounded-lg border"
                    style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  >
                    {label}: <strong style={{ color: 'var(--text-primary)' }}>{formatRupiah(val, true)}</strong>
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
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono-num text-xs font-bold mr-1">{formatRupiah(item.amount)}</span>
                        {onAddRealExpense && (() => {
                          const paidTx = (transactions || []).find(
                            (t) => t.type === 'expense' && t.rabId === item.id
                          );
                          return paidTx ? (
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-semibold border"
                              style={{ borderColor: 'var(--accent-sawah)', color: 'var(--accent-sawah)', backgroundColor: 'var(--bg-card)' }}
                              title={`Sudah dicatat ke Dompet Sawah (${formatShortDate(paidTx.date)})`}
                            >
                              ✓ Lunas
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handlePayRabItem(item)}
                              className="px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer"
                              style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
                              title="Catat nominal ini sebagai pengeluaran riil di Dompet Sawah"
                            >
                              Bayar
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => openAddExpense(item)}
                          className="opacity-50 hover:opacity-100 p-1 rounded transition cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                          title="Edit biaya ini"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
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
          className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setExpenseModalOpen(false)}
        >
          <form
            onSubmit={handleSaveExpense}
            onClick={(e) => e.stopPropagation()}
            className="bento-card w-full max-w-md p-5 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold">
                  {editingExpense ? 'Edit Biaya Operasional' : 'Catat Biaya Sawah'}
                </h3>
                <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Musim aktif: {activeSeason.name}
                </p>
              </div>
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

            {expForm.category === 'lainnya' && (
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Nama Pos Biaya Custom (opsional)</span>
                <input
                  type="text"
                  placeholder="cth: Solar Pompa, Jaring Burung, Iuran Air"
                  value={expForm.customCategory}
                  onChange={(e) => setExpForm((f) => ({ ...f, customCategory: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs outline-none"
                />
              </label>
            )}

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
          className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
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

              <label className="text-xs flex flex-col gap-1 col-span-2">
                <span style={{ color: 'var(--text-secondary)' }}>Status Fase Tanam</span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'pra-tanam', label: 'Pra-Tanam (Olah Lahan)' },
                    { id: '', label: 'Otomatis (dari Tanggal Tanam)' },
                  ].map((opt) => {
                    const active = (plotForm.stageOverride || '') === opt.id;
                    return (
                      <button
                        key={opt.id || 'auto'}
                        type="button"
                        onClick={() => setPlotForm((f) => ({ ...f, stageOverride: opt.id }))}
                        className="py-1.5 px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition"
                        style={{
                          backgroundColor: active ? 'var(--bg-card-elevated)' : 'var(--bg-inset)',
                          borderColor: active ? (opt.id === 'pra-tanam' ? 'var(--accent-primary)' : 'var(--accent-sawah)') : 'var(--border-subtle)',
                          color: active ? (opt.id === 'pra-tanam' ? 'var(--accent-primary)' : 'var(--accent-sawah)') : 'var(--text-secondary)',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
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
                  list="pantura-varieties-list"
                  value={plotForm.varietas}
                  onChange={(e) => {
                    const val = e.target.value;
                    const preset = PANTURA_VARIETIES.find((v) => v.name.toLowerCase() === val.toLowerCase());
                    setPlotForm((f) => ({
                      ...f,
                      varietas: val,
                      targetPanenHST: preset ? preset.hst : f.targetPanenHST,
                    }));
                  }}
                  className="bento-inset px-2.5 py-2 text-xs outline-none"
                />
                <datalist id="pantura-varieties-list">
                  {PANTURA_VARIETIES.map((v) => (
                    <option key={v.name} value={v.name}>{`${v.hst} HST — ${v.note}`}</option>
                  ))}
                </datalist>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {PANTURA_VARIETIES.slice(0, 5).map((v) => (
                    <button
                      key={v.name}
                      type="button"
                      onClick={() => setPlotForm((f) => ({ ...f, varietas: v.name, targetPanenHST: v.hst }))}
                      className="px-1.5 py-0.5 rounded text-[9px] border cursor-pointer"
                      style={{
                        borderColor: plotForm.varietas === v.name ? 'var(--accent-sawah)' : 'var(--border-subtle)',
                        color: plotForm.varietas === v.name ? 'var(--accent-sawah)' : 'var(--text-muted)',
                      }}
                    >
                      {v.name.replace(' HDB', '').replace(' Jembar', '')}
                    </button>
                  ))}
                </div>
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
});
