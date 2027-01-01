import React, { useRef, useState } from 'react';
import { X, Download, Upload, RotateCcw, Moon, Sun, SunMedium, Sprout, Clock, MapPin, Search, Crosshair } from 'lucide-react';
import { formatNumber } from '../utils/format';
import { DEFAULT_WEATHER_LOCATIONS } from '../data/defaultData';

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
  const [geoQuery, setGeoQuery] = useState(['', '']);
  const [geoResults, setGeoResults] = useState([[], []]);
  const [geoLoading, setGeoLoading] = useState([false, false]);
  const [geoMsg, setGeoMsg] = useState(['', '']);

  if (!open) return null;

  const weatherLocs =
    Array.isArray(settings.weatherLocations) && settings.weatherLocations.length >= 2
      ? settings.weatherLocations.slice(0, 2)
      : DEFAULT_WEATHER_LOCATIONS;

  const updateWeatherLoc = (idx, patch) => {
    const next = weatherLocs.map((loc, i) => (i === idx ? { ...loc, ...patch } : loc));
    onUpdateSettings({ weatherLocations: next });
  };

  const handleSearchOrCoords = async (idx) => {
    const q = (geoQuery[idx] || '').trim();
    if (!q) return;

    // Cek apakah user menempel koordinat langsung dari Google Maps: "-6.3276, 108.3249"
    const coordMatch = q.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lon = Number(coordMatch[2]);
      if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
        updateWeatherLoc(idx, { lat: Number(lat.toFixed(5)), lon: Number(lon.toFixed(5)) });
        setGeoResults((r) => r.map((arr, i) => (i === idx ? [] : arr)));
        setGeoMsg((m) => m.map((t, i) => (i === idx ? 'Koordinat berhasil diterapkan.' : t)));
        return;
      }
    }

    setGeoLoading((l) => l.map((v, i) => (i === idx ? true : v)));
    setGeoMsg((m) => m.map((t, i) => (i === idx ? '' : t)));
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=4&language=id&countryCode=ID`;
      const res = await fetch(url);
      const data = await res.json();
      const list = Array.isArray(data.results) ? data.results : [];
      setGeoResults((r) => r.map((arr, i) => (i === idx ? list : arr)));
      if (list.length === 0) {
        setGeoMsg((m) => m.map((t, i) => (i === idx ? 'Lokasi tidak ditemukan. Coba tempel koordinat dari Google Maps.' : t)));
      }
    } catch {
      setGeoMsg((m) => m.map((t, i) => (i === idx ? 'Gagal mencari lokasi.' : t)));
    } finally {
      setGeoLoading((l) => l.map((v, i) => (i === idx ? false : v)));
    }
  };

  const handleUseGps = (idx) => {
    if (!navigator.geolocation) {
      setGeoMsg((m) => m.map((t, i) => (i === idx ? 'Browser tidak mendukung GPS.' : t)));
      return;
    }
    setGeoMsg((m) => m.map((t, i) => (i === idx ? 'Mengambil titik GPS...' : t)));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        updateWeatherLoc(idx, {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lon: Number(pos.coords.longitude.toFixed(5)),
        });
        setGeoMsg((m) => m.map((t, i) => (i === idx ? 'Titik GPS berhasil diterapkan.' : t)));
      },
      () => {
        setGeoMsg((m) => m.map((t, i) => (i === idx ? 'Izin GPS ditolak atau gagal.' : t)));
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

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
              Tema Dark/Light, satuan lokal sawah, cuaca &amp; backup data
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

        {/* Tema Tampilan: 4 Style Pilihan */}
        <div className="bento-inset p-3.5 flex flex-col gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            {settings.themeMode === 'dark' || !settings.themeMode ? (
              <Moon className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            ) : (
              <Sun className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            )}
            <span>Pilihan Style &amp; Tema</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'dark', label: 'Tactical Dark', desc: 'Deep Forest · nyaman malam', icon: Moon },
              { id: 'light', label: 'Light Bento', desc: 'Bersih untuk ruangan/kantor', icon: Sun },
              { id: 'outdoor', label: 'Outdoor Field', desc: 'Kontras tinggi terik matahari', icon: SunMedium },
              { id: 'earthy', label: 'Earthy Agri', desc: 'Warm Stone & Paddy Green', icon: Sprout },
            ].map((opt) => {
              const Icon = opt.icon;
              const current = ['dark', 'light', 'outdoor', 'earthy'].includes(settings.themeMode) ? settings.themeMode : 'dark';
              const active = current === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ themeMode: opt.id })}
                  className="bento-card p-2.5 text-left flex items-center gap-2.5 cursor-pointer transition"
                  style={{
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    backgroundColor: active ? 'var(--glow-primary)' : 'var(--bg-card)',
                  }}
                >
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={{ color: active ? 'var(--accent-primary)' : 'var(--text-muted)' }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {opt.desc}
                    </div>
                  </div>
                </button>
              );
            })}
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

        <div className="bento-inset p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold">Auto StandBy (layar jam)</div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Masuk layar jam penuh bila tidak disentuh. Ketuk layar untuk kembali.
            </p>
          </div>
          <select
            value={settings.idleStandbyMinutes ?? 3}
            onChange={(e) => onUpdateSettings({ idleStandbyMinutes: Number(e.target.value) })}
            className="bento-card px-2.5 py-1.5 text-xs outline-none"
          >
            <option value={0}>Mati</option>
            <option value={1}>1 menit</option>
            <option value={2}>2 menit</option>
            <option value={3}>3 menit</option>
            <option value={5}>5 menit</option>
            <option value={10}>10 menit</option>
          </select>
        </div>

        <div className="bento-inset p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold">Lonceng Halus Waktu Sholat</div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Bunyikan nada lembut + pengingat di layar saat masuk waktu sholat 5 waktu.
            </p>
          </div>
          <input
            type="checkbox"
            checked={Boolean(settings.prayerChimeEnabled)}
            onChange={(e) => onUpdateSettings({ prayerChimeEnabled: e.target.checked })}
            className="accent-amber-500 w-4 h-4 cursor-pointer"
          />
        </div>

        {/* Titik Lokasi Cuaca (Koordinat Presisi) */}
        <div className="bento-inset p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <MapPin className="w-3.5 h-3.5" style={{ color: 'var(--accent-weather)' }} />
              <span>Titik Lokasi Cuaca (Open-Meteo &amp; Telegram)</span>
            </div>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              Titik 2 = Area Sawah
            </span>
          </div>

          {weatherLocs.map((loc, idx) => (
            <div key={loc.id || idx} className="bento-card p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold" style={{ color: idx === 1 ? 'var(--accent-sawah)' : 'var(--accent-weather)' }}>
                  Titik {idx + 1} ({idx === 1 ? 'Area Sawah / Alert Hujan' : 'Lokasi Utama'})
                </span>
                <button
                  type="button"
                  onClick={() => handleUseGps(idx)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] border cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  title="Ambil koordinat GPS perangkat sekarang"
                >
                  <Crosshair className="w-3 h-3" />
                  GPS
                </button>
              </div>

              {/* Cari Kecamatan atau Tempel Koordinat Google Maps */}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder="Cari desa/kecamatan atau tempel -6.3276, 108.3249"
                  value={geoQuery[idx]}
                  onChange={(e) => setGeoQuery((q) => q.map((v, i) => (i === idx ? e.target.value : v)))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSearchOrCoords(idx);
                    }
                  }}
                  className="bento-inset flex-1 min-w-0 px-2.5 py-1.5 text-[11px] outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleSearchOrCoords(idx)}
                  disabled={geoLoading[idx]}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] border cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-inset)' }}
                >
                  <Search className="w-3 h-3" />
                  {geoLoading[idx] ? '...' : 'Cari'}
                </button>
              </div>

              {geoResults[idx].length > 0 && (
                <div className="flex flex-col gap-1">
                  {geoResults[idx].map((item) => (
                    <button
                      key={`${item.id}-${item.latitude}`}
                      type="button"
                      onClick={() => {
                        updateWeatherLoc(idx, {
                          name: item.name,
                          lat: Number(item.latitude.toFixed(5)),
                          lon: Number(item.longitude.toFixed(5)),
                        });
                        setGeoResults((r) => r.map((arr, i) => (i === idx ? [] : arr)));
                        setGeoQuery((q) => q.map((v, i) => (i === idx ? '' : v)));
                        setGeoMsg((m) => m.map((t, i) => (i === idx ? `Dipilih: ${item.name}` : t)));
                      }}
                      className="text-left px-2.5 py-1.5 rounded-lg text-[11px] border hover:border-[var(--accent-primary)] cursor-pointer flex items-center justify-between gap-2"
                      style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="truncate">
                        <strong>{item.name}</strong>
                        {item.admin2 ? `, ${item.admin2}` : ''}
                        {item.admin1 ? ` · ${item.admin1}` : ''}
                      </span>
                      <span className="font-mono-num text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {geoMsg[idx] && (
                <p className="text-[10px]" style={{ color: 'var(--accent-primary)' }}>
                  {geoMsg[idx]}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] flex flex-col gap-0.5">
                  <span style={{ color: 'var(--text-muted)' }}>Nama Tampilan</span>
                  <input
                    type="text"
                    value={loc.name}
                    onChange={(e) => updateWeatherLoc(idx, { name: e.target.value })}
                    className="bento-inset px-2 py-1 text-xs outline-none"
                  />
                </label>
                <label className="text-[11px] flex flex-col gap-0.5">
                  <span style={{ color: 'var(--text-muted)' }}>Label</span>
                  <input
                    type="text"
                    value={loc.role}
                    onChange={(e) => updateWeatherLoc(idx, { role: e.target.value })}
                    className="bento-inset px-2 py-1 text-xs outline-none"
                  />
                </label>
                <label className="text-[11px] flex flex-col gap-0.5">
                  <span style={{ color: 'var(--text-muted)' }}>Latitude</span>
                  <input
                    type="number"
                    step="0.0001"
                    value={loc.lat}
                    onChange={(e) => updateWeatherLoc(idx, { lat: Number(e.target.value) })}
                    className="bento-inset px-2 py-1 text-xs font-mono-num outline-none"
                  />
                </label>
                <label className="text-[11px] flex flex-col gap-0.5">
                  <span style={{ color: 'var(--text-muted)' }}>Longitude</span>
                  <input
                    type="number"
                    step="0.0001"
                    value={loc.lon}
                    onChange={(e) => updateWeatherLoc(idx, { lon: Number(e.target.value) })}
                    className="bento-inset px-2 py-1 text-xs font-mono-num outline-none"
                  />
                </label>
              </div>
            </div>
          ))}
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
