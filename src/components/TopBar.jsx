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
  Database,
  CloudOff,
  Loader2,
  AlertCircle,
  Palette,
} from 'lucide-react';
import { OLED_COLOR_PRESETS } from '../data/defaultData';

export default function TopBar({
  settings,
  onUpdateSettings,
  isNightTheme,
  wakeLock,
  cloudSync,
  onOpenSettings,
  installPromptEvent,
  onInstallPwa,
}) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const currentOledColor = settings.oledColor || '#f59e0b';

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
            backgroundColor: isNightTheme ? currentOledColor : '#10b981',
            boxShadow: isNightTheme ? `0 0 10px ${currentOledColor}88` : '0 0 10px rgba(16,185,129,0.5)',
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
          {isNightTheme ? `OLED NIGHT · ${currentOledColor.toUpperCase()}` : 'AMBIENT BENTO · v2'}
        </span>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
        {/* MySQL Cloud Sync Status Pill */}
        {cloudSync && (
          <button
            type="button"
            onClick={() => {
              if (cloudSync.status === 'error' && cloudSync.errorMessage) {
                window.alert(`Detail Error MySQL:\n${cloudSync.errorMessage}`);
              }
              cloudSync.syncNow();
            }}
            title={
              cloudSync.status === 'synced'
                ? `Tersinkron ke MySQL (${cloudSync.lastSyncedAt ? cloudSync.lastSyncedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'aktif'}) — klik untuk sync manual`
                : cloudSync.status === 'saving'
                  ? 'Menyimpan perubahan ke MySQL...'
                  : cloudSync.status === 'error'
                    ? `Gagal sync MySQL: ${cloudSync.errorMessage || 'cek koneksi DB'}`
                    : 'Mode lokal (API PHP tidak terdeteksi di dev server)'
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer"
            style={{
              borderColor:
                cloudSync.status === 'synced'
                  ? 'var(--accent-sawah)'
                  : cloudSync.status === 'error'
                    ? 'var(--accent-danger)'
                    : 'var(--border-subtle)',
              backgroundColor: 'var(--bg-card)',
              color:
                cloudSync.status === 'synced'
                  ? 'var(--accent-sawah)'
                  : cloudSync.status === 'saving'
                    ? 'var(--accent-primary)'
                    : cloudSync.status === 'error'
                      ? 'var(--accent-danger)'
                      : 'var(--text-muted)',
            }}
          >
            {cloudSync.status === 'saving' || cloudSync.status === 'connecting' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : cloudSync.status === 'synced' ? (
              <Database className="w-3 h-3" />
            ) : cloudSync.status === 'error' ? (
              <AlertCircle className="w-3 h-3" />
            ) : (
              <CloudOff className="w-3 h-3" />
            )}
            <span className="hidden sm:inline">
              {cloudSync.status === 'synced'
                ? 'MySQL Sync'
                : cloudSync.status === 'saving'
                  ? 'Menyimpan...'
                  : cloudSync.status === 'connecting'
                    ? 'Menghubungkan...'
                    : cloudSync.status === 'error'
                      ? 'DB Error'
                      : 'Lokal'}
            </span>
          </button>
        )}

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

        {/* Quick OLED Color Picker Button */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setColorPickerOpen((v) => !v)}
            title="Custom Warna OLED"
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer"
            style={{
              borderColor: colorPickerOpen ? currentOledColor : 'var(--border-subtle)',
              backgroundColor: 'var(--bg-card)',
              color: 'var(--text-secondary)',
            }}
          >
            <span
              className="w-3 h-3 rounded-full border border-white/25"
              style={{ backgroundColor: currentOledColor }}
            />
            <Palette className="w-3 h-3 opacity-80" />
          </button>

          {colorPickerOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setColorPickerOpen(false)}
              />
              <div
                className="bento-card absolute right-0 top-9 z-50 w-56 p-3 flex flex-col gap-2.5 shadow-2xl"
                style={{ backgroundColor: '#090b10', borderColor: 'var(--border-strong)' }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold">Warna Aksen OLED</span>
                  <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    {currentOledColor.toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-6 gap-1.5">
                  {OLED_COLOR_PRESETS.map((preset) => {
                    const selected = currentOledColor.toLowerCase() === preset.hex.toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onUpdateSettings({ oledColor: preset.hex, themeMode: isNightTheme ? settings.themeMode : 'oled-night' });
                        }}
                        title={preset.name}
                        className="w-7 h-7 rounded-full border-2 transition hover:scale-110 cursor-pointer"
                        style={{
                          backgroundColor: preset.hex,
                          borderColor: selected ? '#ffffff' : 'rgba(255,255,255,0.18)',
                        }}
                      />
                    );
                  })}
                </div>

                <label className="flex items-center justify-between gap-2 pt-2 border-t text-[11px] cursor-pointer" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Pilih Warna Bebas</span>
                  <input
                    type="color"
                    value={currentOledColor}
                    onChange={(e) => {
                      onUpdateSettings({ oledColor: e.target.value, themeMode: isNightTheme ? settings.themeMode : 'oled-night' });
                    }}
                    className="w-8 h-6 rounded border-0 bg-transparent cursor-pointer"
                  />
                </label>
              </div>
            </>
          )}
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
