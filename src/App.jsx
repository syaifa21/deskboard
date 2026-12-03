import React, { useState, useEffect, useMemo } from 'react';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useWakeLock } from './hooks/useWakeLock';
import { useDualWeather } from './hooks/useDualWeather';
import {
  DEFAULT_SETTINGS,
  createInitialSawahData,
  createInitialFinanceData,
  createInitialGoalsData,
} from './data/defaultData';
import TopBar from './components/TopBar';
import ClockWeatherWidget from './components/ClockWeatherWidget';
import SawahWidget from './components/SawahWidget';
import FinanceWidget from './components/FinanceWidget';
import GoalsWidget from './components/GoalsWidget';
import StandbyOverlay from './components/StandbyOverlay';
import SettingsModal from './components/SettingsModal';

function checkIsNightHour(hour, startHour, endHour) {
  if (startHour === endHour) return false;
  if (startHour > endHour) {
    return hour >= startHour || hour < endHour;
  }
  return hour >= startHour && hour < endHour;
}

export default function App() {
  const [now, setNow] = useState(() => new Date());
  const [settings, setSettings] = useLocalStorage('deskboard_v1_settings', DEFAULT_SETTINGS);
  const [sawahData, setSawahData] = useLocalStorage('deskboard_v1_sawah', createInitialSawahData);
  const [transactions, setTransactions] = useLocalStorage('deskboard_v1_finance', createInitialFinanceData);
  const [goals, setGoals] = useLocalStorage('deskboard_v1_goals', createInitialGoalsData);

  const [standbyOpen, setStandbyOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);

  // Live 1-second clock tick
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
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
    return checkIsNightHour(now.getHours(), settings.nightStartHour ?? 21, settings.nightEndHour ?? 5);
  }, [settings.themeMode, settings.nightStartHour, settings.nightEndHour, now]);

  useEffect(() => {
    const theme = isNightTheme ? 'oled-night' : 'ambient';
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isNightTheme ? '#000000' : '#090c11');
    }
  }, [isNightTheme]);

  // Screen Wake Lock API & Open-Meteo Dual Weather
  const wakeLock = useWakeLock(settings.wakeLockPreferred);
  const weather = useDualWeather();

  const updateSettings = (patch) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleExportBackup = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      sawahData,
      transactions,
      goals,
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
  };

  const handleResetDemo = () => {
    setSettings(DEFAULT_SETTINGS);
    setSawahData(createInitialSawahData());
    setTransactions(createInitialFinanceData());
    setGoals(createInitialGoalsData());
  };

  return (
    <div
      className="min-h-screen lg:h-screen w-full flex flex-col p-3 sm:p-4 lg:p-5 lg:overflow-hidden transition-[filter] duration-500"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        filter: isNightTheme ? `brightness(${settings.nightDimLevel ?? 88}%)` : 'brightness(100%)',
      }}
    >
      <TopBar
        settings={settings}
        onUpdateSettings={updateSettings}
        isNightTheme={isNightTheme}
        wakeLock={wakeLock}
        onOpenSettings={() => setSettingsOpen(true)}
        installPromptEvent={installPromptEvent}
        onInstallPwa={handleInstallPwa}
      />

      {/* Landscape 16:10 / 16:9 Bento Grid (Fits 1 Screen on Landscape Tablets >= 1024px) */}
      <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4">
        {/* Left Column: Hero Clock + Dual Weather (top) & Compact Finance (bottom) */}
        <div className="lg:col-span-5 grid grid-rows-1 lg:grid-rows-[minmax(0,1.2fr)_minmax(0,0.8fr)] gap-3.5 sm:gap-4 min-h-0">
          <ClockWeatherWidget
            now={now}
            settings={settings}
            weather={weather}
            isNightTheme={isNightTheme}
            onOpenStandby={() => setStandbyOpen(true)}
          />
          <FinanceWidget
            transactions={transactions}
            setTransactions={setTransactions}
            isNightTheme={isNightTheme}
          />
        </div>

        {/* Right Column: Glance Sawah Monitor (top) & Clean Target Progress (bottom) */}
        <div className="lg:col-span-7 grid grid-rows-1 lg:grid-rows-[minmax(0,1.24fr)_minmax(0,0.76fr)] gap-3.5 sm:gap-4 min-h-0">
          <SawahWidget
            sawahData={sawahData}
            setSawahData={setSawahData}
            settings={settings}
            isNightTheme={isNightTheme}
          />
          <GoalsWidget
            goals={goals}
            setGoals={setGoals}
            isNightTheme={isNightTheme}
          />
        </div>
      </main>

      {standbyOpen && (
        <StandbyOverlay
          now={now}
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
