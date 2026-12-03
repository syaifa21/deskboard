import React, { useState } from 'react';
import { Target, Plus, Minus, Trash2, X, CheckCircle2, SlidersHorizontal } from 'lucide-react';
import { formatRupiah, formatNumber } from '../utils/format';

const GOAL_CATEGORIES = ['Finansial', 'Proyek', 'Habit'];

export default function GoalsWidget({ goals, setGoals, isNightTheme }) {
  const [manageModalOpen, setManageModalOpen] = useState(false);
  const [addFormVisible, setAddFormVisible] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'Finansial',
    current: 0,
    target: 10000000,
    step: 500000,
    unit: 'Rp',
    isCurrency: true,
  });

  const adjustGoal = (id, direction) => {
    setGoals((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        const delta = (Number(g.step) || 1) * direction;
        const nextVal = Math.max(0, (Number(g.current) || 0) + delta);
        return { ...g, current: nextVal };
      })
    );
  };

  const deleteGoal = (id) => {
    setGoals((prev) => prev.filter((g) => g.id !== id));
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const isCurrency = form.category === 'Finansial' && form.isCurrency;
    const item = {
      id: `goal-${Date.now()}`,
      title: form.title.trim(),
      category: form.category,
      current: Math.max(0, Number(form.current) || 0),
      target: Math.max(1, Number(form.target) || 1),
      step: Math.max(1, Number(form.step) || 1),
      unit: isCurrency ? 'Rp' : form.unit.trim() || 'unit',
      isCurrency,
    };
    setGoals((prev) => [...prev, item]);
    setAddFormVisible(false);
    setForm({
      title: '',
      category: 'Finansial',
      current: 0,
      target: 10000000,
      step: 500000,
      unit: 'Rp',
      isCurrency: true,
    });
  };

  const getBarColor = (category) => {
    if (isNightTheme) return '#f59e0b';
    if (category === 'Finansial') return '#10b981';
    if (category === 'Proyek') return '#38bdf8';
    return '#f59e0b';
  };

  return (
    <section className="bento-card p-5 lg:p-6 flex flex-col justify-between gap-3.5 h-full min-h-[200px] lg:min-h-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--bg-inset)', border: '1px solid var(--border-subtle)' }}
          >
            <Target className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold leading-tight">Target &amp; Progress</h2>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {goals.length} target aktif · ketuk kartu untuk update
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setAddFormVisible(false);
            setManageModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition hover:border-[var(--border-strong)] cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-inset)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Kelola
        </button>
      </div>

      {/* Clean Glanceable 2-Column Progress Bars (Click Opens Manage Popup) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 my-auto">
        {goals.slice(0, 4).map((goal) => {
          const pct = Math.min(100, Math.round(((Number(goal.current) || 0) / Math.max(1, Number(goal.target) || 1)) * 100));
          const barColor = getBarColor(goal.category);
          const progressText = goal.isCurrency
            ? `${formatRupiah(goal.current, true)} / ${formatRupiah(goal.target, true)}`
            : `${formatNumber(goal.current)} / ${formatNumber(goal.target)} ${goal.unit}`;

          return (
            <button
              key={goal.id}
              type="button"
              onClick={() => {
                setAddFormVisible(false);
                setManageModalOpen(true);
              }}
              className="bento-inset px-3.5 py-3 text-left flex flex-col gap-2 hover:border-[var(--border-strong)] transition cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold truncate">{goal.title}</span>
                <span className="font-mono-num text-xs font-bold shrink-0" style={{ color: barColor }}>
                  {pct}%
                </span>
              </div>

              <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--slider-track)' }}>
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${pct}%`, backgroundColor: barColor }}
                />
              </div>

              <div className="flex items-center justify-between text-[10px]">
                <span className="uppercase tracking-wider font-medium" style={{ color: 'var(--text-muted)' }}>
                  {goal.category}
                </span>
                <span className="font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                  {progressText}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* ================= POPUP: KELOLA & UPDATE TARGET ================= */}
      {manageModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setManageModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-xl p-5 flex flex-col gap-4 max-h-[88vh] overflow-y-auto slim-scroll"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold">Kelola Target &amp; Progress</h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Update progres cepat dengan +/- atau tambah target baru
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAddFormVisible((v) => !v)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  {addFormVisible ? 'Tutup Form' : 'Target Baru'}
                </button>
                <button
                  type="button"
                  onClick={() => setManageModalOpen(false)}
                  className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {addFormVisible && (
              <form onSubmit={handleSave} className="bento-inset p-4 flex flex-col gap-3">
                <label className="text-xs flex flex-col gap-1">
                  <span style={{ color: 'var(--text-secondary)' }}>Nama Target</span>
                  <input
                    type="text"
                    placeholder="cth: Beli Pompa Air Sawah / Baca Buku 12x"
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    className="bento-card px-2.5 py-2 text-xs outline-none"
                    required
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Kategori</span>
                    <select
                      value={form.category}
                      onChange={(e) => {
                        const cat = e.target.value;
                        const isFin = cat === 'Finansial';
                        setForm((f) => ({
                          ...f,
                          category: cat,
                          isCurrency: isFin,
                          unit: isFin ? 'Rp' : cat === 'Habit' ? 'hari' : 'tahap',
                          target: isFin ? 10000000 : 10,
                          step: isFin ? 500000 : 1,
                        }));
                      }}
                      className="bento-card px-2.5 py-2 text-xs outline-none"
                    >
                      {GOAL_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Satuan</span>
                    <input
                      type="text"
                      value={form.unit}
                      disabled={form.category === 'Finansial' && form.isCurrency}
                      onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                      className="bento-card px-2.5 py-2 text-xs outline-none disabled:opacity-50"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Saat Ini</span>
                    <input
                      type="number"
                      min="0"
                      value={form.current}
                      onChange={(e) => setForm((f) => ({ ...f, current: e.target.value }))}
                      className="bento-card px-2.5 py-2 text-xs font-mono-num outline-none"
                    />
                  </label>
                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Target</span>
                    <input
                      type="number"
                      min="1"
                      value={form.target}
                      onChange={(e) => setForm((f) => ({ ...f, target: e.target.value }))}
                      className="bento-card px-2.5 py-2 text-xs font-mono-num outline-none"
                      required
                    />
                  </label>
                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Step (+/-)</span>
                    <input
                      type="number"
                      min="1"
                      value={form.step}
                      onChange={(e) => setForm((f) => ({ ...f, step: e.target.value }))}
                      className="bento-card px-2.5 py-2 text-xs font-mono-num outline-none"
                    />
                  </label>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Tambahkan Target
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-col gap-2.5">
              {goals.map((goal) => {
                const pct = Math.min(100, Math.round(((Number(goal.current) || 0) / Math.max(1, Number(goal.target) || 1)) * 100));
                const barColor = getBarColor(goal.category);
                const progressText = goal.isCurrency
                  ? `${formatRupiah(goal.current)} / ${formatRupiah(goal.target)}`
                  : `${formatNumber(goal.current)} / ${formatNumber(goal.target)} ${goal.unit}`;

                return (
                  <div
                    key={goal.id}
                    className="bento-inset p-3.5 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded"
                          style={{ backgroundColor: 'var(--bg-card)', color: barColor }}
                        >
                          {goal.category}
                        </span>
                        <span className="text-xs font-semibold truncate">{goal.title}</span>
                      </div>
                      <span className="font-mono-num text-sm font-bold" style={{ color: barColor }}>
                        {pct}%
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--slider-track)' }}>
                      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: barColor }} />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                        {progressText}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => adjustGoal(goal.id, -1)}
                          className="px-2.5 py-1 rounded-lg border inline-flex items-center gap-1 text-xs cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustGoal(goal.id, 1)}
                          className="px-2.5 py-1 rounded-lg border inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                          style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-card)', color: barColor }}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteGoal(goal.id)}
                          className="p-1.5 rounded-lg opacity-45 hover:opacity-100 cursor-pointer"
                          style={{ color: 'var(--accent-danger)' }}
                          title="Hapus target"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
