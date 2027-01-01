import React, { useEffect, useRef, useState } from 'react';
import { Timer, Play, Pause, RotateCcw, ChevronDown } from 'lucide-react';

const MODES = [
  { id: 'focus25', label: 'Fokus 25', minutes: 25, next: 'break5' },
  { id: 'break5', label: 'Istirahat 5', minutes: 5, next: 'focus25' },
  { id: 'focus50', label: 'Fokus 50', minutes: 50, next: 'break10' },
  { id: 'break10', label: 'Istirahat 10', minutes: 10, next: 'focus50' },
];

function fmt(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export default function PomodoroTimer() {
  const [expanded, setExpanded] = useState(false);
  const [modeId, setModeId] = useState('focus25');
  const [running, setRunning] = useState(false);
  const [remaining, setRemaining] = useState(MODES[0].minutes * 60000);
  const [finished, setFinished] = useState(false);
  const endAtRef = useRef(0);
  const ctxRef = useRef(null);

  const mode = MODES.find((m) => m.id === modeId) || MODES[0];

  const beep = () => {
    try {
      const ctx = ctxRef.current;
      if (ctx) {
        [0, 0.25, 0.5].forEach((delay) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = 880;
          gain.gain.value = 0.15;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + delay);
          osc.stop(ctx.currentTime + delay + 0.18);
        });
      }
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    } catch {
      // abaikan
    }
  };

  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => {
      const left = endAtRef.current - Date.now();
      if (left <= 0) {
        clearInterval(timer);
        setRunning(false);
        setRemaining(0);
        setFinished(true);
        beep();
      } else {
        setRemaining(left);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [running]);

  const selectMode = (id) => {
    const m = MODES.find((x) => x.id === id);
    setModeId(id);
    setRunning(false);
    setFinished(false);
    setRemaining(m.minutes * 60000);
  };

  const start = () => {
    if (!ctxRef.current) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) ctxRef.current = new Ctx();
    }
    if (ctxRef.current?.state === 'suspended') ctxRef.current.resume();
    const base = finished || remaining <= 0 ? mode.minutes * 60000 : remaining;
    endAtRef.current = Date.now() + base;
    setRemaining(base);
    setFinished(false);
    setRunning(true);
  };

  const pause = () => {
    setRemaining(Math.max(0, endAtRef.current - Date.now()));
    setRunning(false);
  };

  const reset = () => selectMode(modeId);

  const showTime = running || remaining < mode.minutes * 60000 || finished;

  return (
    <div className="flex flex-col items-end gap-2">
      {expanded && (
        <div className="bento-card w-64 p-3 flex flex-col gap-2.5" style={{ backgroundColor: 'var(--bg-card-elevated)' }}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold inline-flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
              Pomodoro
            </span>
            <button type="button" onClick={() => setExpanded(false)} className="p-1 opacity-70 hover:opacity-100 cursor-pointer">
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => selectMode(m.id)}
                className="px-2 py-1 rounded-lg text-[11px] border cursor-pointer"
                style={{
                  borderColor: m.id === modeId ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: m.id === modeId ? 'var(--bg-card-elevated)' : 'var(--bg-inset)',
                  color: m.id === modeId ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="text-center font-mono-num font-bold text-4xl py-1" style={{ color: 'var(--accent-clock)' }}>
            {fmt(remaining)}
          </div>
          {finished && (
            <button
              type="button"
              onClick={() => selectMode(mode.next)}
              className="text-[11px] text-center cursor-pointer"
              style={{ color: 'var(--accent-primary)' }}
            >
              Selesai! Lanjut ke {MODES.find((m) => m.id === mode.next)?.label} →
            </button>
          )}

          <div className="flex items-center justify-center gap-2">
            {running ? (
              <button
                type="button"
                onClick={pause}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
              >
                <Pause className="w-3.5 h-3.5" /> Jeda
              </button>
            ) : (
              <button
                type="button"
                onClick={start}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
              >
                <Play className="w-3.5 h-3.5" /> Mulai
              </button>
            )}
            <button
              type="button"
              onClick={reset}
              className="p-2 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
              title="Reset"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {!expanded && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-card-elevated)',
            borderColor: finished ? 'var(--accent-primary)' : 'var(--border-strong)',
            color: finished ? 'var(--accent-primary)' : 'var(--text-secondary)',
          }}
          title="Pomodoro / timer fokus"
        >
          <Timer className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
          <span className="text-[11px] font-mono-num">{showTime ? fmt(remaining) : 'Timer'}</span>
        </button>
      )}
    </div>
  );
}
