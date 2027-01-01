import React, { useState, useEffect, Suspense, lazy } from 'react';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useWakeLock } from './hooks/useWakeLock';
import { useDualWeather } from './hooks/useDualWeather';
import { useCloudSync } from './hooks/useCloudSync';
import { useViewportProfile } from './hooks/useViewportProfile';
import { usePrayerTimes } from './hooks/usePrayerTimes';
import {
  DEFAULT_SETTINGS,
  createInitialSawahData,
  createInitialFinanceData,
  createInitialGoalsData,
  createInitialPlannerData,
} from './data/defaultData';
import TopBar from './components/TopBar';
import ClockWeatherWidget from './components/ClockWeatherWidget';
import SawahWidget from './components/SawahWidget';
import FinanceWidget from './components/FinanceWidget';
import GoalsWidget from './components/GoalsWidget';
import AgendaMemoWidget from './components/AgendaMemoWidget';
import MusicPlayer from './components/MusicPlayer';
import PomodoroTimer from './components/PomodoroTimer';
import PinModal from './components/PinModal';
import AiAdvisorStrip from './components/AiAdvisorStrip';
import MobileQuickBar from './components/MobileQuickBar';
const StandbyOverlay = lazy(() => import('./components/StandbyOverlay'));
const SettingsModal = lazy(() => import('./components/SettingsModal'));
const GlobalSearchModal = lazy(() => import('./components/GlobalSearchModal'));

export default function App() {
  const [settings, setSettings] = useLocalStorage('deskboard_v1_settings', DEFAULT_SETTINGS);
  const [sawahData, setSawahData] = useLocalStorage('deskboard_v1_sawah', createInitialSawahData);
  const [transactions, setTransactions] = useLocalStorage('deskboard_v1_finance', createInitialFinanceData);
  const [debts, setDebts] = useLocalStorage('deskboard_v1_debts', []);
  const [goals, setGoals] = useLocalStorage('deskboard_v1_goals', createInitialGoalsData);
  const [plannerData, setPlannerData] = useLocalStorage('deskboard_v1_planner', createInitialPlannerData);

  const [standbyOpen, setStandbyOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [undoToast, setUndoToast] = useState(null);
  const undoTimerRef = React.useRef(null);

  const triggerUndo = React.useCallback((label, onUndo) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoToast({ label, onUndo });
    undoTimerRef.current = setTimeout(() => {
      setUndoToast(null);
      undoTimerRef.current = null;
    }, 5500);
  }, []);
  const [privacyMode, setPrivacyMode] = useState(() => {
    try {
      const saved = window.localStorage.getItem('deskboard_v1_privacy_mode');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const togglePrivacyMode = () => {
    setPrivacyMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('deskboard_v1_privacy_mode', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };
  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [prayerToast, setPrayerToast] = useState(null);

  // Global keyboard shortcut Ctrl+K / Cmd+K for Quick Search
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // PWA install prompt listener
  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPromptEvent) return;
    installPromptEvent.prompt();
    try {
      await installPromptEvent.userChoice;
    } finally {
      setInstallPromptEvent(null);
    }
  };

  // Resolve 4 style themes: dark | light | outdoor | earthy
  const activeTheme = ['dark', 'light', 'outdoor', 'earthy'].includes(settings.themeMode)
    ? settings.themeMode
    : 'dark';
  const isNightTheme = false;

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', activeTheme);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      const metaColors = {
        dark: '#0b0f14',
        light: '#eef1f6',
        outdoor: '#f1f5f9',
        earthy: '#f7f6f2',
      };
      metaTheme.setAttribute('content', metaColors[activeTheme] || '#0b0f14');
    }
  }, [activeTheme]);

  // Screen Wake Lock API, Open-Meteo Dual Weather, Viewport Detector & MySQL Auto-Sync
  const viewport = useViewportProfile();
  const wakeLock = useWakeLock(settings.wakeLockPreferred);
  const weather = useDualWeather(settings.weatherLocations);
  const prayerInfo = usePrayerTimes(settings.weatherLocations?.[0]);

  // Soft chime + toast notification when a prayer time arrives (if enabled)
  useEffect(() => {
    if (!settings.prayerChimeEnabled || !prayerInfo.schedule?.length) return undefined;
    const playSoftChime = () => {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        [528, 660].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.35);
          gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + i * 0.35 + 0.06);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.35 + 0.7);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + i * 0.35);
          osc.stop(ctx.currentTime + i * 0.35 + 0.75);
        });
      } catch {
        // ignore audio policy errors
      }
    };

    const check = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const match = prayerInfo.schedule.find((s) => s.time === hhmm);
      if (!match) return;
      const key = `${now.toISOString().slice(0, 10)}_${match.key}`;
      try {
        if (window.sessionStorage.getItem('deskboard_chime_last') === key) return;
        window.sessionStorage.setItem('deskboard_chime_last', key);
      } catch {
        // ignore
      }
      playSoftChime();
      setPrayerToast(`Waktunya Sholat ${match.label} · ${match.time}`);
      setTimeout(() => setPrayerToast(null), 12_000);
    };

    const timer = setInterval(check, 20_000);
    return () => clearInterval(timer);
  }, [settings.prayerChimeEnabled, prayerInfo.schedule]);
  const cloudSync = useCloudSync({
    state: { settings, sawahData, transactions, debts, goals, plannerData },
    setters: {
      settings: setSettings,
      sawahData: setSawahData,
      transactions: setTransactions,
      debts: setDebts,
      goals: setGoals,
      plannerData: setPlannerData,
    },
  });

  // Auto StandBy: masuk layar jam penuh bila tidak disentuh N menit
  useEffect(() => {
    const minutes = Number(settings.idleStandbyMinutes ?? 3);
    if (!minutes || standbyOpen) return undefined;
    let timer;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setStandbyOpen(true), minutes * 60_000);
    };
    const events = ['pointerdown', 'keydown', 'touchstart', 'wheel'];
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [settings.idleStandbyMinutes, standbyOpen]);

  const updateSettings = (patch) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleExportBackup = () => {
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      settings,
      sawahData,
      transactions,
      debts,
      goals,
      plannerData,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `deskboard-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (data) => {
    if (data.settings) setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
    if (data.sawahData?.plots && data.sawahData?.expenses) setSawahData(data.sawahData);
    if (Array.isArray(data.transactions)) setTransactions(data.transactions);
    if (Array.isArray(data.debts)) setDebts(data.debts);
    if (Array.isArray(data.goals)) setGoals(data.goals);
    if (data.plannerData) {
      setPlannerData({
        events: data.plannerData.events || [],
        todos: data.plannerData.todos || [],
        memos: data.plannerData.memos || [],
      });
    }
  };

  const handleResetDemo = () => {
    setSettings(DEFAULT_SETTINGS);
    setSawahData(createInitialSawahData());
    setTransactions(createInitialFinanceData());
    setGoals(createInitialGoalsData());
    setPlannerData(createInitialPlannerData());
  };

  const isWideBento = viewport.mode === 'desktop-fit' || viewport.mode === 'compact-landscape';
  const isTabletPortrait = viewport.mode === 'tablet-portrait';

  return (
    <div
      data-density={viewport.compact ? 'compact' : 'normal'}
      data-privacy={privacyMode ? 'true' : 'false'}
      className="w-full min-h-[100dvh] flex flex-col overflow-y-auto p-2 sm:p-2.5 lg:p-3 pb-20"
      style={{
        backgroundColor: 'var(--bg-canvas)',
      }}
    >
      <TopBar
        settings={settings}
        onUpdateSettings={updateSettings}
        activeTheme={activeTheme}
        privacyMode={privacyMode}
        onTogglePrivacy={togglePrivacyMode}
        onOpenSearch={() => setSearchOpen(true)}
        wakeLock={wakeLock}
        cloudSync={cloudSync}
        onOpenSettings={() => setSettingsOpen(true)}
        installPromptEvent={installPromptEvent}
        onInstallPwa={handleInstallPwa}
      />

      <AiAdvisorStrip
        weather={weather}
        sawahData={sawahData}
        transactions={transactions}
        debts={debts}
        goals={goals}
        plannerData={plannerData}
        settings={settings}
        isNightTheme={isNightTheme}
      />

      {/* Compact 3-Row Bento Grid:
          Row 1: Cuaca & Jam + Agenda/To-Do/Memo
          Row 2: Full-width Monitor Sawah
          Row 3: Keuangan + Target & Progress */}
      <main
        className={`grid gap-2 auto-rows-min ${
          isWideBento
            ? 'grid-cols-12'
            : isTabletPortrait
              ? 'grid-cols-2'
              : 'grid-cols-1'
        }`}
      >
        {/* Row 1 Left: Clock + Dual Weather */}
        <div className={isWideBento ? 'col-span-5' : 'col-span-1'}>
          <ClockWeatherWidget
            settings={settings}
            weather={weather}
            isNightTheme={isNightTheme}
            compact={viewport.compact}
            onOpenStandby={() => setStandbyOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </div>

        {/* Row 1 Right: Agenda, To-Do & Memo */}
        <div className={isWideBento ? 'col-span-7' : 'col-span-1'}>
          <AgendaMemoWidget
            plannerData={plannerData}
            setPlannerData={setPlannerData}
            plots={sawahData.plots}
            isNightTheme={isNightTheme}
            compact={viewport.compact}
          />
        </div>

        {/* Row 2 Full Width: Monitor Sawah */}
        <div
          className={
            isWideBento ? 'col-span-12' : isTabletPortrait ? 'col-span-2' : 'col-span-1'
          }
        >
          <SawahWidget
            sawahData={sawahData}
            setSawahData={setSawahData}
            settings={settings}
            onUpdateSettings={updateSettings}
            onNotifyUndo={triggerUndo}
            transactions={transactions}
            onAddRealExpense={(tx) => setTransactions((prev) => [tx, ...prev])}
            onRemoveRealExpense={(txId) => setTransactions((prev) => prev.filter((t) => t.id !== txId))}
            financePots={settings.financePots}
            isNightTheme={isNightTheme}
            compact={viewport.compact}
          />
        </div>

        {/* Row 3 Left: Keuangan */}
        <div className={isWideBento ? 'col-span-7' : 'col-span-1'}>
          <FinanceWidget
            transactions={transactions}
            setTransactions={setTransactions}
            debts={debts}
            setDebts={setDebts}
            sawahPlots={sawahData.plots || []}
            financePots={settings.financePots}
            onChangeFinancePots={(financePots) => updateSettings({ financePots })}
            recurringBills={settings.recurringBills}
            onChangeRecurringBills={(recurringBills) => updateSettings({ recurringBills })}
            monthlyBudgetLimit={settings.monthlyBudgetLimit || 0}
            onChangeMonthlyBudgetLimit={(monthlyBudgetLimit) => updateSettings({ monthlyBudgetLimit })}
            onNotifyUndo={triggerUndo}
            isNightTheme={isNightTheme}
            compact={viewport.compact}
          />
        </div>

        {/* Row 3 Right: Target & Progress */}
        <div className={isWideBento ? 'col-span-5' : 'col-span-1'}>
          <GoalsWidget
            goals={goals}
            setGoals={setGoals}
            transactions={transactions}
            financePots={settings.financePots}
            isNightTheme={isNightTheme}
            compact={viewport.compact}
          />
        </div>
      </main>

      <div className="fixed bottom-3 right-3 z-40 flex items-end gap-2">
        <PomodoroTimer />
        <MusicPlayer
          presets={settings.musicPresets || []}
          onChangePresets={(musicPresets) => updateSettings({ musicPresets })}
        />
      </div>

      {undoToast && (
        <div
          className="fixed bottom-3 left-3 z-[85] px-3.5 py-2 rounded-xl border shadow-2xl flex items-center gap-3 text-xs"
          style={{
            backgroundColor: 'var(--bg-card-elevated)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <span>{undoToast.label}</span>
          <button
            type="button"
            onClick={() => {
              if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
              undoToast.onUndo?.();
              setUndoToast(null);
            }}
            className="px-2.5 py-1 rounded-lg font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
          >
            Urungkan
          </button>
        </div>
      )}

      {prayerToast && (
        <div
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[80] px-4 py-2 rounded-full border text-xs font-semibold shadow-2xl"
          style={{
            backgroundColor: 'var(--bg-card-elevated)',
            borderColor: 'var(--accent-primary)',
            color: 'var(--accent-primary)',
          }}
        >
          🕌 {prayerToast}
        </div>
      )}

      <MobileQuickBar />

      <PinModal open={cloudSync.pinOpen} onSubmit={cloudSync.submitPin} onClose={cloudSync.closePin} />

      <Suspense fallback={null}>
        {standbyOpen && (
          <StandbyOverlay
            settings={settings}
            weather={weather}
            plots={sawahData.plots}
            onClose={() => setStandbyOpen(false)}
          />
        )}

        {searchOpen && (
          <GlobalSearchModal
            open={searchOpen}
            onClose={() => setSearchOpen(false)}
            sawahData={sawahData}
            transactions={transactions}
            debts={debts}
            goals={goals}
            plannerData={plannerData}
            settings={settings}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            settings={settings}
            onUpdateSettings={updateSettings}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onResetDemo={handleResetDemo}
          />
        )}
      </Suspense>
    </div>
  );
}
