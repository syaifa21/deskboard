import React, { useState, useMemo, useEffect } from 'react';
import {
  Wallet,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Trash2,
  X,
  CheckCircle2,
  History,
  BarChart3,
  BookMarked,
  SlidersHorizontal,
  ArrowLeftRight,
  Repeat,
  Download,
} from 'lucide-react';
import { FINANCE_POTS } from '../data/defaultData';
import DebtBookModal from './DebtBookModal';
import { formatRupiah, formatShortDate, getCurrentMonthKey, getOffsetIsoDate, downloadCsv } from '../utils/format';

function isSawahPot(pot) {
  if (!pot) return false;
  return pot.id === 'sawah' || /sawah|tani|padi/i.test(`${pot.id} ${pot.label || ''}`);
}

export default React.memo(function FinanceWidget({
  transactions,
  setTransactions,
  debts = [],
  setDebts,
  sawahPlots = [],
  financePots,
  onChangeFinancePots,
  recurringBills = [],
  onChangeRecurringBills,
  monthlyBudgetLimit = 0,
  onChangeMonthlyBudgetLimit,
  onNotifyUndo,
  isNightTheme,
  compact = false,
}) {
  const pots = useMemo(
    () => (Array.isArray(financePots) && financePots.length > 0 ? financePots : FINANCE_POTS),
    [financePots]
  );

  // Mode pemisahan buku keuangan: 'pribadi' | 'sawah' | 'all'
  const [bookScope, setBookScope] = useState(() => {
    try {
      const saved = window.localStorage.getItem('deskboard_v1_finance_scope');
      return ['pribadi', 'sawah', 'all'].includes(saved) ? saved : 'pribadi';
    } catch {
      return 'pribadi';
    }
  });
  const selectBookScope = (next) => {
    setBookScope(next);
    setFilterPot('all');
    try {
      window.localStorage.setItem('deskboard_v1_finance_scope', next);
    } catch {
      // ignore
    }
  };

  const visiblePots = useMemo(() => {
    if (bookScope === 'pribadi') {
      const p = pots.filter((x) => !isSawahPot(x));
      return p.length > 0 ? p : pots;
    }
    if (bookScope === 'sawah') {
      const s = pots.filter((x) => isSawahPot(x));
      return s.length > 0 ? s : pots;
    }
    return pots;
  }, [pots, bookScope]);

  const visiblePotIds = useMemo(() => new Set(visiblePots.map((p) => p.id)), [visiblePots]);

  const scopedTransactions = useMemo(() => {
    if (bookScope === 'all') return transactions;
    return transactions.filter((t) => visiblePotIds.has(t.pot || 'operasional'));
  }, [transactions, bookScope, visiblePotIds]);

  const [budgetEditing, setBudgetEditing] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudgetLimit || ''));

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [trendModalOpen, setTrendModalOpen] = useState(false);
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [potModalOpen, setPotModalOpen] = useState(false);
  const [recurringModalOpen, setRecurringModalOpen] = useState(false);
  const [recForm, setRecForm] = useState({
    title: '',
    type: 'expense',
    pot: pots[0]?.id || 'operasional',
    amount: '',
    dueDay: '1',
  });
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({
    fromPot: pots[0]?.id || 'operasional',
    toPot: pots[1]?.id || pots[0]?.id || 'sawah',
    amount: '',
    note: '',
    date: getOffsetIsoDate(0),
  });
  const [newPotName, setNewPotName] = useState('');
  const [filterPot, setFilterPot] = useState('all');
  const [historyMonth, setHistoryMonth] = useState('all');
  const [historyLimit, setHistoryLimit] = useState(60);

  useEffect(() => {
    const onQuick = (ev) => {
      if (ev?.detail?.action === 'add-expense') {
        setAddModalOpen(true);
      }
    };
    window.addEventListener('deskboard:quick-action', onQuick);
    return () => window.removeEventListener('deskboard:quick-action', onQuick);
  }, []);

  const handleRenamePot = (id, label) => {
    if (!onChangeFinancePots) return;
    onChangeFinancePots(pots.map((p) => (p.id === id ? { ...p, label } : p)));
  };

  const handleAddPot = (e) => {
    e.preventDefault();
    const label = newPotName.trim();
    if (!label || !onChangeFinancePots) return;
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `dompet_${Date.now()}`;
    const id = pots.some((p) => p.id === slug) ? `${slug}_${Date.now().toString().slice(-4)}` : slug;
    onChangeFinancePots([...pots, { id, label, color: 'sky' }]);
    setNewPotName('');
  };

  const handleDeletePot = (id) => {
    if (!onChangeFinancePots || pots.length <= 1) return;
    onChangeFinancePots(pots.filter((p) => p.id !== id));
  };

  const bills = Array.isArray(recurringBills) ? recurringBills : [];
  const unpaidBillsCount = bills.filter((b) => b.lastPaidMonth !== currentMonth).length;

  const handleAddBill = (e) => {
    e.preventDefault();
    const amt = Number(String(recForm.amount).replace(/[^\d]/g, ''));
    if (!recForm.title.trim() || !amt || !onChangeRecurringBills) return;
    const item = {
      id: `rec-${Date.now()}`,
      title: recForm.title.trim(),
      type: recForm.type === 'income' ? 'income' : 'expense',
      pot: recForm.pot || pots[0]?.id || 'operasional',
      amount: amt,
      dueDay: Math.max(1, Math.min(31, Number(recForm.dueDay) || 1)),
      lastPaidMonth: '',
    };
    onChangeRecurringBills([...bills, item]);
    setRecForm((f) => ({ ...f, title: '', amount: '' }));
  };

  const handlePayBillNow = (bill) => {
    const tx = {
      id: `fin-rec-${Date.now()}`,
      type: bill.type === 'income' ? 'income' : 'expense',
      pot: bill.pot || pots[0]?.id || 'operasional',
      amount: Number(bill.amount) || 0,
      note: `${bill.title} (Rutin)`,
      date: getOffsetIsoDate(0),
    };
    setTransactions((prev) => [tx, ...prev]);
    if (onChangeRecurringBills) {
      onChangeRecurringBills(bills.map((b) => (b.id === bill.id ? { ...b, lastPaidMonth: currentMonth } : b)));
    }
  };

  const handleDeleteBill = (id) => {
    if (!onChangeRecurringBills) return;
    onChangeRecurringBills(bills.filter((b) => b.id !== id));
  };

  const handleExportFinanceCsv = () => {
    const rows = transactions.map((t) => [
      t.date || '',
      t.type || 'expense',
      pots.find((p) => p.id === t.pot)?.label || t.pot || '',
      t.note || '',
      Number(t.amount) || 0,
    ]);
    downloadCsv(`keuangan-deskboard-${getOffsetIsoDate(0)}.csv`, ['Tanggal', 'Jenis', 'Dompet', 'Catatan', 'Nominal (Rp)'], rows);
  };

  const debtSummary = useMemo(() => {
    let utang = 0;
    let piutang = 0;
    let activeCount = 0;
    (debts || []).forEach((d) => {
      const rem = Math.max(0, (Number(d.totalAmount) || 0) - (Number(d.paidAmount) || 0));
      if (rem > 0) {
        activeCount += 1;
        if (d.type === 'piutang') piutang += rem;
        else utang += rem;
      }
    });
    return { utang, piutang, activeCount };
  }, [debts]);

  const [form, setForm] = useState({
    type: 'expense',
    pot: 'operasional',
    plotId: '',
    amount: '',
    note: '',
    date: getOffsetIsoDate(0),
  });

  const currentMonth = getCurrentMonthKey();

  const summary = useMemo(() => {
    const monthly = scopedTransactions.filter((t) => (t.date || '').startsWith(currentMonth));
    let income = 0;
    let expense = 0;
    const potBalances = {};
    pots.forEach((p) => {
      potBalances[p.id] = 0;
    });

    // Saldo kumulatif (all-time) tiap dompet (hitung semua dompet agar preview Transfer tetap akurat)
    transactions.forEach((t) => {
      const amt = Number(t.amount) || 0;
      if (t.type === 'income' || t.type === 'transfer_in') {
        potBalances[t.pot] = (potBalances[t.pot] || 0) + amt;
      } else {
        potBalances[t.pot] = (potBalances[t.pot] || 0) - amt;
      }
    });

    // Total saldo kumulatif hanya untuk dompet di buku aktif (Pribadi / Sawah / Semua)
    const totalCumulativeBalance = visiblePots.reduce((sum, p) => sum + (potBalances[p.id] || 0), 0);

    // Arus kas masuk/keluar bulan ini sesuai buku aktif (tidak menghitung transfer internal)
    const expenseByNote = {};
    monthly.forEach((t) => {
      const amt = Number(t.amount) || 0;
      if (t.type === 'income') income += amt;
      else if (t.type === 'expense') {
        expense += amt;
        const label = (t.note || 'Lainnya').trim();
        expenseByNote[label] = (expenseByNote[label] || 0) + amt;
      }
    });

    const topExpenses = Object.entries(expenseByNote)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([note, amount]) => ({ note, amount }));

    const sorted = [...monthly].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    return {
      income,
      expense,
      balance: income - expense,
      totalCumulativeBalance,
      potBalances,
      allMonthly: sorted,
      topExpenses,
    };
  }, [transactions, scopedTransactions, visiblePots, currentMonth, pots]);

  const handleSaveTransfer = (e) => {
    e.preventDefault();
    const amt = Number(String(transferForm.amount).replace(/[^\d]/g, ''));
    if (!amt || !transferForm.fromPot || !transferForm.toPot || transferForm.fromPot === transferForm.toPot) return;
    const fromLabel = pots.find((p) => p.id === transferForm.fromPot)?.label || transferForm.fromPot;
    const toLabel = pots.find((p) => p.id === transferForm.toPot)?.label || transferForm.toPot;
    const baseNote = transferForm.note.trim();
    const ts = Date.now();
    const outTx = {
      id: `trf-out-${ts}`,
      type: 'transfer_out',
      pot: transferForm.fromPot,
      amount: amt,
      note: `Transfer → ${toLabel}${baseNote ? ` (${baseNote})` : ''}`,
      date: transferForm.date || getOffsetIsoDate(0),
    };
    const inTx = {
      id: `trf-in-${ts + 1}`,
      type: 'transfer_in',
      pot: transferForm.toPot,
      amount: amt,
      note: `Transfer ← ${fromLabel}${baseNote ? ` (${baseNote})` : ''}`,
      date: transferForm.date || getOffsetIsoDate(0),
    };
    setTransactions((prev) => [inTx, outTx, ...prev]);
    setTransferForm((f) => ({ ...f, amount: '', note: '' }));
    setTransferModalOpen(false);
  };

  const availableHistoryMonths = useMemo(() => {
    const set = new Set();
    scopedTransactions.forEach((t) => {
      const m = (t.date || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(m)) set.add(m);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [scopedTransactions]);

  const formatMonthKey = (key) => {
    const [y, m] = String(key || '').split('-');
    if (!y || !m) return key;
    const d = new Date(Number(y), Number(m) - 1, 1);
    return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(d);
  };

  const filteredHistory = useMemo(() => {
    const byMonth =
      historyMonth === 'all'
        ? scopedTransactions
        : scopedTransactions.filter((t) => (t.date || '').startsWith(historyMonth));
    const sorted = [...byMonth].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (filterPot === 'all') return sorted;
    return sorted.filter((t) => t.pot === filterPot);
  }, [scopedTransactions, historyMonth, filterPot]);

  const monthLabel = useMemo(() => {
    return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date());
  }, []);

  const trend = useMemo(() => {
    const now = new Date();
    const rows = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      let income = 0;
      let expense = 0;
      scopedTransactions.forEach((t) => {
        if (!(t.date || '').startsWith(key)) return;
        if (t.type === 'income') income += Number(t.amount) || 0;
        else if (t.type === 'expense') expense += Number(t.amount) || 0;
      });
      rows.push({
        key,
        label: new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(d),
        income,
        expense,
      });
    }
    const max = Math.max(1, ...rows.map((r) => Math.max(r.income, r.expense)));
    const avgExpense = rows.reduce((s, r) => s + r.expense, 0) / rows.length;
    return { rows, max, avgExpense };
  }, [scopedTransactions]);

  const handleSave = (e) => {
    e.preventDefault();
    const amt = Number(String(form.amount).replace(/[^\d]/g, ''));
    if (!amt) return;

    const selectedPotObj = pots.find((p) => p.id === form.pot);
    const isSawah = form.pot === 'sawah' || /sawah|tani|padi/i.test(`${form.pot} ${selectedPotObj?.label || ''}`);

    const item = {
      id: `fin-${Date.now()}`,
      type: form.type,
      pot: form.pot,
      ...(isSawah && form.plotId ? { plotId: form.plotId } : {}),
      amount: amt,
      note: form.note.trim() || (form.type === 'income' ? 'Pemasukan' : 'Pengeluaran'),
      date: form.date || getOffsetIsoDate(0),
    };

    setTransactions((prev) => [item, ...prev]);
    setForm({
      type: 'expense',
      pot: 'operasional',
      plotId: '',
      amount: '',
      note: '',
      date: getOffsetIsoDate(0),
    });
    setAddModalOpen(false);
  };

  const handleDelete = (id) => {
    const removed = transactions.find((t) => t.id === id);
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    if (removed && onNotifyUndo) {
      onNotifyUndo(`Transaksi "${removed.note || 'Catatan'}" dihapus`, () => {
        setTransactions((prev) => [removed, ...prev]);
      });
    }
  };

  const openPotHistory = (potId) => {
    setFilterPot(potId);
    setHistoryModalOpen(true);
  };

  return (
    <section
      className={`bento-card flex flex-col justify-start h-full ${compact ? 'p-2.5 sm:p-3 gap-2' : 'p-4 gap-2.5'
        }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--bg-inset)', border: '1px solid var(--border-subtle)' }}
          >
            <Wallet className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="font-display text-sm font-semibold leading-tight">Keuangan</h2>
              {/* Pemisah Buku: Pribadi | Sawah | Semua */}
              <div
                className="inline-flex rounded-lg p-0.5 border"
                style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
              >
                {[
                  { id: 'pribadi', label: 'Pribadi' },
                  { id: 'sawah', label: 'Sawah' },
                  { id: 'all', label: 'Semua' },
                ].map((sc) => {
                  const active = bookScope === sc.id;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => selectBookScope(sc.id)}
                      className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold transition cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--bg-card-elevated)' : 'transparent',
                        color: active
                          ? sc.id === 'sawah'
                            ? 'var(--accent-sawah)'
                            : 'var(--accent-primary)'
                          : 'var(--text-muted)',
                      }}
                    >
                      {sc.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
              {monthLabel} · {summary.allMonthly.length} transaksi ({bookScope === 'pribadi' ? 'Pribadi saja' : bookScope === 'sawah' ? 'Real Sawah' : 'Gabungan'})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => openPotHistory('all')}
            className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <History className="w-3 h-3 shrink-0" />
            Riwayat
          </button>
          <button
            type="button"
            onClick={() => setTrendModalOpen(true)}
            className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            title="Tren arus kas 6 bulan"
          >
            <BarChart3 className="w-3 h-3 shrink-0" />
            Tren
          </button>
          <button
            type="button"
            onClick={() => setDebtModalOpen(true)}
            className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            title="Buku Utang & Piutang"
          >
            <BookMarked className="w-3 h-3 shrink-0" style={{ color: 'var(--accent-danger)' }} />
            Utang
            {debtSummary.activeCount > 0 && (
              <span
                className="px-1 rounded text-[9px] font-mono-num font-bold"
                style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent-danger)' }}
              >
                {debtSummary.activeCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setRecurringModalOpen(true)}
            className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            title="Tagihan & transaksi rutin bulanan (1-klik bayar)"
          >
            <Repeat className="w-3 h-3 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            Rutin
            {unpaidBillsCount > 0 && (
              <span
                className="px-1 rounded text-[9px] font-mono-num font-bold"
                style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent-primary)' }}
              >
                {unpaidBillsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTransferModalOpen(true)}
            className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            title="Transfer saldo antar dompet"
          >
            <ArrowLeftRight className="w-3 h-3 shrink-0" style={{ color: 'var(--accent-weather)' }} />
            Transfer
          </button>
          <button
            type="button"
            onClick={() => setPotModalOpen(true)}
            className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            title="Tambah atau edit nama dompet / pos keuangan"
          >
            <SlidersHorizontal className="w-3 h-3 shrink-0" />
            Dompet
          </button>
          <button
            type="button"
            onClick={() => {
              setForm((f) => ({ ...f, pot: visiblePots[0]?.id || pots[0]?.id || 'operasional' }));
              setAddModalOpen(true);
            }}
            className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap border transition cursor-pointer"
            style={{
              backgroundColor: 'var(--glow-primary)',
              borderColor: 'var(--border-strong)',
              color: 'var(--accent-primary)',
            }}
          >
            <Plus className="w-3 h-3 shrink-0" />
            Catat
          </button>
        </div>
      </div>

      {/* Hero Total Saldo Kumulatif + Masuk / Keluar Bulan Ini */}
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <span className="text-[10px] uppercase tracking-wider block" style={{ color: 'var(--text-muted)' }}>
              Saldo {bookScope === 'pribadi' ? 'Pribadi (Tanpa Sawah)' : bookScope === 'sawah' ? 'Dana Sawah (Real)' : 'Semua Dompet'}
            </span>
            <span
              className="privacy-val font-mono-num text-2xl font-bold leading-tight block mt-0.5"
              style={{ color: summary.totalCumulativeBalance < 0 ? 'var(--accent-danger)' : 'var(--text-primary)' }}
            >
              {formatRupiah(summary.totalCumulativeBalance)}
            </span>
          </div>
          <div className="text-right">
            <span className="text-[10px] uppercase tracking-wider block" style={{ color: 'var(--text-muted)' }}>
              Arus Bulan Ini
            </span>
            <span
              className="privacy-val font-mono-num text-xs font-semibold"
              style={{ color: summary.balance >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}
            >
              {summary.balance >= 0 ? '+' : ''}{formatRupiah(summary.balance, true)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 font-mono-num">
          <div className="bento-inset px-3 py-1.5 flex items-center justify-between">
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Masuk</span>
            <span className="privacy-val text-xs font-bold" style={{ color: 'var(--accent-sawah)' }}>
              +{formatRupiah(summary.income)}
            </span>
          </div>
          <div className="bento-inset px-3 py-1.5 flex items-center justify-between">
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Keluar</span>
            <span className="privacy-val text-xs font-bold" style={{ color: 'var(--accent-danger)' }}>
              -{formatRupiah(summary.expense)}
            </span>
          </div>
        </div>

        {/* Limit Belanja Bulanan (Budget Cap) & Top Pengeluaran */}
        {(() => {
          const cap = Number(monthlyBudgetLimit) || 0;
          const pct = cap > 0 ? Math.min(100, Math.round((summary.expense / cap) * 100)) : 0;
          const barColor = pct >= 100 ? 'var(--accent-danger)' : pct >= 75 ? 'var(--accent-primary)' : 'var(--accent-sawah)';
          return (
            <div className="bento-inset px-3 py-1.5 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span style={{ color: 'var(--text-secondary)' }}>
                  {cap > 0 ? `Limit Bulanan (${pct}%)` : 'Limit Belanja Bulanan'}
                </span>
                {budgetEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const val = Number(String(budgetDraft).replace(/[^\d]/g, '')) || 0;
                      if (onChangeMonthlyBudgetLimit) onChangeMonthlyBudgetLimit(val);
                      setBudgetEditing(false);
                    }}
                    className="inline-flex items-center gap-1"
                  >
                    <input
                      type="number"
                      min="0"
                      step="100000"
                      placeholder="cth: 3000000"
                      value={budgetDraft}
                      onChange={(e) => setBudgetDraft(e.target.value)}
                      className="bento-card w-24 px-1.5 py-0.5 text-[10px] font-mono-num outline-none"
                      autoFocus
                    />
                    <button type="submit" className="px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer" style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}>
                      OK
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setBudgetDraft(String(cap || ''));
                      setBudgetEditing(true);
                    }}
                    className="font-mono-num underline-offset-2 hover:underline cursor-pointer"
                    style={{ color: cap > 0 ? barColor : 'var(--accent-primary)' }}
                  >
                    {cap > 0 ? (
                      <span className="privacy-val">{formatRupiah(summary.expense)} / {formatRupiah(cap)}</span>
                    ) : (
                      '+ Pasang Limit'
                    )}
                  </button>
                )}
              </div>
              {cap > 0 && (
                <div className="w-full h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--slider-track)' }}>
                  <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: barColor }} />
                </div>
              )}
              {summary.topExpenses.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap text-[9px] pt-0.5" style={{ color: 'var(--text-muted)' }}>
                  <span>Terbesar:</span>
                  {summary.topExpenses.map((te, idx) => (
                    <span key={idx} className="px-1.5 py-0.2 rounded font-mono-num" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-secondary)' }}>
                      {te.note.slice(0, 18)} <b className="privacy-val">{formatRupiah(te.amount)}</b>
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Dompet / Pos Saldo Grid */}
      <div className={`grid gap-2 ${visiblePots.length > 4 ? 'grid-cols-2 sm:grid-cols-3' : visiblePots.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
        {visiblePots.map((pot) => {
          const val = summary.potBalances[pot.id] || 0;
          return (
            <button
              key={pot.id}
              type="button"
              onClick={() => openPotHistory(pot.id)}
              className="bento-inset px-3 py-2 text-left flex flex-col hover:border-[var(--border-strong)] transition cursor-pointer"
              title={`Lihat riwayat pos ${pot.label}`}
            >
              <span className="text-[10px] uppercase tracking-wider truncate" style={{ color: 'var(--text-muted)' }}>
                {pot.label}
              </span>
              <span
                className="privacy-val font-mono-num text-xs font-bold mt-0.5"
                style={{ color: val < 0 ? 'var(--accent-danger)' : 'var(--text-primary)' }}
              >
                {formatRupiah(val, true)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Glanceable Buku Utang & Piutang Bar */}
      <button
        type="button"
        onClick={() => setDebtModalOpen(true)}
        className="bento-inset px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] hover:border-[var(--border-strong)] transition cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-secondary)' }}>
          <BookMarked className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
          Buku Utang
        </span>
        <span className="flex items-center gap-3 font-mono-num">
          <span style={{ color: debtSummary.utang > 0 ? 'var(--accent-danger)' : 'var(--text-muted)' }}>
            Utang: <strong className="privacy-val">{formatRupiah(debtSummary.utang, true)}</strong>
          </span>
          <span style={{ color: debtSummary.piutang > 0 ? 'var(--accent-sawah)' : 'var(--text-muted)' }}>
            Piutang: <strong className="privacy-val">{formatRupiah(debtSummary.piutang, true)}</strong>
          </span>
        </span>
      </button>

      <DebtBookModal
        open={debtModalOpen}
        onClose={() => setDebtModalOpen(false)}
        debts={debts}
        setDebts={setDebts}
      />

      {/* ================= POPUP: TAGIHAN & TRANSAKSI RUTIN ================= */}
      {recurringModalOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setRecurringModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-lg p-5 flex flex-col gap-3.5 max-h-[88vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Repeat className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                <div>
                  <h3 className="font-display text-base font-semibold">Tagihan &amp; Transaksi Rutin</h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Wi-Fi, listrik, kuota, cicilan — 1 klik langsung tercatat ke Keuangan ({monthLabel})
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setRecurringModalOpen(false)} className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddBill} className="bento-inset p-3 flex flex-col gap-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Nama (cth: Wi-Fi)"
                  value={recForm.title}
                  onChange={(e) => setRecForm((f) => ({ ...f, title: e.target.value }))}
                  className="bento-card px-2.5 py-1.5 text-xs outline-none col-span-2"
                />
                <select
                  value={recForm.type}
                  onChange={(e) => setRecForm((f) => ({ ...f, type: e.target.value }))}
                  className="bento-card px-2 py-1.5 text-xs outline-none"
                >
                  <option value="expense">Pengeluaran</option>
                  <option value="income">Pemasukan</option>
                </select>
                <input
                  type="number"
                  min="1"
                  max="31"
                  placeholder="Tgl (1-31)"
                  value={recForm.dueDay}
                  onChange={(e) => setRecForm((f) => ({ ...f, dueDay: e.target.value }))}
                  className="bento-card px-2 py-1.5 text-xs font-mono-num outline-none"
                  title="Tanggal jatuh tempo tiap bulan"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={recForm.pot}
                  onChange={(e) => setRecForm((f) => ({ ...f, pot: e.target.value }))}
                  className="bento-card px-2 py-1.5 text-xs outline-none"
                >
                  {pots.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
                <input
                  type="number"
                  required
                  min="1"
                  placeholder="Nominal (Rp)"
                  value={recForm.amount}
                  onChange={(e) => setRecForm((f) => ({ ...f, amount: e.target.value }))}
                  className="bento-card flex-1 min-w-[120px] px-2.5 py-1.5 text-xs font-mono-num outline-none"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah
                </button>
              </div>
            </form>

            <div className="flex-1 overflow-y-auto slim-scroll pr-1 flex flex-col gap-2">
              {bills.length === 0 ? (
                <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
                  Belum ada daftar tagihan rutin bulanan.
                </p>
              ) : (
                bills.map((b) => {
                  const paid = b.lastPaidMonth === currentMonth;
                  const potName = pots.find((p) => p.id === b.pot)?.label || b.pot;
                  return (
                    <div key={b.id} className="bento-inset px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold truncate">{b.title}</span>
                          <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                            · Tgl {b.dueDay}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono-num mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          {potName} ·{' '}
                          <strong style={{ color: b.type === 'income' ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}>
                            {b.type === 'income' ? '+' : '-'}{formatRupiah(b.amount)}
                          </strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {paid ? (
                          <span className="text-[10px] font-semibold px-2 py-1 rounded-md" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent-sawah)' }}>
                            ✓ Lunas bln ini
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handlePayBillNow(b)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                            style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                          >
                            {b.type === 'income' ? 'Catat Masuk' : 'Bayar'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteBill(b.id)}
                          className="p-1 opacity-55 hover:opacity-100 cursor-pointer"
                          style={{ color: 'var(--accent-danger)' }}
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

      {/* ================= POPUP: TRANSFER ANTAR DOMPET ================= */}
      {transferModalOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setTransferModalOpen(false)}
        >
          <form
            onSubmit={handleSaveTransfer}
            onClick={(e) => e.stopPropagation()}
            className="bento-card w-full max-w-md p-5 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4" style={{ color: 'var(--accent-weather)' }} />
                <h3 className="font-display text-base font-semibold">Transfer Antar Dompet</h3>
              </div>
              <button type="button" onClick={() => setTransferModalOpen(false)} className="p-1 opacity-70 hover:opacity-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Dari Dompet</span>
                <select
                  value={transferForm.fromPot}
                  onChange={(e) => setTransferForm((f) => ({ ...f, fromPot: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs outline-none"
                >
                  {pots.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} ({formatRupiah(summary.potBalances[p.id] || 0, true)})
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Ke Dompet</span>
                <select
                  value={transferForm.toPot}
                  onChange={(e) => setTransferForm((f) => ({ ...f, toPot: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs outline-none"
                >
                  {pots.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} ({formatRupiah(summary.potBalances[p.id] || 0, true)})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {Number(String(transferForm.amount).replace(/[^\d]/g, '')) > 0 && transferForm.fromPot !== transferForm.toPot && (() => {
              const amt = Number(String(transferForm.amount).replace(/[^\d]/g, ''));
              const fromBal = (summary.potBalances[transferForm.fromPot] || 0) - amt;
              const toBal = (summary.potBalances[transferForm.toPot] || 0) + amt;
              return (
                <div className="bento-inset px-3 py-2 text-[11px] font-mono-num flex items-center justify-between gap-2">
                  <span style={{ color: 'var(--text-muted)' }}>
                    Asal jadi: <strong style={{ color: fromBal < 0 ? 'var(--accent-danger)' : 'var(--text-primary)' }}>{formatRupiah(fromBal, true)}</strong>
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    Tujuan jadi: <strong style={{ color: toBal < 0 ? 'var(--accent-danger)' : 'var(--accent-sawah)' }}>{formatRupiah(toBal, true)}</strong>
                  </span>
                </div>
              );
            })()}

            <div className="grid grid-cols-2 gap-2.5">
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Nominal (Rp)</span>
                <input
                  type="number"
                  required
                  min="1"
                  placeholder="cth: 1000000"
                  value={transferForm.amount}
                  onChange={(e) => setTransferForm((f) => ({ ...f, amount: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs font-mono-num outline-none"
                />
              </label>
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Tanggal</span>
                <input
                  type="date"
                  value={transferForm.date}
                  onChange={(e) => setTransferForm((f) => ({ ...f, date: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs font-mono-num outline-none"
                />
              </label>
            </div>

            <label className="text-xs flex flex-col gap-1">
              <span style={{ color: 'var(--text-secondary)' }}>Catatan (opsional)</span>
              <input
                type="text"
                placeholder="cth: Top-up modal pupuk"
                value={transferForm.note}
                onChange={(e) => setTransferForm((f) => ({ ...f, note: e.target.value }))}
                className="bento-inset px-2.5 py-2 text-xs outline-none"
              />
            </label>

            {transferForm.fromPot === transferForm.toPot && (
              <p className="text-[11px]" style={{ color: 'var(--accent-danger)' }}>
                Dompet asal dan tujuan harus berbeda.
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTransferModalOpen(false)}
                className="px-3 py-1.5 rounded-lg text-xs border cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={transferForm.fromPot === transferForm.toPot}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: 'var(--accent-weather)', color: '#04121c' }}
              >
                Transfer Sekarang
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= POPUP: KELOLA DOMPET ================= */}
      {potModalOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPotModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-md p-5 flex flex-col gap-3.5 max-h-[85vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold">Kelola Dompet / Pos</h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Edit nama dompet langsung atau tambah dompet baru (cth: BRI, BCA, Cash)
                </p>
              </div>
              <button type="button" onClick={() => setPotModalOpen(false)} className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddPot} className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Nama dompet baru (cth: Bank BRI / Cash)"
                value={newPotName}
                onChange={(e) => setNewPotName(e.target.value)}
                className="bento-inset flex-1 min-w-0 px-3 py-2 text-xs outline-none"
              />
              <button
                type="submit"
                disabled={!newPotName.trim()}
                className="px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            </form>

            <div className="flex-1 overflow-y-auto slim-scroll pr-1 flex flex-col gap-2">
              {pots.map((p) => (
                <div key={p.id} className="bento-inset px-2.5 py-2 flex items-center gap-2">
                  <input
                    type="text"
                    value={p.label}
                    onChange={(e) => handleRenamePot(p.id, e.target.value)}
                    className="bento-card flex-1 min-w-0 px-2.5 py-1 text-xs font-medium outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleDeletePot(p.id)}
                    disabled={pots.length <= 1}
                    className="p-1.5 rounded-md opacity-60 hover:opacity-100 disabled:opacity-20 cursor-pointer"
                    style={{ color: 'var(--accent-danger)' }}
                    title="Hapus dompet"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {trendModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setTrendModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-xl p-5 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold">Tren Arus Kas 6 Bulan</h3>
                <p className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  Rata-rata pengeluaran {formatRupiah(trend.avgExpense, true)}/bulan
                </p>
              </div>
              <button type="button" onClick={() => setTrendModalOpen(false)} className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-6 gap-2 items-end h-44">
              {trend.rows.map((r) => (
                <div key={r.key} className="flex flex-col items-center gap-1 h-full justify-end">
                  <div className="flex items-end gap-1 w-full flex-1">
                    <div
                      className="flex-1 rounded-t"
                      title={`Masuk ${formatRupiah(r.income)}`}
                      style={{ height: `${Math.max(2, (r.income / trend.max) * 100)}%`, backgroundColor: 'var(--accent-sawah)' }}
                    />
                    <div
                      className="flex-1 rounded-t"
                      title={`Keluar ${formatRupiah(r.expense)}`}
                      style={{ height: `${Math.max(2, (r.expense / trend.max) * 100)}%`, backgroundColor: 'var(--accent-danger)' }}
                    />
                  </div>
                  <span className="text-[10px] font-mono-num capitalize" style={{ color: 'var(--text-secondary)' }}>
                    {r.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-6 gap-2 text-[10px] font-mono-num text-center" style={{ color: 'var(--text-muted)' }}>
              {trend.rows.map((r) => (
                <div key={r.key}>
                  <span style={{ color: r.income - r.expense >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}>
                    {r.income - r.expense >= 0 ? '+' : ''}
                    {formatRupiah(r.income - r.expense, true)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-4 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: 'var(--accent-sawah)' }} /> Masuk
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: 'var(--accent-danger)' }} /> Keluar
              </span>
              <span>Angka di bawah = selisih bulanan</span>
            </div>
          </div>
        </div>
      )}

      {/* ================= POPUP 1: RIWAYAT TRANSAKSI ================= */}
      {historyModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setHistoryModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-xl p-5 flex flex-col gap-4 max-h-[88vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold">
                  Riwayat Transaksi · {historyMonth === 'all' ? 'Semua Bulan' : formatMonthKey(historyMonth)}
                </h3>
                <p className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  {filteredHistory.length} transaksi · Saldo bersih {formatRupiah(summary.balance)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportFinanceCsv}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-inset)' }}
                  title="Unduh semua transaksi ke file Excel (.csv)"
                >
                  <Download className="w-3.5 h-3.5" />
                  Excel
                </button>
                <button
                  type="button"
                  onClick={() => setAddModalOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Transaksi
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryModalOpen(false)}
                  className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Filter by Month & Pos */}
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={historyMonth}
                onChange={(e) => setHistoryMonth(e.target.value)}
                className="bento-inset px-2.5 py-1 text-xs font-medium outline-none cursor-pointer"
                style={{ color: 'var(--accent-primary)', borderColor: 'var(--border-strong)' }}
                title="Pilih bulan transaksi"
              >
                <option value="all">Semua Bulan ({scopedTransactions.length})</option>
                {availableHistoryMonths.map((mk) => (
                  <option key={mk} value={mk}>
                    {formatMonthKey(mk)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setFilterPot('all')}
                className="px-2.5 py-1 rounded-lg text-xs border cursor-pointer"
                style={{
                  backgroundColor: filterPot === 'all' ? 'var(--bg-card-elevated)' : 'var(--bg-inset)',
                  borderColor: filterPot === 'all' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: filterPot === 'all' ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                Semua Pos
              </button>
              {pots.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setFilterPot(p.id)}
                  className="px-2.5 py-1 rounded-lg text-xs border cursor-pointer"
                  style={{
                    backgroundColor: filterPot === p.id ? 'var(--bg-card-elevated)' : 'var(--bg-inset)',
                    borderColor: filterPot === p.id ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    color: filterPot === p.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto slim-scroll pr-1 flex flex-col gap-2 min-h-[200px]">
              {filteredHistory.length === 0 ? (
                <div className="text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Belum ada transaksi untuk filter ini.
                </div>
              ) : (
                <>
                {filteredHistory.slice(0, historyLimit).map((tx) => {
                  const isIncome = tx.type === 'income' || tx.type === 'transfer_in';
                  const potLabel = pots.find((p) => p.id === tx.pot)?.label || tx.pot;
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border"
                      style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: 'var(--bg-card)',
                            color: isIncome ? 'var(--accent-sawah)' : 'var(--accent-danger)',
                          }}
                        >
                          {isIncome ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate">{tx.note}</p>
                          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {potLabel}
                            {tx.plotId && sawahPlots.find((p) => p.id === tx.plotId)
                              ? ` · ${sawahPlots.find((p) => p.id === tx.plotId).name}`
                              : ''}
                            {' · '}{formatShortDate(tx.date)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className="font-mono-num text-xs font-bold"
                          style={{
                            color: isIncome
                              ? isNightTheme
                                ? 'var(--accent-primary)'
                                : 'var(--accent-sawah)'
                              : 'var(--accent-danger)',
                          }}
                        >
                          {isIncome ? '+' : '-'}{formatRupiah(tx.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDelete(tx.id)}
                          className="opacity-40 hover:opacity-100 p-1 rounded transition cursor-pointer"
                          style={{ color: 'var(--accent-danger)' }}
                          title="Hapus transaksi"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {filteredHistory.length > historyLimit && (
                  <button
                    type="button"
                    onClick={() => setHistoryLimit((n) => n + 60)}
                    className="w-full py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-strong)', color: 'var(--accent-primary)' }}
                  >
                    Muat Lebih Banyak (sisa {filteredHistory.length - historyLimit} transaksi)
                  </button>
                )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= POPUP 2: QUICK-ADD TRANSAKSI ================= */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setAddModalOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="bento-card w-full max-w-md p-5 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">Quick-Add Transaksi</h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, type: 'expense' }))}
                className="py-2 rounded-lg text-xs font-semibold border transition cursor-pointer"
                style={{
                  backgroundColor: form.type === 'expense' ? 'var(--bg-card-elevated)' : 'var(--bg-inset)',
                  borderColor: form.type === 'expense' ? 'var(--accent-danger)' : 'var(--border-subtle)',
                  color: form.type === 'expense' ? 'var(--accent-danger)' : 'var(--text-secondary)',
                }}
              >
                Pengeluaran
              </button>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, type: 'income' }))}
                className="py-2 rounded-lg text-xs font-semibold border transition cursor-pointer"
                style={{
                  backgroundColor: form.type === 'income' ? 'var(--bg-card-elevated)' : 'var(--bg-inset)',
                  borderColor: form.type === 'income' ? 'var(--accent-sawah)' : 'var(--border-subtle)',
                  color: form.type === 'income' ? 'var(--accent-sawah)' : 'var(--text-secondary)',
                }}
              >
                Pemasukan
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs flex flex-col gap-1">
                <span style={{ color: 'var(--text-secondary)' }}>Pos / Kantong</span>
                <select
                  value={form.pot}
                  onChange={(e) => setForm((f) => ({ ...f, pot: e.target.value }))}
                  className="bento-inset px-2.5 py-2 text-xs outline-none"
                >
                  {pots.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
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
                  className="bento-inset px-2.5 py-2 text-xs font-mono-num outline-none"
                />
              </label>
            </div>

            {(() => {
              const curPot = pots.find((p) => p.id === form.pot);
              const isSawah = form.pot === 'sawah' || /sawah|tani|padi/i.test(`${form.pot} ${curPot?.label || ''}`);
              if (!isSawah || !sawahPlots.length) return null;
              return (
                <label className="text-xs flex flex-col gap-1">
                  <span style={{ color: 'var(--text-secondary)' }}>Petak Sawah (opsional · untuk RAB vs Riil)</span>
                  <select
                    value={form.plotId}
                    onChange={(e) => setForm((f) => ({ ...f, plotId: e.target.value }))}
                    className="bento-inset px-2.5 py-2 text-xs outline-none"
                  >
                    <option value="">Umum / Gabungan Semua Petak</option>
                    {sawahPlots.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.name} ({pl.ownership === 'sewa' ? 'Sewa' : 'Milik'})
                      </option>
                    ))}
                  </select>
                </label>
              );
            })()}

            <label className="text-xs flex flex-col gap-1">
              <span style={{ color: 'var(--text-secondary)' }}>Nominal (Rp)</span>
              <input
                type="number"
                min="1000"
                step="1000"
                placeholder="cth: 250000"
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                className="bento-inset px-2.5 py-2 text-xs font-mono-num outline-none"
                required
              />
            </label>

            <label className="text-xs flex flex-col gap-1">
              <span style={{ color: 'var(--text-secondary)' }}>Catatan</span>
              <input
                type="text"
                placeholder="cth: Belanja bulanan / pembayaran proyek"
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                className="bento-inset px-2.5 py-2 text-xs outline-none"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs border cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
});
