import React, { useState, useMemo } from 'react';
import { X, Calculator, Phone, Plus, Trash2, ExternalLink, TrendingUp } from 'lucide-react';
import { formatNumber, formatRupiah, bataToBau, getOffsetIsoDate } from '../utils/format';

const HPP_BULOG = 6500;

function formatWaLink(phone) {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `https://wa.me/62${digits.slice(1)}`;
  if (digits.startsWith('62')) return `https://wa.me/${digits}`;
  return `https://wa.me/62${digits}`;
}

export default function SawahToolsModal({
  open,
  onClose,
  plots = [],
  settings,
  onUpdateSettings,
}) {
  const [tab, setTab] = useState('calc'); // 'calc' | 'stock' | 'contacts' | 'gkp'
  const bataPerBau = settings?.bataPerBau || 500;
  const m2PerBata = settings?.m2PerBata || 14;

  // Tab Stok Gudang Pupuk & Obat
  const stockItems = Array.isArray(settings?.sawahStock) ? settings.sawahStock : [];
  const [stockForm, setStockForm] = useState({ name: '', qty: '1', unit: 'sak', minQty: '1' });

  const handleAddStock = (e) => {
    e.preventDefault();
    if (!stockForm.name.trim() || !onUpdateSettings) return;
    const item = {
      id: `stk-${Date.now()}`,
      name: stockForm.name.trim(),
      qty: Math.max(0, Number(stockForm.qty) || 0),
      unit: stockForm.unit || 'sak',
      minQty: Math.max(0, Number(stockForm.minQty) || 1),
    };
    onUpdateSettings({ sawahStock: [item, ...stockItems] });
    setStockForm({ name: '', qty: '1', unit: stockForm.unit, minQty: '1' });
  };

  const handleAdjustStock = (id, delta) => {
    if (!onUpdateSettings) return;
    onUpdateSettings({
      sawahStock: stockItems.map((it) =>
        it.id === id ? { ...it, qty: Math.max(0, Number((Number(it.qty) + delta).toFixed(2))) } : it
      ),
    });
  };

  const handleDeleteStock = (id) => {
    if (!onUpdateSettings) return;
    onUpdateSettings({ sawahStock: stockItems.filter((it) => it.id !== id) });
  };

  // Tab 1: Kalkulator Dosis Tangki & Pupuk
  const [selectedPlotId, setSelectedPlotId] = useState(plots[0]?.id || 'all');
  const [tankLiters, setTankLiters] = useState(16);
  const [sprayVolPerHa, setSprayVolPerHa] = useState(320); // L/ha (standar padi 300-400 L/ha)
  const [doseMode, setDoseMode] = useState('perTank'); // 'perTank' | 'perLiter'
  const [doseVal, setDoseVal] = useState(20); // ml/tangki atau ml/L

  // Tab 2: Kontak Operasional Sawah
  const contacts = Array.isArray(settings?.sawahContacts) ? settings.sawahContacts : [];
  const [contactForm, setContactForm] = useState({ name: '', role: 'Combine', phone: '', rate: '' });

  // Tab 3: Log Harga GKP Pasar Lokal
  const gkpLogs = Array.isArray(settings?.gkpPriceLogs) ? settings.gkpPriceLogs : [];
  const [gkpForm, setGkpForm] = useState({ price: '6800', source: 'Tengkulak Desa', date: getOffsetIsoDate(0) });

  const calc = useMemo(() => {
    const activePlots = selectedPlotId === 'all' ? plots : plots.filter((p) => p.id === selectedPlotId);
    const totalBata = activePlots.reduce((s, p) => s + (Number(p.luasBata) || 0), 0);
    const totalBau = bataToBau(totalBata, bataPerBau);
    const totalHa = (totalBata * m2PerBata) / 10000;

    const totalWaterL = totalHa * sprayVolPerHa;
    const totalTanks = Math.max(1, Math.ceil(totalWaterL / Math.max(1, tankLiters)));
    const mlPerTank = doseMode === 'perTank' ? Number(doseVal) || 0 : (Number(doseVal) || 0) * tankLiters;
    const totalMl = Math.round(totalTanks * mlPerTank);

    // Takaran pupuk berbasis standar hektar Indramayu (Urea 250 kg/ha ≈ 175 kg/bau, Phonska 286 kg/ha ≈ 200 kg/bau)
    // Akurat otomatis walau user mengubah rasio bataPerBau atau m2PerBata di Pengaturan
    const phonskaTotal = Math.round(totalHa * 286);
    const ureaTotal = Math.round(totalHa * 250);
    const stage1Phonska = Math.round(phonskaTotal * 0.65);
    const stage2Phonska = phonskaTotal - stage1Phonska;
    const stage2Urea = Math.round(ureaTotal * 0.45);
    const stage3Urea = ureaTotal - stage2Urea;
    // Kebutuhan benih: Tanam pindah (25–30 kg/ha) & Tabela (40–50 kg/ha)
    const seedTransplantMin = Math.max(1, Math.round(totalHa * 25));
    const seedTransplantMax = Math.max(1, Math.round(totalHa * 30));
    const seedTabelaMin = Math.max(1, Math.round(totalHa * 40));
    const seedTabelaMax = Math.max(1, Math.round(totalHa * 50));

    return {
      totalBata,
      totalBau,
      totalHa,
      totalWaterL,
      totalTanks,
      mlPerTank,
      totalMl,
      phonskaTotal,
      ureaTotal,
      stage1Phonska,
      stage2Phonska,
      stage2Urea,
      stage3Urea,
      seedTransplantMin,
      seedTransplantMax,
      seedTabelaMin,
      seedTabelaMax,
    };
  }, [plots, selectedPlotId, bataPerBau, m2PerBata, tankLiters, sprayVolPerHa, doseMode, doseVal]);

  if (!open) return null;

  const handleAddContact = (e) => {
    e.preventDefault();
    if (!contactForm.name.trim() || !contactForm.phone.trim() || !onUpdateSettings) return;
    const item = {
      id: `ct-${Date.now()}`,
      name: contactForm.name.trim(),
      role: contactForm.role,
      phone: contactForm.phone.trim(),
      rate: contactForm.rate.trim(),
    };
    onUpdateSettings({ sawahContacts: [item, ...contacts] });
    setContactForm({ name: '', role: contactForm.role, phone: '', rate: '' });
  };

  const handleDeleteContact = (id) => {
    if (!onUpdateSettings) return;
    onUpdateSettings({ sawahContacts: contacts.filter((c) => c.id !== id) });
  };

  const handleAddGkp = (e) => {
    e.preventDefault();
    const price = Number(String(gkpForm.price).replace(/[^\d]/g, ''));
    if (!price || !onUpdateSettings) return;
    const item = {
      id: `gkp-${Date.now()}`,
      price,
      source: gkpForm.source.trim() || 'Pasar Lokal',
      date: gkpForm.date || getOffsetIsoDate(0),
    };
    onUpdateSettings({ gkpPriceLogs: [item, ...gkpLogs].slice(0, 30) });
    setGkpForm((f) => ({ ...f, price: '' }));
  };

  const handleDeleteGkp = (id) => {
    if (!onUpdateSettings) return;
    onUpdateSettings({ gkpPriceLogs: gkpLogs.filter((g) => g.id !== id) });
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bento-card w-full max-w-2xl p-5 flex flex-col gap-3.5 max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4" style={{ color: 'var(--accent-sawah)' }} />
            <div>
              <h3 className="font-display text-base font-semibold">Alat Lapangan, Kontak &amp; Harga GKP</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Kalkulator tangki semprot, takaran pupuk 3 tahap, kontak WA &amp; pantauan GKP
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl border" style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}>
          {[
            { id: 'calc', label: 'Dosis & Pupuk' },
            { id: 'stock', label: `Stok Gudang (${stockItems.length})` },
            { id: 'contacts', label: `Kontak WA (${contacts.length})` },
            { id: 'gkp', label: `Harga GKP (${gkpLogs.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className="py-1.5 px-2 rounded-lg text-xs font-medium cursor-pointer transition"
              style={
                tab === t.id
                  ? { backgroundColor: 'var(--bg-card)', color: 'var(--accent-primary)', border: '1px solid var(--border-strong)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto slim-scroll pr-1 flex flex-col gap-3">
          {tab === 'calc' && (
            <>
              <div className="bento-inset p-3.5 flex flex-col gap-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Target Petak</span>
                    <select
                      value={selectedPlotId}
                      onChange={(e) => setSelectedPlotId(e.target.value)}
                      className="bento-card px-2 py-1.5 text-xs outline-none"
                    >
                      <option value="all">Semua Petak</option>
                      {plots.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.luasBata} bata)</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Ukuran Tangki</span>
                    <select
                      value={tankLiters}
                      onChange={(e) => setTankLiters(Number(e.target.value))}
                      className="bento-card px-2 py-1.5 text-xs font-mono-num outline-none"
                    >
                      <option value={14}>14 Liter</option>
                      <option value={16}>16 Liter (Standar)</option>
                      <option value={20}>20 Liter</option>
                    </select>
                  </label>
                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Vol. Semprot (L/ha)</span>
                    <input
                      type="number"
                      min="150"
                      max="600"
                      step="20"
                      value={sprayVolPerHa}
                      onChange={(e) => setSprayVolPerHa(Number(e.target.value) || 320)}
                      className="bento-card px-2 py-1.5 text-xs font-mono-num outline-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Basis Dosis Label</span>
                    <select
                      value={doseMode}
                      onChange={(e) => setDoseMode(e.target.value)}
                      className="bento-card px-2 py-1.5 text-xs outline-none"
                    >
                      <option value="perTank">ml / gram per Tangki</option>
                      <option value="perLiter">ml / gram per Liter Air</option>
                    </select>
                  </label>
                  <label className="text-xs flex flex-col gap-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Takaran ({doseMode === 'perTank' ? 'ml/tangki' : 'ml/L'})</span>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={doseVal}
                      onChange={(e) => setDoseVal(e.target.value)}
                      className="bento-card px-2.5 py-1.5 text-xs font-mono-num outline-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="bento-card p-2.5">
                    <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Luas Target</span>
                    <span className="font-mono-num text-sm font-bold">{formatNumber(calc.totalBau, 2)} bau</span>
                    <span className="text-[10px] block font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {formatNumber(calc.totalBata)} bata · {formatNumber(calc.totalHa, 2)} ha
                    </span>
                  </div>
                  <div className="bento-card p-2.5">
                    <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Jumlah Tangki</span>
                    <span className="font-mono-num text-sm font-bold" style={{ color: 'var(--accent-weather)' }}>
                      {calc.totalTanks} tangki
                    </span>
                    <span className="text-[10px] block font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      ±{formatNumber(calc.totalWaterL, 0)} L air
                    </span>
                  </div>
                  <div className="bento-card p-2.5">
                    <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Total Obat Dibutuhkan</span>
                    <span className="font-mono-num text-sm font-bold" style={{ color: 'var(--accent-primary)' }}>
                      {calc.totalMl >= 1000 ? `${formatNumber(calc.totalMl / 1000, 2)} L` : `${calc.totalMl} ml/g`}
                    </span>
                    <span className="text-[10px] block font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {formatNumber(calc.mlPerTank, 1)} ml/tangki
                    </span>
                  </div>
                </div>
              </div>

              <div className="bento-inset p-3.5 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                  <span className="font-semibold">Kebutuhan Benih ({formatNumber(calc.totalBau, 2)} bau · {formatNumber(calc.totalHa, 2)} ha)</span>
                  <span className="font-mono-num text-[11px]" style={{ color: 'var(--accent-primary)' }}>
                    Pindah Tanam: {calc.seedTransplantMin}–{calc.seedTransplantMax} kg · Tabela: {calc.seedTabelaMin}–{calc.seedTabelaMax} kg
                  </span>
                </div>
                <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Standar Pantura: 25–30 kg/ha (tanam pindah / jajar legowo) atau 40–50 kg/ha (tabur benih langsung).
                </p>
              </div>

              <div className="bento-inset p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">Takaran Pupuk 3 Tahap (Indramayu · {formatNumber(calc.totalHa, 2)} ha)</span>
                  <span className="font-mono-num text-[11px]" style={{ color: 'var(--accent-sawah)' }}>
                    Total: {calc.phonskaTotal} kg NPK · {calc.ureaTotal} kg Urea
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="bento-card p-2.5">
                    <span className="text-[10px] font-semibold block" style={{ color: 'var(--accent-primary)' }}>Tahap 1 · 0–10 HST</span>
                    <span className="font-mono-num font-bold block mt-0.5">{calc.stage1Phonska} kg Phonska</span>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Injak lumpur saat lilir</span>
                  </div>
                  <div className="bento-card p-2.5">
                    <span className="text-[10px] font-semibold block" style={{ color: 'var(--accent-sawah)' }}>Tahap 2 · 21–25 HST</span>
                    <span className="font-mono-num font-bold block mt-0.5">{calc.stage2Phonska} kg NPK + {calc.stage2Urea} kg Urea</span>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Cek BWD &amp; anakan aktif</span>
                  </div>
                  <div className="bento-card p-2.5">
                    <span className="text-[10px] font-semibold block" style={{ color: 'var(--accent-weather)' }}>Tahap 3 · 35–45 HST</span>
                    <span className="font-mono-num font-bold block mt-0.5">{calc.stage3Urea} kg Urea</span>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>STOP jika BWD ≥ 4!</span>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'stock' && (
            <>
              <form onSubmit={handleAddStock} className="bento-inset p-3.5 flex flex-col gap-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Nama (cth: Urea / AmistarTop)"
                    value={stockForm.name}
                    onChange={(e) => setStockForm((f) => ({ ...f, name: e.target.value }))}
                    className="bento-card px-2.5 py-1.5 text-xs outline-none col-span-2"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    placeholder="Jumlah"
                    value={stockForm.qty}
                    onChange={(e) => setStockForm((f) => ({ ...f, qty: e.target.value }))}
                    className="bento-card px-2.5 py-1.5 text-xs font-mono-num outline-none"
                  />
                  <select
                    value={stockForm.unit}
                    onChange={(e) => setStockForm((f) => ({ ...f, unit: e.target.value }))}
                    className="bento-card px-2 py-1.5 text-xs outline-none"
                  >
                    <option value="sak">sak</option>
                    <option value="kg">kg</option>
                    <option value="botol">botol</option>
                    <option value="liter">liter</option>
                    <option value="pack">pack</option>
                  </select>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                    Peringatan menipis ≤
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={stockForm.minQty}
                      onChange={(e) => setStockForm((f) => ({ ...f, minQty: e.target.value }))}
                      className="bento-card w-14 px-1.5 py-0.5 text-xs font-mono-num text-center outline-none"
                    />
                  </label>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Stok
                  </button>
                </div>
              </form>

              <div className="flex flex-col gap-1.5">
                {stockItems.length === 0 ? (
                  <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
                    Belum ada stok pupuk/obat tercatat. Catat stok di gudang agar otomatis terpotong saat mengisi Jurnal Perawatan.
                  </p>
                ) : (
                  stockItems.map((it) => {
                    const low = Number(it.qty) <= Number(it.minQty ?? 1);
                    return (
                      <div key={it.id} className="bento-inset px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold truncate">{it.name}</span>
                            {low && (
                              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent-danger)' }}>
                                Menipis!
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                            Sisa: <strong style={{ color: low ? 'var(--accent-danger)' : 'var(--accent-sawah)' }}>{it.qty} {it.unit}</strong>
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleAdjustStock(it.id, -1)}
                            className="px-2 py-0.5 rounded border text-xs font-bold cursor-pointer"
                            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-card)' }}
                          >
                            -1
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAdjustStock(it.id, 1)}
                            className="px-2 py-0.5 rounded border text-xs font-bold cursor-pointer"
                            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-card)' }}
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteStock(it.id)}
                            className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                            style={{ color: 'var(--accent-danger)' }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}

          {tab === 'contacts' && (
            <>
              <form onSubmit={handleAddContact} className="bento-inset p-3.5 flex flex-col gap-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Nama (cth: Kang Dedi)"
                    value={contactForm.name}
                    onChange={(e) => setContactForm((f) => ({ ...f, name: e.target.value }))}
                    className="bento-card px-2.5 py-1.5 text-xs outline-none"
                  />
                  <select
                    value={contactForm.role}
                    onChange={(e) => setContactForm((f) => ({ ...f, role: e.target.value }))}
                    className="bento-card px-2 py-1.5 text-xs outline-none"
                  >
                    <option value="Combine">Combine Harvester</option>
                    <option value="Traktor">Traktor / Bajak</option>
                    <option value="Buruh Tandur">Buruh Tandur/Matun</option>
                    <option value="Kios Pupuk">Kios Pupuk / Obat</option>
                    <option value="Tengkulak/Bulog">Tengkulak / Bulog</option>
                    <option value="Pemilik Lahan">Pemilik Lahan</option>
                  </select>
                  <input
                    type="tel"
                    required
                    placeholder="No WA (0812...)"
                    value={contactForm.phone}
                    onChange={(e) => setContactForm((f) => ({ ...f, phone: e.target.value }))}
                    className="bento-card px-2.5 py-1.5 text-xs font-mono-num outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Tarif (cth: 1,6jt/bau)"
                    value={contactForm.rate}
                    onChange={(e) => setContactForm((f) => ({ ...f, rate: e.target.value }))}
                    className="bento-card px-2.5 py-1.5 text-xs outline-none"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Simpan Kontak
                  </button>
                </div>
              </form>

              <div className="flex flex-col gap-1.5">
                {contacts.length === 0 ? (
                  <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
                    Belum ada kontak operasional sawah. Tambahkan operator combine, traktor, atau kios pupuk di atas.
                  </p>
                ) : (
                  contacts.map((c) => {
                    const wa = formatWaLink(c.phone);
                    return (
                      <div key={c.id} className="bento-inset px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent-primary)' }}>
                              {c.role}
                            </span>
                            <span className="text-xs font-semibold truncate">{c.name}</span>
                          </div>
                          <p className="text-[10px] font-mono-num mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {c.phone}{c.rate ? ` · ${c.rate}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {wa && (
                            <a
                              href={wa}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                              style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                            >
                              <Phone className="w-3 h-3" />
                              WA
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteContact(c.id)}
                            className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                            style={{ color: 'var(--accent-danger)' }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}

          {tab === 'gkp' && (
            <>
              <form onSubmit={handleAddGkp} className="bento-inset p-3.5 flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  required
                  min="1000"
                  step="50"
                  placeholder="Harga GKP (Rp/kg)"
                  value={gkpForm.price}
                  onChange={(e) => setGkpForm((f) => ({ ...f, price: e.target.value }))}
                  className="bento-card w-36 px-2.5 py-1.5 text-xs font-mono-num outline-none"
                />
                <input
                  type="text"
                  placeholder="Sumber / Pembeli (cth: Tengkulak Lelea)"
                  value={gkpForm.source}
                  onChange={(e) => setGkpForm((f) => ({ ...f, source: e.target.value }))}
                  className="bento-card flex-1 min-w-[140px] px-2.5 py-1.5 text-xs outline-none"
                />
                <input
                  type="date"
                  value={gkpForm.date}
                  onChange={(e) => setGkpForm((f) => ({ ...f, date: e.target.value }))}
                  className="bento-card px-2 py-1.5 text-xs font-mono-num outline-none"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Catat
                </button>
              </form>

              <div className="flex flex-col gap-1.5">
                {gkpLogs.length === 0 ? (
                  <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
                    Belum ada catatan harga GKP pasar lokal. Bandingkan harga tengkulak vs HPP Bulog Rp6.500/kg di sini.
                  </p>
                ) : (
                  gkpLogs.map((g) => {
                    const diff = (Number(g.price) || 0) - HPP_BULOG;
                    return (
                      <div key={g.id} className="bento-inset px-3 py-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <TrendingUp className="w-3.5 h-3.5" style={{ color: diff >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)' }} />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num text-sm font-bold">{formatRupiah(g.price)}/kg</span>
                              <span
                                className="text-[10px] font-mono-num font-semibold px-1.5 py-0.5 rounded"
                                style={{
                                  backgroundColor: 'var(--bg-card)',
                                  color: diff >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)',
                                }}
                              >
                                {diff >= 0 ? `+${formatRupiah(diff)}` : formatRupiah(diff)} vs HPP
                              </span>
                            </div>
                            <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {g.source} · {g.date}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteGkp(g.id)}
                          className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                          style={{ color: 'var(--accent-danger)' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
