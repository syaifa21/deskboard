import React, { useState, useEffect } from 'react';
import {
  Sun,
  Moon,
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
  Eye,
  EyeOff,
  Search,
  RefreshCw,
  SunMedium,
  Sprout,
} from 'lucide-react';

export default function TopBar({
  settings,
  onUpdateSettings,
  activeTheme = 'dark',
  privacyMode = false,
  onTogglePrivacy,
  onOpenSearch,
  wakeLock,
  cloudSync,
  onOpenSettings,
  installPromptEvent,
  onInstallPwa,
}) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const handleHardRefresh = async () => {
    setRefreshing(true);
    try {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update()));
      }
    } catch {
      // ignore
    }
    window.location.reload();
  };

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
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'outdoor', label: 'Outdoor', icon: SunMedium },
    { id: 'earthy', label: 'Earthy', icon: Sprout },
  ];
  const themeBadgeLabel =
    activeTheme === 'light'
      ? 'LIGHT BENTO'
      : activeTheme === 'outdoor'
        ? 'OUTDOOR FIELD'
        : activeTheme === 'earthy'
          ? 'EARTHY AGRI'
          : 'TACTICAL DARK';

  return (
    <header className="flex flex-wrap items-center justify-between gap-1.5 px-0.5 pb-1.5 shrink-0">
      <div className="flex items-center gap-2.5">
        <div
          className="w-2.5 h-2.5 rounded-full"
          style={{
            backgroundColor: 'var(--accent-sawah)',
            boxShadow: '0 0 8px rgba(52,168,130,0.4)',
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
          {themeBadgeLabel}
        </span>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
        {/* MySQL Cloud Sync Status Pill */}
        {cloudSync && (
          <button
            type="button"
            onClick={() => {
              if (cloudSync.status === 'locked') {
                cloudSync.openPin();
                return;
              }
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
                  : cloudSync.status === 'offline'
                    ? 'var(--accent-primary)'
                    : cloudSync.status === 'error'
                      ? 'var(--accent-danger)'
                      : 'var(--border-subtle)',
              backgroundColor: 'var(--bg-card)',
              color:
                cloudSync.status === 'synced'
                  ? 'var(--accent-sawah)'
                  : cloudSync.status === 'saving' || cloudSync.status === 'offline'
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
                    : cloudSync.status === 'offline'
                      ? cloudSync.pendingCount > 0
                        ? `Offline (${cloudSync.pendingCount} antre)`
                        : 'Offline'
                      : cloudSync.status === 'error'
                        ? 'DB Error'
                        : cloudSync.status === 'locked' ? 'Terkunci' : 'Lokal'}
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

        {/* Dark / Light Theme Switch */}
        <div
          className="h-7 inline-flex items-center p-0.5 rounded-full border"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-card)',
          }}
        >
          {themeOptions.map((opt) => {
            const Icon = opt.icon;
            const selected = activeTheme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ themeMode: opt.id })}
                className="h-6 inline-flex items-center gap-1 px-2.5 rounded-full text-[11px] font-medium transition cursor-pointer"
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
            className="h-7 inline-flex items-center gap-1 px-2.5 rounded-full text-[11px] font-medium border transition cursor-pointer"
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

        {/* Global Search Trigger (Ctrl+K) */}
        {onOpenSearch && (
          <button
            type="button"
            onClick={onOpenSearch}
            title="Pencarian global lintas semua data (Ctrl+K)"
            className="h-7 inline-flex items-center gap-1 px-2.5 rounded-full text-[11px] font-medium border transition opacity-85 hover:opacity-100 cursor-pointer"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-card)',
              color: 'var(--text-secondary)',
            }}
          >
            <Search className="w-3 h-3" />
            <span className="hidden md:inline">Cari</span>
          </button>
        )}

        {/* Mode Privasi (Sembunyikan Nominal Rp) */}
        {onTogglePrivacy && (
          <button
            type="button"
            onClick={onTogglePrivacy}
            title={privacyMode ? 'Tampilkan nominal rupiah' : 'Mode Privasi — sembunyikan nominal rupiah'}
            className="h-7 w-7 inline-flex items-center justify-center rounded-full border transition hover:opacity-100 opacity-85 cursor-pointer"
            style={{
              borderColor: privacyMode ? 'var(--accent-primary)' : 'var(--border-subtle)',
              backgroundColor: privacyMode ? 'var(--glow-primary)' : 'var(--bg-card)',
              color: privacyMode ? 'var(--accent-primary)' : 'var(--text-secondary)',
            }}
          >
            {privacyMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        )}

        {/* Hard Refresh / Cek Update (praktis untuk APK & PWA) */}
        <button
          type="button"
          onClick={handleHardRefresh}
          disabled={refreshing}
          title="Muat ulang & ambil update terbaru"
          className="h-7 w-7 inline-flex items-center justify-center rounded-full border transition hover:opacity-100 opacity-85 cursor-pointer"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-card)',
            color: 'var(--text-secondary)',
          }}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
        </button>

        {/* Fullscreen toggle */}
        <button
          type="button"
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Keluar Fullscreen' : 'Fullscreen (Mode Tablet / Monitor Meja)'}
          className="h-7 w-7 inline-flex items-center justify-center rounded-full border transition hover:opacity-100 opacity-80 cursor-pointer"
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
          className="h-7 w-7 inline-flex items-center justify-center rounded-full border transition hover:opacity-100 opacity-80 cursor-pointer"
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
