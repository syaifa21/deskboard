import React, { useState, useEffect, useMemo } from 'react';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useWakeLock } from './hooks/useWakeLock';
import { useDualWeather } from './hooks/useDualWeather';
import { useCloudSync } from './hooks/useCloudSync';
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
import StandbyOverlay from './components/StandbyOverlay';
import SettingsModal from './components/SettingsModal';

function checkIsNightHour(hour, startHour, endHour) {
  if (startHour === endHour) return false;
  if (startHour > endHour) {
    return hour >= startHour || hour < endHour;
  }
  return hour >= startHour && hour < endHour;
}

function hexToRgb(hex) {
  const clean = String(hex || '#f59e0b').replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 245, g: 158, b: 11 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

const OLED_VAR_KEYS = [
  '--bg-card',
  '--bg-card-elevated',
  '--border-subtle',
  '--border-strong',
  '--text-primary',
  '--text-secondary',
  '--text-muted',
  '--accent-clock',
  '--accent-primary',
  '--accent-sawah',
  '--accent-weather',
  '--accent-danger',
  '--accent-rent',
  '--glow-primary',
  '--slider-track',
  '--slider-thumb',
];

export default function App() {
  const [currentHour, setCurrentHour] = useState(() => new Date().getHours());
  const [settings, setSettings] = useLocalStorage('deskboard_v1_settings', DEFAULT_SETTINGS);
  const [sawahData, setSawahData] = useLocalStorage('deskboard_v1_sawah', createInitialSawahData);
  const [transactions, setTransactions] = useLocalStorage('deskboard_v1_finance', createInitialFinanceData);
  const [goals, setGoals] = useLocalStorage('deskboard_v1_goals', createInitialGoalsData);
  const [plannerData, setPlannerData] = useLocalStorage('deskboard_v1_planner', createInitialPlannerData);

  const [standbyOpen, setStandbyOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);

  // Check hour once per minute for Auto-Dim (zero per-second full-app rerenders!)
  useEffect(() => {
    const timer = setInterval(() => {
      const h = new Date().getHours();
      setCurrentHour((prev) => (prev === h ? prev : h));
    }, 60_000);
    return () => clearInterval(timer);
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

  // Resolve Auto-Dim / OLED Night Mode
  const isNightTheme = useMemo(() => {
    if (settings.themeMode === 'oled-night') return true;
    if (settings.themeMode === 'ambient') return false;
    return checkIsNightHour(currentHour, settings.nightStartHour ?? 21, settings.nightEndHour ?? 5);
  }, [settings.themeMode, settings.nightStartHour, settings.nightEndHour, currentHour]);

  useEffect(() => {
    const root = document.documentElement;
    const theme = isNightTheme ? 'oled-night' : 'ambient';
    root.setAttribute('data-theme', theme);

    if (isNightTheme) {
      const hex = settings.oledColor || '#f59e0b';
      const { r, g, b } = hexToRgb(hex);
      root.style.setProperty('--bg-card', `rgba(${r}, ${g}, ${b}, 0.035)`);
      root.style.setProperty('--bg-card-elevated', `rgba(${r}, ${g}, ${b}, 0.09)`);
      root.style.setProperty('--border-subtle', `rgba(${r}, ${g}, ${b}, 0.2)`);
      root.style.setProperty('--border-strong', `rgba(${r}, ${g}, ${b}, 0.42)`);
      root.style.setProperty('--text-primary', hex);
      root.style.setProperty('--text-secondary', `rgba(${r}, ${g}, ${b}, 0.78)`);
      root.style.setProperty('--text-muted', `rgba(${r}, ${g}, ${b}, 0.5)`);
      root.style.setProperty('--accent-clock', hex);
      root.style.setProperty('--accent-primary', hex);
      root.style.setProperty('--accent-sawah', hex);
      root.style.setProperty('--accent-weather', hex);
      root.style.setProperty('--accent-danger', `rgba(${r}, ${g}, ${b}, 0.92)`);
      root.style.setProperty('--accent-rent', `rgba(${r}, ${g}, ${b}, 0.8)`);
      root.style.setProperty('--glow-primary', `rgba(${r}, ${g}, ${b}, 0.14)`);
      root.style.setProperty('--slider-track', `rgba(${r}, ${g}, ${b}, 0.18)`);
      root.style.setProperty('--slider-thumb', hex);
    } else {
      OLED_VAR_KEYS.forEach((k) => root.style.removeProperty(k));
    }

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isNightTheme ? '#000000' : '#090c11');
    }
  }, [isNightTheme, settings.oledColor]);

  // Screen Wake Lock API, Open-Meteo Dual Weather & MySQL Auto-Sync
  const wakeLock = useWakeLock(settings.wakeLockPreferred);
  const weather = useDualWeather();
  const cloudSync = useCloudSync({
    settings,
    sawahData,
    transactions,
    goals,
    plannerData,
    setSettings,
    setSawahData,
    setTransactions,
    setGoals,
    setPlannerData,
  });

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

  const dimOpacity = isNightTheme
    ? Math.max(0, Math.min(0.6, (100 - (settings.nightDimLevel ?? 88)) / 100))
    : 0;

  return (
    <div
      className="min-h-screen lg:h-screen w-full flex flex-col p-3 sm:p-4 lg:p-5 lg:overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-canvas)',
      }}
    >
      {/* Zero-GPU-filter software dim overlay for OLED Night Mode */}
      {dimOpacity > 0 && (
        <div
          className="pointer-events-none fixed inset-0 z-30 bg-black"
          style={{ opacity: dimOpacity }}
        />
      )}

      <TopBar
        settings={settings}
        onUpdateSettings={updateSettings}
        isNightTheme={isNightTheme}
        wakeLock={wakeLock}
        cloudSync={cloudSync}
        onOpenSettings={() => setSettingsOpen(true)}
        installPromptEvent={installPromptEvent}
        onInstallPwa={handleInstallPwa}
      />

      {/* Landscape 16:10 / 16:9 Bento Grid — Asymmetric 5+7 Top / 4+4+4 Bottom */}
      <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,0.92fr)_minmax(0,1.08fr)] gap-3 sm:gap-3.5">
        {/* Top-Left (5 col): Compact Proportional Clock + Dual Weather */}
        <div className="lg:col-span-5 min-h-0">
          <ClockWeatherWidget
            settings={settings}
            weather={weather}
            isNightTheme={isNightTheme}
            onOpenStandby={() => setStandbyOpen(true)}
          />
        </div>

        {/* Top-Right (7 col): Sawah Monitor & BEP */}
        <div className="lg:col-span-7 min-h-0">
          <SawahWidget
            sawahData={sawahData}
            setSawahData={setSawahData}
            settings={settings}
            isNightTheme={isNightTheme}
          />
        </div>

        {/* Bottom-Left (4 col): Finance Summary */}
        <div className="lg:col-span-4 min-h-0">
          <FinanceWidget
            transactions={transactions}
            setTransactions={setTransactions}
            isNightTheme={isNightTheme}
          />
        </div>

        {/* Bottom-Center (4 col): Target & Progress */}
        <div className="lg:col-span-4 min-h-0">
          <GoalsWidget
            goals={goals}
            setGoals={setGoals}
            isNightTheme={isNightTheme}
          />
        </div>

        {/* Bottom-Right (4 col): Agenda, To-Do & Memo */}
        <div className="lg:col-span-4 min-h-0">
          <AgendaMemoWidget
            plannerData={plannerData}
            setPlannerData={setPlannerData}
            plots={sawahData.plots}
            isNightTheme={isNightTheme}
          />
        </div>
      </main>

      <MusicPlayer />

      {standbyOpen && (
        <StandbyOverlay
          settings={settings}
          weather={weather}
          plots={sawahData.plots}
          onClose={() => setStandbyOpen(false)}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={updateSettings}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onResetDemo={handleResetDemo}
      />
    </div>
  );
}
