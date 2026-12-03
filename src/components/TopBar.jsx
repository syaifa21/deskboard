import React, { useState, useEffect } from 'react';
import {
  Sun,
  Moon,
  Sparkles,
  Lock,
  Unlock,
  Maximize2,
  Minimize2,
  Settings,
  Download,
} from 'lucide-react';

export default function TopBar({
  settings,
  onUpdateSettings,
  isNightTheme,
  wakeLock,
  onOpenSettings,
  installPromptEvent,
  onInstallPwa,
}) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore fullscreen errors
    }
  };

  const toggleWakeLock = () => {
    const next = !settings.wakeLockPreferred;
    onUpdateSettings({ wakeLockPreferred: next });
    if (next) {
      wakeLock.requestWakeLock();
    } else {
      wakeLock.releaseWakeLock();
    }
  };

  const themeOptions = [
    { id: 'auto', label: 'Auto', icon: Sparkles },
    { id: 'ambient', label: 'Siang', icon: Sun },
    { id: 'oled-night', label: 'OLED', icon: Moon },
  ];

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2.5 shrink-0">
      <div className="flex items-center gap-2.5">
        <div
          className="w-2.5 h-2.5 rounded-full"
          style={{
            backgroundColor: isNightTheme ? '#f59e0b' : '#10b981',
            boxShadow: isNightTheme ? '0 0 10px rgba(245,158,11,0.5)' : '0 0 10px rgba(16,185,129,0.5)',
          }}
        />
        <span className="font-display text-xs sm:text-sm font-semibold tracking-[0.14em] uppercase">
          Deskboard
        </span>
        <span
          className="hidden md:inline-block text-[10px] font-mono-num px-2 py-0.5 rounded-full border"
          style={{
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          {isNightTheme ? 'OLED NIGHT · AMBER' : 'AMBIENT BENTO · v1'}
        </span>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
        {/* Wake Lock Pill */}
        <button
          type="button"
          onClick={toggleWakeLock}
          title={
            !wakeLock.isSupported
              ? 'Browser tidak mendukung Screen Wake Lock API'
              : wakeLock.active
                ? 'Screen Wake Lock AKTIF (layar tetap menyala)'
                : 'Klik untuk mengaktifkan Screen Wake Lock'
          }
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer"
          style={{
            borderColor: wakeLock.active ? 'var(--accent-primary)' : 'var(--border-subtle)',
            backgroundColor: wakeLock.active ? 'var(--glow-primary)' : 'var(--bg-card)',
            color: wakeLock.active ? 'var(--accent-primary)' : 'var(--text-secondary)',
          }}
        >
          {wakeLock.active ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
          <span className="hidden sm:inline">
            {!wakeLock.isSupported
              ? 'Wake Lock N/A'
              : wakeLock.active
                ? 'Layar Aktif'
                : 'Wake Lock Off'}
          </span>
        </button>

        {/* Auto-Dim / Night Mode Segmented Switch */}
        <div
          className="inline-flex items-center p-0.5 rounded-full border"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-card)',
          }}
        >
          {themeOptions.map((opt) => {
            const Icon = opt.icon;
            const selected = settings.themeMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ themeMode: opt.id })}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium transition cursor-pointer"
                style={{
                  backgroundColor: selected ? 'var(--bg-card-elevated)' : 'transparent',
                  color: selected ? 'var(--accent-primary)' : 'var(--text-muted)',
                  border: selected ? '1px solid var(--border-strong)' : '1px solid transparent',
                }}
              >
                <Icon className="w-3 h-3" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Install PWA prompt if available */}
        {installPromptEvent && (
          <button
            type="button"
            onClick={onInstallPwa}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer"
            style={{
              borderColor: 'var(--accent-sawah)',
              color: 'var(--accent-sawah)',
              backgroundColor: 'var(--bg-card)',
            }}
          >
            <Download className="w-3 h-3" />
            <span className="hidden sm:inline">Install PWA</span>
          </button>
        )}

        {/* Fullscreen toggle */}
        <button
          type="button"
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Keluar Fullscreen' : 'Fullscreen (Mode Tablet / Monitor Meja)'}
          className="p-1.5 rounded-full border transition hover:opacity-100 opacity-80 cursor-pointer"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-card)',
            color: 'var(--text-secondary)',
          }}
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>

        {/* Settings */}
        <button
          type="button"
          onClick={onOpenSettings}
          title="Pengaturan Auto-Dim, Satuan Sawah & Backup"
          className="p-1.5 rounded-full border transition hover:opacity-100 opacity-80 cursor-pointer"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-card)',
            color: 'var(--text-secondary)',
          }}
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
}
