import React, { useState, useMemo, useEffect } from 'react';
import { X, ClipboardList, Trash2, CheckCircle2, SearchCheck, Sprout, Camera, Loader2 } from 'lucide-react';
import { calculateHST, formatShortDate, getOffsetIsoDate, detectPesticideModeOfAction } from '../utils/format';

function extractPhotoFromNote(note) {
  const s = String(note || '');
  const m = s.match(/\[foto:([^\]]+)\]/);
  if (!m) return { photoUrl: '', cleanNote: s };
  return { photoUrl: m[1], cleanNote: s.replace(m[0], '').trim() };
}

async function compressImageToBlob(file, maxDim = 900, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Gagal kompres foto'))),
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error('File gambar tidak valid'));
    };
    img.src = objUrl;
  });
}

const LOG_TYPES = [
  { id: 'pengecekan', label: 'Pengecekan / Tracking' },
  { id: 'semprot', label: 'Semprot / Obat' },
  { id: 'pupuk', label: 'Pemupukan' },
  { id: 'pengairan', label: 'Pengairan' },
  { id: 'penyiangan', label: 'Penyiangan' },
  { id: 'observasi', label: 'Observasi Hama' },
];

const BWD_OPTIONS = ['-', '2', '2.5', '3', '3.5', '4', '4.5', '5'];
const AWD_OPTIONS = [
  'Macak-macak (1–3 cm)',
  'Tergenang (3–5 cm)',
  'Turun -5 cm',
  'Turun -10 cm',
  'Ambang -15 cm (Isi Air!)',
  'Kering (Pra-Panen)',
];
const OPT_OPTIONS = [
  'Aman / Sehat',
  'Gejala Sundep / Beluk',
  'Ada Wereng (WBC)',
  'Ada Kresek / Blast',
  'Ada Walang Sangit',
  'Ada Tikus / Keong Mas',
];

export default function SawahLogModal({
  open,
  onClose,
  sawahData,
  setSawahData,
  activeSeasonId,
  seasons = [],
  initialMode = 'pengecekan',
  sawahStock = [],
  onChangeSawahStock,
}) {
  const plots = sawahData.plots || [];
  const logs = sawahData.logs || [];
  const firstSeasonId = seasons[0]?.id || 'mt-2026-1';
  const activeSeasonName = seasons.find((s) => s.id === activeSeasonId)?.name || 'Musim Aktif';

  const [filterPlotId, setFilterPlotId] = useState('all');
  const [filterType, setFilterType] = useState('all'); // 'all' | 'pengecekan' | 'perawatan'
  const [formMode, setFormMode] = useState(initialMode); // 'pengecekan' | 'perawatan'

  const [form, setForm] = useState({
    plotId: plots[0]?.id || '',
    date: getOffsetIsoDate(0),
    type: 'semprot',
    product: '',
    dose: '',
    note: '',
    stockId: '',
    stockUsed: '1',
  });

  const [checkForm, setCheckForm] = useState({
    plotId: plots[0]?.id || '',
    date: getOffsetIsoDate(0),
    bwd: '3.5',
    awd: 'Macak-macak (1–3 cm)',
    opt: 'Aman / Sehat',
    growth: '',
    note: '',
    photoUrl: '',
  });
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState('');

  const handlePhotoPick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoUploading(true);
    setPhotoError('');
    try {
      const blob = await compressImageToBlob(file, 900, 0.72);
      const fd = new FormData();
      fd.append('photo', blob, 'sawah.jpg');
      let pin = '';
      try { pin = window.localStorage.getItem('deskboard_v1_pin') || ''; } catch {}
      const headers = pin ? { 'X-Deskboard-Pin': pin } : {};
      const res = await fetch('./api/upload_photo.php', { method: 'POST', headers, body: fd });
      const data = await res.json();
      if (!data.ok || !data.url) {
        setPhotoError(data.error || 'Gagal upload foto');
        return;
      }
      setCheckForm((c) => ({ ...c, photoUrl: data.url }));
    } catch (err) {
      setPhotoError(err?.message || 'Gagal memproses foto');
    } finally {
      setPhotoUploading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setFormMode(initialMode === 'pengecekan' ? 'pengecekan' : 'perawatan');
    const today = getOffsetIsoDate(0);
    setForm((f) => ({ ...f, plotId: plots[0]?.id || f.plotId, date: today }));
    setCheckForm((c) => ({ ...c, plotId: plots[0]?.id || c.plotId, date: today }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMode]);

  const plotLookup = useMemo(() => {
    const map = {};
    plots.forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }, [plots]);

  const visibleLogs = useMemo(() => {
    return logs
      .filter((l) => (l.seasonId || firstSeasonId) === activeSeasonId)
      .filter((l) => filterPlotId === 'all' || l.plotId === filterPlotId)
      .filter((l) => {
        if (filterType === 'pengecekan') return l.type === 'pengecekan' || l.type === 'observasi';
        if (filterType === 'perawatan') return l.type !== 'pengecekan' && l.type !== 'observasi';
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || String(b.id).localeCompare(String(a.id)));
  }, [logs, activeSeasonId, firstSeasonId, filterPlotId, filterType]);

  if (!open) return null;

  const activePlotId = formMode === 'pengecekan' ? checkForm.plotId : form.plotId;
  const selectedPlot = plotLookup[activePlotId];
  const autoHst = selectedPlot ? calculateHST(selectedPlot.tanggalTanam) : 0;

  const bwdNum = parseFloat(checkForm.bwd);
  const bwdAdvice =
    !Number.isNaN(bwdNum)
      ? bwdNum < 4
        ? 'Skor < 4 → Perlu tambahan Urea (50–75 kg/ha)'
        : 'Skor ≥ 4 → Nitrogen cukup, STOP Urea'
      : '';

  const handleSaveCheck = (e) => {
    e.preventDefault();
    if (!checkForm.plotId) return;

    const doseParts = [];
    if (checkForm.bwd && checkForm.bwd !== '-') doseParts.push(`BWD ${checkForm.bwd}`);
    if (checkForm.awd) doseParts.push(`AWD: ${checkForm.awd}`);
    if (checkForm.growth.trim()) doseParts.push(checkForm.growth.trim());

    const combinedNote = [checkForm.note.trim(), checkForm.photoUrl ? `[foto:${checkForm.photoUrl}]` : '']
      .filter(Boolean)
      .join(' ');

    const item = {
      id: `log-cek-${Date.now()}`,
      seasonId: activeSeasonId,
      plotId: checkForm.plotId,
      date: checkForm.date || getOffsetIsoDate(0),
      hst: autoHst,
      type: 'pengecekan',
      product: `Cek Lahan · ${checkForm.opt}`,
      dose: doseParts.join(' | '),
      note: combinedNote,
    };

    setSawahData((prev) => ({
      ...prev,
      logs: [item, ...(prev.logs || [])],
    }));

    setCheckForm((c) => ({ ...c, growth: '', note: '', photoUrl: '' }));
  };

  const handleSaveTreatment = (e) => {
    e.preventDefault();
    if (!form.plotId || !form.product.trim()) return;

    const item = {
      id: `log-${Date.now()}`,
      seasonId: activeSeasonId,
      plotId: form.plotId,
      date: form.date || getOffsetIsoDate(0),
      hst: autoHst,
      type: form.type,
      product: form.product.trim(),
      dose: form.dose.trim(),
      note: form.note.trim(),
    };

    setSawahData((prev) => ({
      ...prev,
      logs: [item, ...(prev.logs || [])],
    }));

    // Potong otomatis dari Stok Gudang jika dipilih
    if (form.stockId && onChangeSawahStock && Array.isArray(sawahStock)) {
      const used = Math.max(0, Number(form.stockUsed) || 0);
      if (used > 0) {
        onChangeSawahStock(
          sawahStock.map((it) =>
            it.id === form.stockId ? { ...it, qty: Math.max(0, Number((Number(it.qty) - used).toFixed(2))) } : it
          )
        );
      }
    }

    setForm((f) => ({ ...f, product: '', dose: '', note: '', stockId: '', stockUsed: '1' }));
  };

  const handleDelete = (id) => {
    setSawahData((prev) => ({
      ...prev,
      logs: (prev.logs || []).filter((l) => l.id !== id),
    }));
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bento-card w-full max-w-3xl p-5 flex flex-col gap-3.5 max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4" style={{ color: 'var(--accent-sawah)' }} />
            <div>
              <h3 className="font-display text-base font-semibold">
                Jurnal Pengecekan &amp; Perawatan · {activeSeasonName}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Tracking kondisi lapangan (BWD, AWD, OPT) &amp; riwayat semprot/pupuk per HST
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-0 flex-1 overflow-y-auto slim-scroll">
          {/* Kolom Kiri: Form Switcher Pengecekan vs Perawatan */}
          <div className="md:col-span-5 bento-inset p-3.5 flex flex-col gap-2.5 self-start">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setFormMode('pengecekan')}
                className="py-1.5 px-2 rounded-lg text-xs font-semibold border inline-flex items-center justify-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: formMode === 'pengecekan' ? 'var(--bg-card-elevated)' : 'var(--bg-card)',
                  borderColor: formMode === 'pengecekan' ? 'var(--accent-weather)' : 'var(--border-subtle)',
                  color: formMode === 'pengecekan' ? 'var(--accent-weather)' : 'var(--text-secondary)',
                }}
              >
                <SearchCheck className="w-3.5 h-3.5" />
                Cek Lahan
              </button>
              <button
                type="button"
                onClick={() => setFormMode('perawatan')}
                className="py-1.5 px-2 rounded-lg text-xs font-semibold border inline-flex items-center justify-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: formMode === 'perawatan' ? 'var(--bg-card-elevated)' : 'var(--bg-card)',
                  borderColor: formMode === 'perawatan' ? 'var(--accent-sawah)' : 'var(--border-subtle)',
                  color: formMode === 'perawatan' ? 'var(--accent-sawah)' : 'var(--text-secondary)',
                }}
              >
                <Sprout className="w-3.5 h-3.5" />
                Perawatan
              </button>
            </div>

            {formMode === 'pengecekan' ? (
              <form onSubmit={handleSaveCheck} className="flex flex-col gap-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Petak</span>
                    <select
                      value={checkForm.plotId}
                      onChange={(e) => setCheckForm((c) => ({ ...c, plotId: e.target.value }))}
                      className="bento-card px-2 py-1.5 text-xs outline-none"
                    >
                      {plots.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Umur / Tgl</span>
                    <div className="bento-card px-2 py-1.5 text-xs font-mono-num font-bold" style={{ color: 'var(--accent-sawah)' }}>
                      {autoHst} HST
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Skor BWD Daun</span>
                    <select
                      value={checkForm.bwd}
                      onChange={(e) => setCheckForm((c) => ({ ...c, bwd: e.target.value }))}
                      className="bento-card px-2 py-1.5 text-xs font-mono-num outline-none"
                    >
                      {BWD_OPTIONS.map((v) => (
                        <option key={v} value={v}>
                          {v === '-' ? 'Belum diukur' : `Skor ${v}`}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Tanggal Cek</span>
                    <input
                      type="date"
                      value={checkForm.date}
                      onChange={(e) => setCheckForm((c) => ({ ...c, date: e.target.value }))}
                      className="bento-card px-2 py-1.5 text-xs font-mono-num outline-none"
                    />
                  </label>
                </div>

                {bwdAdvice && (
                  <p
                    className="text-[10px] px-2 py-1 rounded-md border"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: bwdNum < 4 ? 'var(--accent-primary)' : 'var(--accent-sawah)',
                      color: bwdNum < 4 ? 'var(--accent-primary)' : 'var(--accent-sawah)',
                    }}
                  >
                    {bwdAdvice}
                  </p>
                )}

                <label className="text-xs flex flex-col gap-1">
                  <span style={{ color: 'var(--text-secondary)' }}>Muka Air Pipa AWD</span>
                  <select
                    value={checkForm.awd}
                    onChange={(e) => setCheckForm((c) => ({ ...c, awd: e.target.value }))}
                    className="bento-card px-2 py-1.5 text-xs outline-none"
                  >
                    {AWD_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs flex flex-col gap-1">
                  <span style={{ color: 'var(--text-secondary)' }}>Kondisi Hama / OPT</span>
                  <select
                    value={checkForm.opt}
                    onChange={(e) => setCheckForm((c) => ({ ...c, opt: e.target.value }))}
                    className="bento-card px-2 py-1.5 text-xs outline-none"
                  >
                    {OPT_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs flex flex-col gap-1">
                  <span style={{ color: 'var(--text-secondary)' }}>Tinggi / Anakan (opsional)</span>
                  <input
                    type="text"
                    placeholder="cth: Tinggi 45cm, 18 anakan/rumpun"
                    value={checkForm.growth}
                    onChange={(e) => setCheckForm((c) => ({ ...c, growth: e.target.value }))}
                    className="bento-card px-2.5 py-1.5 text-xs outline-none"
                  />
                </label>

                <label className="text-xs flex flex-col gap-1">
                  <span style={{ color: 'var(--text-secondary)' }}>Catatan Lapangan</span>
                  <input
                    type="text"
                    placeholder="cth: Galengan aman, perlu isi air besok pagi"
                    value={checkForm.note}
                    onChange={(e) => setCheckForm((c) => ({ ...c, note: e.target.value }))}
                    className="bento-card px-2.5 py-1.5 text-xs outline-none"
                  />
                </label>

                <label className="text-xs flex flex-col gap-1">
                  <span style={{ color: 'var(--text-secondary)' }}>Foto Progres Lahan (opsional)</span>
                  <div className="flex items-center gap-2">
                    <label
                      className="bento-card flex-1 px-2.5 py-1.5 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {photoUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" style={{ color: 'var(--accent-weather)' }} />}
                      <span>{photoUploading ? 'Mengompres & upload...' : checkForm.photoUrl ? '✓ Foto terlampir (Ganti)' : 'Ambil / Pilih Foto'}</span>
                      <input type="file" accept="image/*" capture="environment" onChange={handlePhotoPick} className="hidden" />
                    </label>
                    {checkForm.photoUrl && (
                      <img
                        src={checkForm.photoUrl}
                        alt="Preview"
                        className="w-9 h-9 rounded-lg object-cover border"
                        style={{ borderColor: 'var(--border-strong)' }}
                      />
                    )}
                  </div>
                  {photoError && <span className="text-[10px]" style={{ color: 'var(--accent-danger)' }}>{photoError}</span>}
                </label>

                <button
                  type="submit"
                  disabled={photoUploading}
                  className="py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: 'var(--accent-weather)', color: '#04121c' }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Simpan Pengecekan
                </button>
              </form>
            ) : (
              <form onSubmit={handleSaveTreatment} className="flex flex-col gap-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Petak</span>
                    <select
                      value={form.plotId}
                      onChange={(e) => setForm((f) => ({ ...f, plotId: e.target.value }))}
                      className="bento-card px-2 py-1.5 text-xs outline-none"
                    >
                      {plots.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Jenis</span>
                    <select
                      value={form.type}
                      onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                      className="bento-card px-2 py-1.5 text-xs outline-none"
                    >
                      {LOG_TYPES.filter((t) => t.id !== 'pengecekan').map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Tanggal</span>
                    <input
                      type="date"
                      value={form.date}
                      onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                      className="bento-card px-2 py-1.5 text-xs font-mono-num outline-none"
                    />
                  </label>
                  <div className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Umur Padi</span>
                    <div className="bento-card px-2.5 py-1.5 text-xs font-mono-num font-bold" style={{ color: 'var(--accent-sawah)' }}>
                      {autoHst} HST
                    </div>
                  </div>
                </div>

                <label className="text-xs flex flex-col gap-1">
                  <span style={{ color: 'var(--text-secondary)' }}>Produk / Merek / Kegiatan</span>
                  <input
                    type="text"
                    placeholder="cth: Amistartop + Virtako / Urea + Phonska"
                    value={form.product}
                    onChange={(e) => setForm((f) => ({ ...f, product: e.target.value }))}
                    className="bento-card px-2.5 py-1.5 text-xs outline-none"
                    required
                  />
                </label>

                {/* Guardrail Rotasi Bahan Aktif (IRAC/FRAC) & Peringatan Nitrogen Berlebih */}
                {(() => {
                  const plotSeasonLogs = logs.filter(
                    (l) => l.plotId === form.plotId && (l.seasonId || firstSeasonId) === activeSeasonId
                  );
                  if (form.type === 'semprot' && form.product.trim()) {
                    const moa = detectPesticideModeOfAction(form.product);
                    if (moa) {
                      const lastSpray = plotSeasonLogs.find((l) => l.type === 'semprot');
                      const prevMoa = lastSpray ? detectPesticideModeOfAction(lastSpray.product) : null;
                      const isRepeat = prevMoa && prevMoa.code === moa.code;
                      return (
                        <div
                          className="rounded-lg px-2.5 py-2 text-[11px] border leading-snug"
                          style={{
                            borderColor: isRepeat ? 'var(--accent-danger)' : 'var(--border-strong)',
                            backgroundColor: 'var(--bg-card)',
                            color: isRepeat ? 'var(--accent-danger)' : 'var(--accent-sawah)',
                          }}
                        >
                          {isRepeat ? (
                            <>
                              <strong>⚠️ Risiko Kebal ({moa.code}):</strong> Golongan <b>{moa.group}</b> sama dengan semprotan terakhir ({lastSpray.product}). {moa.rotate}
                            </>
                          ) : (
                            <>
                              <strong>✓ {moa.code}</strong> ({moa.group}){prevMoa ? ` · Rotasi aman dari ${prevMoa.code}` : ''}.
                            </>
                          )}
                        </div>
                      );
                    }
                  }
                  if (form.type === 'pupuk' && /\b(urea|nitrogen)\b/i.test(form.product)) {
                    const lastCheck = plotSeasonLogs.find((l) => l.type === 'pengecekan' && /BWD\s*([0-9.]+)/i.test(`${l.product} ${l.dose} ${l.note}`));
                    const bwdMatch = lastCheck ? `${lastCheck.product} ${lastCheck.dose} ${lastCheck.note}`.match(/BWD\s*([0-9.]+)/i) : null;
                    const lastBwd = bwdMatch ? Number(bwdMatch[1]) : null;
                    if ((lastBwd !== null && lastBwd >= 4) || autoHst > 50) {
                      return (
                        <div
                          className="rounded-lg px-2.5 py-2 text-[11px] border leading-snug"
                          style={{
                            borderColor: 'var(--accent-danger)',
                            backgroundColor: 'var(--bg-card)',
                            color: 'var(--accent-danger)',
                          }}
                        >
                          <strong>⚠️ Peringatan Nitrogen (Urea) Berlebih:</strong>{' '}
                          {lastBwd !== null && lastBwd >= 4
                            ? `Skor BWD terakhir ${lastBwd} (≥4) — STOP Urea agar tidak memicu rebah, Blas & Kresek.`
                            : `Umur ${autoHst} HST (>50 HST) — hindari tambah Urea di fase generatif/bunting.`}
                        </div>
                      );
                    }
                  }
                  return null;
                })()}

                <label className="text-xs flex flex-col gap-1">
                  <span style={{ color: 'var(--text-secondary)' }}>Dosis / Takaran</span>
                  <input
                    type="text"
                    placeholder="cth: 20 ml/tangki (16L) · 100 kg/bau"
                    value={form.dose}
                    onChange={(e) => setForm((f) => ({ ...f, dose: e.target.value }))}
                    className="bento-card px-2.5 py-1.5 text-xs outline-none"
                  />
                </label>

                <label className="text-xs flex flex-col gap-1">
                  <span style={{ color: 'var(--text-secondary)' }}>Catatan Kondisi Lapangan</span>
                  <input
                    type="text"
                    placeholder="cth: Semprot sore, tidak ada wereng"
                    value={form.note}
                    onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                    className="bento-card px-2.5 py-1.5 text-xs outline-none"
                  />
                </label>

                {Array.isArray(sawahStock) && sawahStock.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    <label className="text-xs flex flex-col gap-1 col-span-2">
                      <span style={{ color: 'var(--text-secondary)' }}>Potong Stok Gudang</span>
                      <select
                        value={form.stockId}
                        onChange={(e) => setForm((f) => ({ ...f, stockId: e.target.value }))}
                        className="bento-card px-2 py-1.5 text-xs outline-none"
                      >
                        <option value="">Tidak potong stok</option>
                        {sawahStock.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.name} (sisa {it.qty} {it.unit})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs flex flex-col gap-1">
                      <span style={{ color: 'var(--text-secondary)' }}>Dipakai</span>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={form.stockUsed}
                        onChange={(e) => setForm((f) => ({ ...f, stockUsed: e.target.value }))}
                        disabled={!form.stockId}
                        className="bento-card px-2 py-1.5 text-xs font-mono-num outline-none disabled:opacity-40"
                      />
                    </label>
                  </div>
                )}

                <button
                  type="submit"
                  className="py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Simpan Perawatan
                </button>
              </form>
            )}
          </div>

          {/* Kolom Kanan: Riwayat Tracking & Perawatan */}
          <div className="md:col-span-7 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap gap-1">
                {[
                  { id: 'all', label: `Semua (${visibleLogs.length})` },
                  { id: 'pengecekan', label: 'Pengecekan' },
                  { id: 'perawatan', label: 'Perawatan' },
                ].map((ft) => (
                  <button
                    key={ft.id}
                    type="button"
                    onClick={() => setFilterType(ft.id)}
                    className="px-2 py-1 rounded-lg text-[11px] font-medium border cursor-pointer"
                    style={{
                      backgroundColor: filterType === ft.id ? 'var(--bg-card-elevated)' : 'var(--bg-inset)',
                      borderColor: filterType === ft.id ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      color: filterType === ft.id ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {ft.label}
                  </button>
                ))}
              </div>

              <select
                value={filterPlotId}
                onChange={(e) => setFilterPlotId(e.target.value)}
                className="bento-inset px-2 py-1 text-[11px] outline-none cursor-pointer"
              >
                <option value="all">Semua Petak</option>
                {plots.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-2 max-h-[410px] overflow-y-auto slim-scroll pr-1">
              {visibleLogs.length === 0 ? (
                <p className="text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Belum ada catatan di kategori ini.
                </p>
              ) : (
                visibleLogs.map((l) => {
                  const isCheck = l.type === 'pengecekan' || l.type === 'observasi';
                  const typeLabel = LOG_TYPES.find((t) => t.id === l.type)?.label || l.type;
                  const plotName = plotLookup[l.plotId]?.name || 'Petak';
                  const { photoUrl, cleanNote } = extractPhotoFromNote(l.note);
                  return (
                    <div key={l.id} className="bento-inset p-3 flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="text-[10px] font-mono-num font-bold px-1.5 py-0.5 rounded"
                            style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent-sawah)' }}
                          >
                            {l.hst} HST
                          </span>
                          <span
                            className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded"
                            style={{
                              backgroundColor: 'var(--bg-card)',
                              color: isCheck ? 'var(--accent-weather)' : 'var(--accent-primary)',
                            }}
                          >
                            {typeLabel}
                          </span>
                          <span className="text-xs font-semibold truncate">{l.product}</span>
                        </div>
                        {l.dose && (
                          <p className="text-[11px] font-mono-num mt-1" style={{ color: 'var(--text-secondary)' }}>
                            {isCheck ? l.dose : `Dosis: ${l.dose}`}
                          </p>
                        )}
                        <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {plotName} · {formatShortDate(l.date)}
                          {cleanNote ? ` · ${cleanNote}` : ''}
                        </p>
                      </div>
                      {photoUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(photoUrl)}
                          className="shrink-0 rounded-lg overflow-hidden border cursor-pointer"
                          style={{ borderColor: 'var(--border-strong)' }}
                          title="Klik untuk perbesar foto"
                        >
                          <img src={photoUrl} alt="Progres sawah" className="w-12 h-12 object-cover" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(l.id)}
                        className="opacity-45 hover:opacity-100 p-1 cursor-pointer shrink-0"
                        style={{ color: 'var(--accent-danger)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl('')}
        >
          <img src={lightboxUrl} alt="Foto progres sawah" className="max-w-full max-h-[88vh] rounded-xl object-contain" />
        </div>
      )}
    </div>
  );
}
