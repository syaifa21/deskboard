import React, { useState, useMemo } from 'react';
import {
  Wallet,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Trash2,
  X,
  CheckCircle2,
  History,
} from 'lucide-react';
import { FINANCE_POTS } from '../data/defaultData';
import { formatRupiah, formatShortDate, getCurrentMonthKey, getOffsetIsoDate } from '../utils/format';

export default function FinanceWidget({ transactions, setTransactions, isNightTheme }) {
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [filterPot, setFilterPot] = useState('all');

  const [form, setForm] = useState({
    type: 'expense',
    pot: 'operasional',
    amount: '',
    note: '',
    date: getOffsetIsoDate(0),
  });

  const currentMonth = getCurrentMonthKey();

  const summary = useMemo(() => {
    const monthly = transactions.filter((t) => (t.date || '').startsWith(currentMonth));
    let income = 0;
    let expense = 0;
    const potBalances = {};
    FINANCE_POTS.forEach((p) => {
      potBalances[p.id] = 0;
    });

    monthly.forEach((t) => {
      const amt = Number(t.amount) || 0;
      if (t.type === 'income') {
        income += amt;
        potBalances[t.pot] = (potBalances[t.pot] || 0) + amt;
      } else {
        expense += amt;
        potBalances[t.pot] = (potBalances[t.pot] || 0) - amt;
      }
    });

    const sorted = [...monthly].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    return {
      income,
      expense,
      balance: income - expense,
      potBalances,
      allMonthly: sorted,
    };
  }, [transactions, currentMonth]);

  const filteredHistory = useMemo(() => {
    if (filterPot === 'all') return summary.allMonthly;
    return summary.allMonthly.filter((t) => t.pot === filterPot);
  }, [summary.allMonthly, filterPot]);

  const monthLabel = useMemo(() => {
    return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date());
  }, []);

  const handleSave = (e) => {
    e.preventDefault();
    const amt = Number(String(form.amount).replace(/[^\d]/g, ''));
    if (!amt) return;

    const item = {
      id: `fin-${Date.now()}`,
      type: form.type,
      pot: form.pot,
      amount: amt,
      note: form.note.trim() || (form.type === 'income' ? 'Pemasukan' : 'Pengeluaran'),
      date: form.date || getOffsetIsoDate(0),
    };

    setTransactions((prev) => [item, ...prev]);
    setForm({
      type: 'expense',
      pot: 'operasional',
      amount: '',
      note: '',
      date: getOffsetIsoDate(0),
    });
    setAddModalOpen(false);
  };

  const handleDelete = (id) => {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  };

  const openPotHistory = (potId) => {
    setFilterPot(potId);
    setHistoryModalOpen(true);
  };

  return (
    <section className="bento-card p-5 lg:p-6 flex flex-col justify-between gap-4 h-full min-h-[220px] lg:min-h-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--bg-inset)', border: '1px solid var(--border-subtle)' }}
          >
            <Wallet className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold leading-tight">Keuangan</h2>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {monthLabel} · {summary.allMonthly.length} transaksi
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openPotHistory('all')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <History className="w-3.5 h-3.5" />
            Riwayat
          </button>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer"
            style={{
              backgroundColor: 'var(--glow-primary)',
              borderColor: 'var(--border-strong)',
              color: 'var(--accent-primary)',
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            Catat
          </button>
        </div>
      </div>

      {/* Hero Sisa Saldo + Masuk / Keluar */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="text-[10px] uppercase tracking-wider block" style={{ color: 'var(--text-muted)' }}>
            Sisa Saldo Bulan Ini
          </span>
          <span className="font-mono-num text-2xl lg:text-3xl font-bold leading-tight block mt-0.5">
            {formatRupiah(summary.balance)}
          </span>
        </div>

        <div className="flex items-center gap-4 text-right font-mono-num">
          <div>
            <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Masuk</span>
            <span className="text-xs sm:text-sm font-bold" style={{ color: 'var(--accent-sawah)' }}>
              +{formatRupiah(summary.income, true)}
            </span>
          </div>
          <div className="border-l pl-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Keluar</span>
            <span className="text-xs sm:text-sm font-bold" style={{ color: 'var(--accent-danger)' }}>
              -{formatRupiah(summary.expense, true)}
            </span>
          </div>
        </div>
      </div>

      {/* 4 Compact Pos Chips (Click to Filter History Popup) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {FINANCE_POTS.map((pot) => {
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
                className="font-mono-num text-xs font-bold mt-0.5"
                style={{ color: val < 0 ? 'var(--accent-danger)' : 'var(--text-primary)' }}
              >
                {formatRupiah(val, true)}
              </span>
            </button>
          );
        })}
      </div>

      {/* ================= POPUP 1: RIWAYAT TRANSAKSI ================= */}
      {historyModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setHistoryModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-xl p-5 flex flex-col gap-4 max-h-[88vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold">Riwayat Transaksi · {monthLabel}</h3>
                <p className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  Saldo bersih {formatRupiah(summary.balance)}
                </p>
              </div>
              <div className="flex items-center gap-2">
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

            {/* Filter by Pos */}
            <div className="flex flex-wrap gap-1.5">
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
              {FINANCE_POTS.map((p) => (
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
                filteredHistory.map((tx) => {
                  const isIncome = tx.type === 'income';
                  const potLabel = FINANCE_POTS.find((p) => p.id === tx.pot)?.label || tx.pot;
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
                            {potLabel} · {formatShortDate(tx.date)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className="font-mono-num text-xs font-bold"
                          style={{
                            color: isIncome
                              ? isNightTheme
                                ? '#fbbf24'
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
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= POPUP 2: QUICK-ADD TRANSAKSI ================= */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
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
                  {FINANCE_POTS.map((p) => (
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
}
