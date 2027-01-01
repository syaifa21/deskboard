import React, { useState, useMemo } from 'react';
import {
  CalendarDays,
  CheckSquare,
  StickyNote,
  Plus,
  Trash2,
  X,
  Pin,
  ChevronLeft,
  ChevronRight,
  Check,
  Clock,
  Sprout,
  Edit3,
} from 'lucide-react';
import { formatShortDate, getEstimatedHarvestDate, getOffsetIsoDate } from '../utils/format';

const EVENT_CATEGORIES = [
  { id: 'umum', label: 'Umum' },
  { id: 'sawah', label: 'Sawah' },
  { id: 'kerja', label: 'Kerja' },
  { id: 'penting', label: 'Penting' },
];

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function toIsoLocal(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default React.memo(function AgendaMemoWidget({
  plannerData,
  setPlannerData,
  plots = [],
  isNightTheme,
  compact = false,
}) {
  const events = plannerData?.events || [];
  const todos = plannerData?.todos || [];
  const memos = plannerData?.memos || [];

  const todayIso = getOffsetIsoDate(0);

  // Popup state (single 3-tab modal)
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('calendar'); // 'calendar' | 'todo' | 'memo'

  // Calendar state
  const [viewMonth, setViewMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [eventForm, setEventForm] = useState({
    title: '',
    time: '',
    category: 'umum',
    note: '',
  });

  // Todo state
  const [todoFilter, setTodoFilter] = useState('all'); // 'all' | 'active' | 'done'
  const [todoForm, setTodoForm] = useState({
    title: '',
    priority: 'normal',
    dueDate: '',
    repeatDays: 0,
  });

  // Memo state
  const [editingMemoId, setEditingMemoId] = useState(null);
  const [memoForm, setMemoForm] = useState({
    title: '',
    content: '',
    pinned: true,
  });

  // Auto-derive Sawah harvest markers for calendar
  const harvestEvents = useMemo(() => {
    return plots
      .map((plot) => {
        const dt = getEstimatedHarvestDate(plot.tanggalTanam, plot.targetPanenHST);
        if (!dt) return null;
        return {
          id: `harvest-${plot.id}`,
          title: `Est. Panen: ${plot.name}`,
          date: toIsoLocal(dt),
          time: '',
          category: 'sawah',
          note: `${plot.varietas || 'Padi'} · ${plot.luasBata} bata`,
          isAutoHarvest: true,
        };
      })
      .filter(Boolean);
  }, [plots]);

  const allCalendarEvents = useMemo(
    () => [...events, ...harvestEvents].sort((a, b) => (a.date || '').localeCompare(b.date || '')),
    [events, harvestEvents]
  );

  const eventsByDate = useMemo(() => {
    const map = {};
    allCalendarEvents.forEach((ev) => {
      if (!ev.date) return;
      if (!map[ev.date]) map[ev.date] = [];
      map[ev.date].push(ev);
    });
    return map;
  }, [allCalendarEvents]);

  // Surface glance items
  const activeTodos = useMemo(() => todos.filter((t) => !t.done), [todos]);
  const upcomingEvent = useMemo(
    () => allCalendarEvents.find((ev) => (ev.date || '') >= todayIso) || null,
    [allCalendarEvents, todayIso]
  );
  const pinnedMemo = useMemo(
    () => memos.find((m) => m.pinned) || memos[0] || null,
    [memos]
  );

  // Calendar month matrix
  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];

    for (let i = 0; i < startOffset; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    return cells;
  }, [viewMonth]);

  const monthTitle = useMemo(
    () => new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(viewMonth),
    [viewMonth]
  );

  const openModalTab = (tab) => {
    setActiveTab(tab);
    setModalOpen(true);
  };

  // Handlers: Todo
  const toggleTodo = (id) => {
    setPlannerData((prev) => ({
      ...prev,
      todos: (prev.todos || []).map((t) => {
        if (t.id !== id) return t;
        const repeat = Number(t.repeatDays) || 0;
        if (repeat > 0 && !t.done) {
          const base = t.dueDate && t.dueDate > todayIso ? t.dueDate : todayIso;
          const d = new Date(`${base}T00:00:00`);
          d.setDate(d.getDate() + repeat);
          return { ...t, done: false, dueDate: toIsoLocal(d) };
        }
        return { ...t, done: !t.done };
      }),
    }));
  };

  const handleAddTodo = (e) => {
    e.preventDefault();
    if (!todoForm.title.trim()) return;
    const item = {
      id: `todo-${Date.now()}`,
      title: todoForm.title.trim(),
      done: false,
      priority: todoForm.priority,
      dueDate: todoForm.dueDate || '',
      repeatDays: Number(todoForm.repeatDays) || 0,
    };
    setPlannerData((prev) => ({
      ...prev,
      todos: [item, ...(prev.todos || [])],
    }));
    setTodoForm({ title: '', priority: 'normal', dueDate: '', repeatDays: 0 });
  };

  const deleteTodo = (id) => {
    setPlannerData((prev) => ({
      ...prev,
      todos: (prev.todos || []).filter((t) => t.id !== id),
    }));
  };

  const clearDoneTodos = () => {
    setPlannerData((prev) => ({
      ...prev,
      todos: (prev.todos || []).filter((t) => !t.done),
    }));
  };

  // Handlers: Calendar Event
  const handleAddEvent = (e) => {
    e.preventDefault();
    if (!eventForm.title.trim()) return;
    const item = {
      id: `evt-${Date.now()}`,
      title: eventForm.title.trim(),
      date: selectedDate || todayIso,
      time: eventForm.time || '',
      category: eventForm.category || 'umum',
      note: eventForm.note.trim(),
    };
    setPlannerData((prev) => ({
      ...prev,
      events: [...(prev.events || []), item],
    }));
    setEventForm({ title: '', time: '', category: 'umum', note: '' });
  };

  const deleteEvent = (id) => {
    setPlannerData((prev) => ({
      ...prev,
      events: (prev.events || []).filter((ev) => ev.id !== id),
    }));
  };

  // Handlers: Memo
  const handleSaveMemo = (e) => {
    e.preventDefault();
    if (!memoForm.title.trim() && !memoForm.content.trim()) return;

    setPlannerData((prev) => {
      const currentMemos = prev.memos || [];
      const clearedPins = memoForm.pinned
        ? currentMemos.map((m) => ({ ...m, pinned: false }))
        : currentMemos;

      if (editingMemoId) {
        return {
          ...prev,
          memos: clearedPins.map((m) =>
            m.id === editingMemoId
              ? {
                  ...m,
                  title: memoForm.title.trim() || 'Memo',
                  content: memoForm.content.trim(),
                  pinned: memoForm.pinned,
                }
              : m
          ),
        };
      }

      const created = {
        id: `memo-${Date.now()}`,
        title: memoForm.title.trim() || 'Catatan Cepat',
        content: memoForm.content.trim(),
        pinned: memoForm.pinned,
      };
      return {
        ...prev,
        memos: [created, ...clearedPins],
      };
    });

    setEditingMemoId(null);
    setMemoForm({ title: '', content: '', pinned: false });
  };

  const startEditMemo = (memo) => {
    setEditingMemoId(memo.id);
    setMemoForm({
      title: memo.title,
      content: memo.content,
      pinned: Boolean(memo.pinned),
    });
  };

  const togglePinMemo = (id) => {
    setPlannerData((prev) => ({
      ...prev,
      memos: (prev.memos || []).map((m) => ({
        ...m,
        pinned: m.id === id ? !m.pinned : false,
      })),
    }));
  };

  const deleteMemo = (id) => {
    setPlannerData((prev) => ({
      ...prev,
      memos: (prev.memos || []).filter((m) => m.id !== id),
    }));
    if (editingMemoId === id) {
      setEditingMemoId(null);
      setMemoForm({ title: '', content: '', pinned: false });
    }
  };

  const filteredTodos = useMemo(() => {
    if (todoFilter === 'active') return todos.filter((t) => !t.done);
    if (todoFilter === 'done') return todos.filter((t) => t.done);
    return todos;
  }, [todos, todoFilter]);

  const getCategoryColor = (cat) => {
    if (isNightTheme) return 'var(--accent-primary)';
    if (cat === 'sawah') return 'var(--accent-sawah)';
    if (cat === 'penting') return 'var(--accent-danger)';
    if (cat === 'kerja') return 'var(--accent-weather)';
    return 'var(--text-muted)';
  };

  const selectedDayEvents = eventsByDate[selectedDate] || [];

  return (
    <section
      className={`bento-card flex flex-col justify-start h-full ${
        compact ? 'p-2.5 sm:p-3 gap-2' : 'p-4 gap-2.5'
      }`}
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center"
            style={{ backgroundColor: 'var(--bg-inset)', border: '1px solid var(--border-subtle)' }}
          >
            <CalendarDays className="w-4 h-4" style={{ color: 'var(--accent-weather)' }} />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold leading-tight">Agenda &amp; Memo</h2>
            <p className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
              {activeTodos.length} task · {events.length} agenda · {memos.length} memo
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => openModalTab('calendar')}
            className="p-1.5 rounded-lg border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--accent-weather)' }}
            title="Buka Kalender Bulanan"
          >
            <CalendarDays className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => openModalTab('todo')}
            className="p-1.5 rounded-lg border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--accent-sawah)' }}
            title="Kelola To-Do List"
          >
            <CheckSquare className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => openModalTab('memo')}
            className="p-1.5 rounded-lg border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
            title="Buka Memo / Catatan"
          >
            <StickyNote className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Upcoming Calendar Event Strip */}
      <button
        type="button"
        onClick={() => openModalTab('calendar')}
        className="bento-inset px-3 py-1.5 flex items-center justify-between gap-2 text-left hover:border-[var(--border-strong)] transition cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: upcomingEvent ? getCategoryColor(upcomingEvent.category) : 'var(--text-muted)' }}
          />
          <span className="text-[11px] font-medium truncate">
            {upcomingEvent ? upcomingEvent.title : 'Belum ada agenda terjadwal'}
          </span>
        </div>
        {upcomingEvent && (
          <span className="text-[10px] font-mono-num shrink-0" style={{ color: 'var(--text-muted)' }}>
            {formatShortDate(upcomingEvent.date).split(' ').slice(0, 2).join(' ')}
            {upcomingEvent.time ? ` · ${upcomingEvent.time}` : ''}
          </span>
        )}
      </button>

      {/* Top 3 Active To-Dos (Directly Checkable on Tablet!) */}
      <div className="flex flex-col gap-1.5">
        {activeTodos.length === 0 ? (
          <button
            type="button"
            onClick={() => openModalTab('todo')}
            className="text-[11px] py-2 text-center rounded-lg border border-dashed cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            Semua task beres! Ketuk untuk tambah to-do
          </button>
        ) : (
          activeTodos.slice(0, compact ? 2 : 3).map((todo) => (
            <div
              key={todo.id}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border"
              style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => toggleTodo(todo.id)}
                className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
              >
                <span
                  className="w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition group-hover:border-[var(--accent-sawah)]"
                  style={{
                    borderColor: todo.priority === 'high' ? 'var(--accent-primary)' : 'var(--border-strong)',
                  }}
                >
                  {todo.done && <Check className="w-3 h-3" />}
                </span>
                <span className="text-xs truncate">{todo.title}</span>
              </button>
              {todo.priority === 'high' && (
                <span
                  className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded shrink-0"
                  style={{ backgroundColor: 'var(--glow-primary)', color: 'var(--accent-primary)' }}
                >
                  Penting
                </span>
              )}
            </div>
          ))
        )}
      </div>

      {/* Pinned Sticky Memo */}
      <button
        type="button"
        onClick={() => openModalTab('memo')}
        className="rounded-xl px-3 py-2 text-left border transition hover:border-[var(--border-strong)] cursor-pointer"
        style={{
          backgroundColor: isNightTheme ? 'var(--glow-primary)' : 'rgba(245, 158, 11, 0.06)',
          borderColor: isNightTheme ? 'var(--border-strong)' : 'rgba(245,158,11,0.22)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider inline-flex items-center gap-1" style={{ color: 'var(--accent-primary)' }}>
            <Pin className="w-2.5 h-2.5" />
            {pinnedMemo ? pinnedMemo.title : 'Memo Meja'}
          </span>
          <span className="text-[9px]" style={{ color: 'var(--text-muted)' }}>
            Edit
          </span>
        </div>
        <p className="text-[11px] line-clamp-2 mt-0.5 leading-snug" style={{ color: 'var(--text-secondary)' }}>
          {pinnedMemo ? pinnedMemo.content : 'Ketuk untuk menulis memo atau catatan tempel...'}
        </p>
      </button>

      {/* ================= POPUP 3-TAB: KALENDER | TO-DO | MEMO ================= */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-3xl p-5 flex flex-col gap-4 max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header + 3 Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className="inline-flex items-center p-1 rounded-xl border"
                style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
              >
                {[
                  { id: 'calendar', label: 'Kalender', icon: CalendarDays },
                  { id: 'todo', label: `To-Do (${activeTodos.length})`, icon: CheckSquare },
                  { id: 'memo', label: `Memo (${memos.length})`, icon: StickyNote },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--bg-card-elevated)' : 'transparent',
                        color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                      }}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* ---------- TAB 1: KALENDER BULANAN ---------- */}
            {activeTab === 'calendar' && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1 min-h-0 overflow-y-auto slim-scroll">
                {/* Month Calendar Grid */}
                <div className="md:col-span-7 bento-inset p-3.5 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display text-sm font-semibold capitalize">{monthTitle}</h4>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const now = new Date();
                          setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                          setSelectedDate(todayIso);
                        }}
                        className="px-2 py-1 rounded text-[10px] border cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      >
                        Hari Ini
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
                        className="p-1 rounded border cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
                        className="p-1 rounded border cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center">
                    {WEEKDAYS.map((w) => (
                      <span key={w} className="text-[10px] font-semibold py-1" style={{ color: 'var(--text-muted)' }}>
                        {w}
                      </span>
                    ))}

                    {calendarDays.map((cell, idx) => {
                      if (!cell) return <div key={`empty-${idx}`} />;
                      const isToday = cell.iso === todayIso;
                      const isSelected = cell.iso === selectedDate;
                      const dayEvents = eventsByDate[cell.iso] || [];

                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          onClick={() => setSelectedDate(cell.iso)}
                          className="h-10 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
                          style={{
                            backgroundColor: isSelected
                              ? 'var(--bg-card-elevated)'
                              : isToday
                                ? 'var(--glow-primary)'
                                : 'transparent',
                            borderColor: isSelected
                              ? 'var(--accent-primary)'
                              : isToday
                                ? 'var(--border-strong)'
                                : 'transparent',
                            color: isToday ? 'var(--accent-primary)' : 'var(--text-primary)',
                          }}
                        >
                          <span className="font-mono-num text-xs font-semibold">{cell.day}</span>
                          <div className="flex items-center gap-0.5 h-1.5">
                            {dayEvents.slice(0, 3).map((ev) => (
                              <span
                                key={ev.id}
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ backgroundColor: getCategoryColor(ev.category) }}
                              />
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Selected Date Events + Add Event Form */}
                <div className="md:col-span-5 flex flex-col gap-3">
                  <div className="bento-inset p-3.5 flex flex-col gap-2.5 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Agenda · {formatShortDate(selectedDate)}</span>
                      <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                        {selectedDayEvents.length} item
                      </span>
                    </div>

                    <div className="flex flex-col gap-1.5 max-h-[150px] overflow-y-auto slim-scroll">
                      {selectedDayEvents.length === 0 ? (
                        <p className="text-[11px] py-3 text-center" style={{ color: 'var(--text-muted)' }}>
                          Tidak ada agenda di tanggal ini.
                        </p>
                      ) : (
                        selectedDayEvents.map((ev) => (
                          <div
                            key={ev.id}
                            className="p-2 rounded-lg border flex items-start justify-between gap-2"
                            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {ev.isAutoHarvest ? (
                                  <Sprout className="w-3 h-3 shrink-0" style={{ color: 'var(--accent-sawah)' }} />
                                ) : (
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: getCategoryColor(ev.category) }}
                                  />
                                )}
                                <span className="text-xs font-semibold truncate">{ev.title}</span>
                              </div>
                              {(ev.time || ev.note) && (
                                <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                  {ev.time && (
                                    <span className="inline-flex items-center gap-0.5 mr-1.5 font-mono-num">
                                      <Clock className="w-2.5 h-2.5" /> {ev.time}
                                    </span>
                                  )}
                                  {ev.note}
                                </p>
                              )}
                            </div>
                            {!ev.isAutoHarvest && (
                              <button
                                type="button"
                                onClick={() => deleteEvent(ev.id)}
                                className="opacity-45 hover:opacity-100 p-1 cursor-pointer"
                                style={{ color: 'var(--accent-danger)' }}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Quick Add Event */}
                  <form onSubmit={handleAddEvent} className="bento-inset p-3.5 flex flex-col gap-2">
                    <span className="text-[11px] font-semibold">Tambah Agenda ({formatShortDate(selectedDate)})</span>
                    <input
                      type="text"
                      placeholder="Judul agenda / jadwal..."
                      value={eventForm.title}
                      onChange={(e) => setEventForm((f) => ({ ...f, title: e.target.value }))}
                      className="bento-card px-2.5 py-1.5 text-xs outline-none"
                      required
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="time"
                        value={eventForm.time}
                        onChange={(e) => setEventForm((f) => ({ ...f, time: e.target.value }))}
                        className="bento-card px-2 py-1.5 text-xs font-mono-num outline-none"
                      />
                      <select
                        value={eventForm.category}
                        onChange={(e) => setEventForm((f) => ({ ...f, category: e.target.value }))}
                        className="bento-card px-2 py-1.5 text-xs outline-none"
                      >
                        {EVENT_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>{c.label}</option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      placeholder="Catatan singkat (opsional)"
                      value={eventForm.note}
                      onChange={(e) => setEventForm((f) => ({ ...f, note: e.target.value }))}
                      className="bento-card px-2.5 py-1.5 text-xs outline-none"
                    />
                    <button
                      type="submit"
                      className="py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-weather)', color: '#03131c' }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Simpan Agenda
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* ---------- TAB 2: TO-DO LIST / TASK ---------- */}
            {activeTab === 'todo' && (
              <div className="flex flex-col gap-3 flex-1 min-h-0 overflow-hidden">
                <form onSubmit={handleAddTodo} className="bento-inset p-3 flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="Tulis task / to-do baru..."
                    value={todoForm.title}
                    onChange={(e) => setTodoForm((f) => ({ ...f, title: e.target.value }))}
                    className="bento-card flex-1 min-w-[180px] px-3 py-2 text-xs outline-none"
                    required
                  />
                  <select
                    value={todoForm.priority}
                    onChange={(e) => setTodoForm((f) => ({ ...f, priority: e.target.value }))}
                    className="bento-card px-2.5 py-2 text-xs outline-none"
                  >
                    <option value="normal">Normal</option>
                    <option value="high">Penting</option>
                  </select>
                  <input
                    type="date"
                    value={todoForm.dueDate}
                    onChange={(e) => setTodoForm((f) => ({ ...f, dueDate: e.target.value }))}
                    className="bento-card px-2.5 py-2 text-xs font-mono-num outline-none"
                  />
                  <select
                    value={todoForm.repeatDays}
                    onChange={(e) => setTodoForm((f) => ({ ...f, repeatDays: Number(e.target.value) }))}
                    className="bento-card px-2.5 py-2 text-xs outline-none"
                    title="Ulangi otomatis setelah dicentang"
                  >
                    <option value={0}>Sekali</option>
                    <option value={1}>Tiap hari</option>
                    <option value={3}>Tiap 3 hari</option>
                    <option value={7}>Tiap minggu</option>
                    <option value={30}>Tiap bulan</option>
                  </select>
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah
                  </button>
                </form>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {[
                      { id: 'all', label: `Semua (${todos.length})` },
                      { id: 'active', label: `Aktif (${activeTodos.length})` },
                      { id: 'done', label: `Selesai (${todos.length - activeTodos.length})` },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTodoFilter(f.id)}
                        className="px-2.5 py-1 rounded-lg text-xs border cursor-pointer"
                        style={{
                          backgroundColor: todoFilter === f.id ? 'var(--bg-card-elevated)' : 'var(--bg-inset)',
                          borderColor: todoFilter === f.id ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          color: todoFilter === f.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  {todos.some((t) => t.done) && (
                    <button
                      type="button"
                      onClick={clearDoneTodos}
                      className="text-xs cursor-pointer"
                      style={{ color: 'var(--accent-danger)' }}
                    >
                      Hapus yg Selesai
                    </button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto slim-scroll pr-1 flex flex-col gap-2 min-h-[200px]">
                  {filteredTodos.length === 0 ? (
                    <p className="text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                      Belum ada task di daftar ini.
                    </p>
                  ) : (
                    filteredTodos.map((todo) => (
                      <div
                        key={todo.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border"
                        style={{
                          backgroundColor: 'var(--bg-inset)',
                          borderColor: 'var(--border-subtle)',
                          opacity: todo.done ? 0.55 : 1,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => toggleTodo(todo.id)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span
                            className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: todo.done ? 'var(--accent-sawah)' : 'transparent',
                              borderColor: todo.done
                                ? 'var(--accent-sawah)'
                                : todo.priority === 'high'
                                  ? 'var(--accent-primary)'
                                  : 'var(--border-strong)',
                              color: '#04120c',
                            }}
                          >
                            {todo.done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </span>
                          <div className="min-w-0">
                            <p className={`text-xs font-medium truncate ${todo.done ? 'line-through' : ''}`}>
                              {todo.title}
                            </p>
                            <div className="flex items-center gap-2 text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                              {todo.priority === 'high' && (
                                <span style={{ color: 'var(--accent-primary)' }}>Prioritas Tinggi</span>
                              )}
                              {todo.dueDate && (
                                <><span className="font-mono-num">Target: {formatShortDate(todo.dueDate)}</span>{Number(todo.repeatDays) > 0 && <span> · ↻ {todo.repeatDays} hari</span>}</>
                              )}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTodo(todo.id)}
                          className="opacity-45 hover:opacity-100 p-1 cursor-pointer"
                          style={{ color: 'var(--accent-danger)' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* ---------- TAB 3: MEMO / CATATAN TEMPEL ---------- */}
            {activeTab === 'memo' && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1 min-h-0 overflow-y-auto slim-scroll">
                <form onSubmit={handleSaveMemo} className="md:col-span-5 bento-inset p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">
                      {editingMemoId ? 'Edit Memo' : 'Tulis Memo Baru'}
                    </span>
                    {editingMemoId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMemoId(null);
                          setMemoForm({ title: '', content: '', pinned: false });
                        }}
                        className="text-[11px] cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Batal Edit
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="Judul memo..."
                    value={memoForm.title}
                    onChange={(e) => setMemoForm((f) => ({ ...f, title: e.target.value }))}
                    className="bento-card px-3 py-2 text-xs outline-none"
                    required
                  />
                  <textarea
                    rows={5}
                    placeholder="Tulis catatan penting, nomor kontak, rencana harian..."
                    value={memoForm.content}
                    onChange={(e) => setMemoForm((f) => ({ ...f, content: e.target.value }))}
                    className="bento-card px-3 py-2 text-xs outline-none resize-none"
                    required
                  />
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={memoForm.pinned}
                      onChange={(e) => setMemoForm((f) => ({ ...f, pinned: e.target.checked }))}
                      className="accent-amber-500 w-4 h-4"
                    />
                    <span style={{ color: 'var(--text-secondary)' }}>Pin ke tampilan utama meja</span>
                  </label>
                  <button
                    type="submit"
                    className="py-2 rounded-lg text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
                  >
                    {editingMemoId ? 'Simpan Perubahan' : 'Simpan Memo'}
                  </button>
                </form>

                <div className="md:col-span-7 flex flex-col gap-2.5 max-h-[360px] overflow-y-auto slim-scroll pr-1">
                  {memos.length === 0 ? (
                    <p className="text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                      Belum ada memo tersimpan.
                    </p>
                  ) : (
                    memos.map((m) => (
                      <div
                        key={m.id}
                        className="p-3.5 rounded-xl border flex flex-col gap-1.5"
                        style={{
                          backgroundColor: m.pinned ? 'var(--glow-primary)' : 'var(--bg-inset)',
                          borderColor: m.pinned ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold flex items-center gap-1.5">
                            {m.pinned && <Pin className="w-3 h-3" style={{ color: 'var(--accent-primary)' }} />}
                            {m.title}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => togglePinMemo(m.id)}
                              className="p-1 rounded opacity-70 hover:opacity-100 cursor-pointer"
                              style={{ color: m.pinned ? 'var(--accent-primary)' : 'var(--text-muted)' }}
                              title={m.pinned ? 'Lepas pin' : 'Pin ke layar utama'}
                            >
                              <Pin className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditMemo(m)}
                              className="p-1 rounded opacity-70 hover:opacity-100 cursor-pointer"
                              style={{ color: 'var(--text-secondary)' }}
                              title="Edit memo"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMemo(m.id)}
                              className="p-1 rounded opacity-45 hover:opacity-100 cursor-pointer"
                              style={{ color: 'var(--accent-danger)' }}
                              title="Hapus memo"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="text-xs whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {m.content}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
});
