import React, { useRef } from 'react';
import { X, Download, Upload, RotateCcw, Moon, Sprout, Clock, Palette } from 'lucide-react';
import { formatNumber } from '../utils/format';
import { OLED_COLOR_PRESETS } from '../data/defaultData';

export default function SettingsModal({
  open,
  onClose,
  settings,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onResetDemo,
}) {
  const fileInputRef = useRef(null);

  if (!open) return null;

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        onImportBackup(parsed);
        onClose();
      } catch {
        window.alert('File backup JSON tidak valid.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="bento-card w-full max-w-lg p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto slim-scroll">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-semibold">Pengaturan Deskboard</h3>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Auto-Dim OLED, satuan lokal sawah &amp; backup localStorage
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auto-Dim & Night Mode */}
        <div className="bento-inset p-3.5 flex flex-col gap-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Moon className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            <span>Auto-Dim &amp; OLED Night Mode</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs flex flex-col gap-1">
              <span style={{ color: 'var(--text-secondary)' }}>Mulai Malam (Jam)</span>
              <input
                type="number"
                min="0"
                max="23"
                value={settings.nightStartHour}
                onChange={(e) => onUpdateSettings({ nightStartHour: Math.max(0, Math.min(23, Number(e.target.value))) })}
                className="bento-card px-2.5 py-1.5 text-xs font-mono-num outline-none"
              />
            </label>
            <label className="text-xs flex flex-col gap-1">
              <span style={{ color: 'var(--text-secondary)' }}>Selesai Malam (Jam)</span>
              <input
                type="number"
                min="0"
                max="23"
                value={settings.nightEndHour}
                onChange={(e) => onUpdateSettings({ nightEndHour: Math.max(0, Math.min(23, Number(e.target.value))) })}
                className="bento-card px-2.5 py-1.5 text-xs font-mono-num outline-none"
              />
            </label>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="inline-flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
                <Palette className="w-3 h-3" />
                Warna Aksen OLED
              </span>
              <span className="font-mono-num text-[11px] font-semibold">
                {(settings.oledColor || '#f59e0b').toUpperCase()}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {OLED_COLOR_PRESETS.map((preset) => {
                  const selected = (settings.oledColor || '#f59e0b').toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdateSettings({ oledColor: preset.hex })}
                      title={preset.name}
                      className="w-6 h-6 rounded-full border-2 transition hover:scale-110 cursor-pointer"
                      style={{
                        backgroundColor: preset.hex,
                        borderColor: selected ? '#ffffff' : 'rgba(255,255,255,0.2)',
                      }}
                    />
                  );
                })}
              </div>
              <label className="inline-flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-lg border cursor-pointer" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Custom</span>
                <input
                  type="color"
                  value={settings.oledColor || '#f59e0b'}
                  onChange={(e) => onUpdateSettings({ oledColor: e.target.value })}
                  className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span style={{ color: 'var(--text-secondary)' }}>Kecerahan Mode Malam (Auto-Dim)</span>
              <span className="font-mono-num font-semibold">{settings.nightDimLevel}%</span>
            </div>
            <input
              type="range"
              min="50"
              max="100"
              step="5"
              value={settings.nightDimLevel}
              onChange={(e) => onUpdateSettings({ nightDimLevel: Number(e.target.value) })}
              className="desk-slider"
            />
          </div>
        </div>

        {/* Clock Options */}
        <div className="bento-inset p-3.5 flex flex-col gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Clock className="w-3.5 h-3.5" style={{ color: 'var(--accent-weather)' }} />
            <span>Tampilan Jam Digital</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span style={{ color: 'var(--text-secondary)' }}>Format 24 Jam</span>
            <input
              type="checkbox"
              checked={settings.clock24h}
              onChange={(e) => onUpdateSettings({ clock24h: e.target.checked })}
              className="accent-amber-500 w-4 h-4 cursor-pointer"
            />
          </div>
          <div className="flex items-center justify-between text-xs">
            <span style={{ color: 'var(--text-secondary)' }}>Tampilkan Detik</span>
            <input
              type="checkbox"
              checked={settings.showSeconds}
              onChange={(e) => onUpdateSettings({ showSeconds: e.target.checked })}
              className="accent-amber-500 w-4 h-4 cursor-pointer"
            />
          </div>
        </div>

        {/* Satuan Lokal Sawah */}
        <div className="bento-inset p-3.5 flex flex-col gap-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Sprout className="w-3.5 h-3.5" style={{ color: 'var(--accent-sawah)' }} />
            <span>Konversi Satuan Sawah (Kuningan / Indramayu)</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs flex flex-col gap-1">
              <span style={{ color: 'var(--text-secondary)' }}>1 Bau = ... Bata</span>
              <input
                type="number"
                min="100"
                max="1000"
                value={settings.bataPerBau}
                onChange={(e) => onUpdateSettings({ bataPerBau: Math.max(100, Number(e.target.value) || 500) })}
                className="bento-card px-2.5 py-1.5 text-xs font-mono-num outline-none"
              />
            </label>
            <label className="text-xs flex flex-col gap-1">
              <span style={{ color: 'var(--text-secondary)' }}>1 Bata = ... m²</span>
              <input
                type="number"
                min="1"
                max="100"
                step="0.5"
                value={settings.m2PerBata}
                onChange={(e) => onUpdateSettings({ m2PerBata: Math.max(1, Number(e.target.value) || 14) })}
                className="bento-card px-2.5 py-1.5 text-xs font-mono-num outline-none"
              />
            </label>
          </div>
          <p className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
            Hasil konversi aktif: 1 bau = {settings.bataPerBau} bata = {formatNumber(settings.bataPerBau * settings.m2PerBata)} m²
          </p>
        </div>

        {/* Backup & Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border cursor-pointer"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-inset)' }}
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border cursor-pointer"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-inset)' }}
            >
              <Upload className="w-3.5 h-3.5" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              if (window.confirm('Reset seluruh data ke contoh awal v1?')) {
                onResetDemo();
                onClose();
              }
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer"
            style={{ color: 'var(--accent-danger)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo
          </button>
        </div>
      </div>
    </div>
  );
}
