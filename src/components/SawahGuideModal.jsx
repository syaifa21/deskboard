import React, { useState } from 'react';
import { X, BookOpen, Droplets, Bug, ShieldAlert, Sprout } from 'lucide-react';
import { formatNumber, bataToBau, bataToM2 } from '../utils/format';

const TIMELINE = [
  {
    range: '-21 s.d. 0 HST',
    min: -30,
    max: -1,
    phase: 'Pratanam & Semai',
    awd: 'Olah tanah tergenang 2–5 cm (2–7 hari); semai macak-macak',
    pupuk: 'Pupuk kandang 2 t/ha atau kompos jerami 5 t/ha; 3–4 kg/m² di semai',
    opt: 'Pagar plastik semai 70 cm (tikus/ayam); pantau wereng & penggerek tiap 2–3 hari',
  },
  {
    range: '0–10 HST',
    min: 0,
    max: 10,
    phase: 'Tanam & Adaptasi',
    awd: 'Tanam macak-macak; genangi 2–5 cm selama 3–5 hari adaptasi',
    pupuk: 'Pupuk dasar (7–14 HST): seluruh P & K + sebagian N (atau NPK awal)',
    opt: 'Sulam bibit mati (5–7 HST); herbisida pra-tumbuh (3–5 / 7–14 HST); cegah keong mas',
  },
  {
    range: '11–35 HST',
    min: 11,
    max: 35,
    phase: 'Anakan Aktif (Vegetatif)',
    awd: 'AWD: isi ulang 3–5 cm jika pipa turun ke -15 cm (2–3 cm saat landak)',
    pupuk: 'Mulai ukur BWD umur 21–28 HST tiap 7–10 hari; tambah Urea jika skor ≤ 3',
    opt: 'Masa Kritis Gulma (15–45 HST): siangi 2–3× (landak/herbisida selektif); pantau penggerek & WBC',
  },
  {
    range: '36–55 HST',
    min: 36,
    max: 55,
    phase: 'Primordia / Bunting',
    awd: 'Hindari stres kekeringan pada fase kritis bunting',
    pupuk: 'Susulan N terakhir berdasar BWD (hingga 50 HST); lengkapi Kalium (K)',
    opt: 'Pantau HDB/kresek, blas, hawar pelepah, dan wereng batang coklat (WBC)',
  },
  {
    range: '56–90 HST',
    min: 56,
    max: 90,
    phase: 'Berbunga & Pengisian',
    awd: 'Matang susu jaga genangan 5–7 cm; 65–85 HST lanjut AWD -10 s.d. -15 cm',
    pupuk: 'Tambahan pupuk daun atau K bila diperlukan saat pengisian bulir',
    opt: 'Kendalikan walang sangit (AE: 2 ekor/m²), blas leher malai, dan tikus',
  },
  {
    range: '90–120+ HST',
    min: 91,
    max: 200,
    phase: 'Pematangan & Panen',
    awd: 'Keringkan total 10–12 hari sebelum panen agar matang seragam',
    pupuk: 'Tidak ada pemupukan',
    opt: 'Panen saat 90–100% gabah kuning keras (KA 22–25%; 30–40 hari pascabunga)',
  },
];

const BWD_SCALES = [
  { scale: 'Skala 2', color: 'Hijau Kekuningan (Pucat)', action: 'Kurang N nyata → SEGERA beri Urea susulan' },
  { scale: 'Skala 3 (Kritis)', color: 'Hijau Muda', action: 'Ambang kritis → Berikan Urea bila rata-rata 10 daun ≤ 3' },
  { scale: 'Skala 3,5', color: 'Hijau Muda–Sedang', action: 'Peralihan / Cukup → Pantau ulang 7 hari kemudian' },
  { scale: 'Skala 4', color: 'Hijau Sedang (Optimal)', action: 'Kecukupan N tercapai → TIDAK perlu tambah Urea' },
  { scale: 'Skala 5–6', color: 'Hijau Tua Pekat', action: 'Kelebihan N → HENTIKAN Urea! Waspadai rebah, blas & kresek' },
];

const OPT_MATRIX = [
  { name: 'Penggerek Batang (Sundep/Beluk)', ae: '1 kel. telur/m² atau 5–10% tunas mati', active: 'IRAC 28 (Klorantraniliprol: Virtako/Prevathon) rotasi ke IRAC 2B (Fipronil: Regent) / IRAC 14 (Dimehipo)', hayati: 'Beauveria bassiana, Metarhizium, Trichoderma; hindari N berlebih; AWD' },
  { name: 'Wereng Batang Coklat (WBC)', ae: '1 imago/tunas atau 10 nimfa/rumpun (veg); 5/rumpun (gen)', active: 'IRAC 4E (Triflumezopyrim: Pexalon) rotasi ke IRAC 9B (Pimetrozine: Plenum) / IRAC 16 (Buprofezin) — hindari IRAC 4A berulang', hayati: 'Varietas tahan (Inpari 33); Legowo; laba-laba & cocopet' },
  { name: 'Wereng Hijau & Tungro', ae: '10 dewasa / 4 ayunan jaring (atau 1 nimfa/tunas)', active: 'Virus tak bisa diobati; kendalikan vektor rotasi IRAC 16 (Buprofezin) / IRAC 4A (Imidakloprid) / IRAC 1A (MIPC)', hayati: 'Tanam serempak; varietas tahan (Tukad Petanu/Balian); cabut rumpun sakit' },
  { name: 'Walang Sangit', ae: '2 ekor/m² pada fase matang susu', active: 'Konsultasikan POPT sebelum semprot fase berbunga/pengisian (IRAC 1A/3A sore hari, hindari antesis 09:00–13:00)', hayati: 'Tanam serempak; bersihkan gulma pematang; umpan bangkai di tepi sawah' },
  { name: 'HDB / Kresek (Bakteri)', ae: 'Muncul bercak abu-abu tepi daun di daerah endemis', active: 'FRAC M01 Bakterisida Tembaga Hidroksida 77% (Nordox/Maxxcide) atau Streptomisin', hayati: 'Varietas Inpari 32 HDB; NPK berimbang (STOP Urea jika BWD ≥ 4); AWD' },
  { name: 'Blas & Hawar Pelepah', ae: 'Bercak awal daun atau fase bunting/jelang malai', active: 'FRAC 11+3 (Azoksistrobin+Difenokonazol: AmistarTop/Nativo) rotasi ke FRAC 16.1 (Trisiklazol: Beam/Filia) atau FRAC 3 (Score)', hayati: 'Cukupi Kalium (K), batasi Urea, Trichoderma sp., Legowo' },
  { name: 'Keong Mas (1–14 HST)', ae: 'Terlihat di petakan umur 1–14 HST', active: 'Moluskisida Fentin asetat 60% (Bentan/Harber) di saluran cacing', hayati: 'Air macak-macak 1–3 cm; umpan daun pepaya/talas; predator bebek' },
  { name: 'Tikus Sawah', ae: 'Lubang aktif / jejak serangan sejak olah tanah', active: 'Umpan rodentisida (Selontra) atau pengasapan lubang', hayati: 'Gropyokan serempak; Trap Barrier System (TBS); pagar plastik 70 cm' },
];

export default function SawahGuideModal({ open, onClose, totalBata, settings, activeHst }) {
  const [tab, setTab] = useState('timeline'); // 'timeline' | 'pupuk' | 'opt' | 'awd'
  if (!open) return null;

  const bataPerBau = settings.bataPerBau || 500;
  const m2PerBata = settings.m2PerBata || 14;
  const totalM2 = bataToM2(totalBata, m2PerBata);
  const totalHa = totalM2 / 10000;
  const totalBau = bataToBau(totalBata, bataPerBau);

  const scaleKg = (minHa, maxHa) => {
    const a = Math.round(minHa * totalHa);
    const b = Math.round(maxHa * totalHa);
    return minHa === maxHa ? `${formatNumber(a)} kg` : `${formatNumber(a)}–${formatNumber(b)} kg`;
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bento-card w-full max-w-4xl p-5 flex flex-col gap-4 max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4" style={{ color: 'var(--accent-sawah)' }} />
            <div>
              <h3 className="font-display text-base font-semibold">Panduan Terpadu Budidaya Padi</h3>
              <p className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                Konversi dosis otomatis ke lahan aktif: {formatNumber(totalBata)} bata ({formatNumber(totalBau, 2)} bau · {formatNumber(totalHa, 2)} ha)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'timeline', label: 'Lini Masa HST', icon: Sprout },
              { id: 'pupuk', label: 'Pupuk & BWD', icon: BookOpen },
              { id: 'opt', label: 'OPT & K3', icon: Bug },
              { id: 'awd', label: 'AWD & Legowo', icon: Droplets },
            ].map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--bg-card-elevated)' : 'var(--bg-inset)',
                    borderColor: active ? 'var(--accent-sawah)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent-sawah)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon className="w-3 h-3" />
                  {t.label}
                </button>
              );
            })}
            <button type="button" onClick={onClose} className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto slim-scroll pr-1 flex flex-col gap-3">
          {tab === 'timeline' && (
            <div className="flex flex-col gap-2">
              {TIMELINE.map((row) => {
                const isCurrent = typeof activeHst === 'number' && activeHst >= row.min && activeHst <= row.max;
                return (
                  <div
                    key={row.range}
                    className="bento-inset p-3.5 border flex flex-col gap-1.5"
                    style={{
                      borderColor: isCurrent ? 'var(--accent-sawah)' : 'var(--border-subtle)',
                      backgroundColor: isCurrent ? 'var(--glow-primary)' : 'var(--bg-inset)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">
                        {row.phase} <span className="font-mono-num opacity-75">({row.range})</span>
                      </span>
                      {isCurrent && (
                        <span className="text-[10px] font-mono-num font-bold px-2 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent-sawah)' }}>
                          Fase Aktif · {activeHst} HST
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      <div><strong style={{ color: 'var(--accent-weather)' }}>Air (AWD):</strong> {row.awd}</div>
                      <div><strong style={{ color: 'var(--accent-sawah)' }}>Pupuk:</strong> {row.pupuk}</div>
                      <div><strong style={{ color: 'var(--accent-primary)' }}>Gulma &amp; OPT:</strong> {row.opt}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'pupuk' && (
            <div className="flex flex-col gap-3">
              <div className="bento-inset p-3.5">
                <h4 className="text-xs font-semibold mb-2">
                  Skema Pemupukan Berimbang (Otomatis Dikonversi ke {formatNumber(totalBata)} bata / {formatNumber(totalHa, 2)} ha)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
                  <div className="bento-card p-3 flex flex-col gap-1">
                    <span className="font-semibold" style={{ color: 'var(--accent-sawah)' }}>Skema A: Pupuk Tunggal</span>
                    <span>• Dasar (7–14 HST): Urea {scaleKg(50, 100)}, SP-36 {scaleKg(100, 100)}, KCl {scaleKg(50, 75)}</span>
                    <span>• Susulan I (21–35 HST): Urea {scaleKg(75, 100)} (BWD)</span>
                    <span>• Susulan II (36–50 HST): Urea {scaleKg(50, 75)} (BWD)</span>
                  </div>
                  <div className="bento-card p-3 flex flex-col gap-1">
                    <span className="font-semibold" style={{ color: 'var(--accent-primary)' }}>Skema B: NPK 15-15-15 + Urea</span>
                    <span>• Dasar (7–14 HST): NPK {scaleKg(150, 200)} + Urea {scaleKg(50, 75)}</span>
                    <span>• Susulan I (21–35 HST): NPK {scaleKg(100, 100)} + Urea {scaleKg(75, 100)}</span>
                    <span>• Susulan II (36–50 HST): Urea {scaleKg(50, 75)} (BWD)</span>
                  </div>
                  <div className="bento-card p-3 flex flex-col gap-1">
                    <span className="font-semibold" style={{ color: 'var(--accent-weather)' }}>Skema C: NPK 12-12-17+2MgO</span>
                    <span>• Dasar (7–14 HST): NPK {scaleKg(150, 200)} + Urea {scaleKg(50, 75)}</span>
                    <span>• Susulan I (21–35 HST): NPK {scaleKg(100, 100)} + Urea {scaleKg(75, 100)}</span>
                    <span>• Susulan II (36–50 HST): Urea {scaleKg(50, 75)} (BWD)</span>
                  </div>
                </div>
              </div>

              <div className="bento-inset p-3.5">
                <h4 className="text-xs font-semibold mb-2">Skala Bagan Warna Daun (BWD · Ukur 21–50 HST tiap 7–10 hari)</h4>
                <div className="flex flex-col gap-1.5 text-[11px]">
                  {BWD_SCALES.map((b) => (
                    <div key={b.scale} className="bento-card px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                      <span><strong>{b.scale}</strong> — <span style={{ color: 'var(--text-muted)' }}>{b.color}</span></span>
                      <span style={{ color: 'var(--text-secondary)' }}>{b.action}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'opt' && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {OPT_MATRIX.map((o) => (
                  <div key={o.name} className="bento-inset p-3 flex flex-col gap-1 text-[11px]">
                    <span className="text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>{o.name}</span>
                    <span><strong style={{ color: 'var(--text-primary)' }}>Ambang Ekonomi:</strong> {o.ae}</span>
                    <span style={{ color: 'var(--text-secondary)' }}><strong>Bahan Aktif/Produk:</strong> {o.active}</span>
                    <span style={{ color: 'var(--text-muted)' }}><strong>Hayati/Teknis:</strong> {o.hayati}</span>
                  </div>
                ))}
              </div>
              <div className="bento-inset p-3.5 border text-[11px]" style={{ borderColor: 'var(--accent-danger)' }}>
                <div className="font-semibold flex items-center gap-1.5 mb-1" style={{ color: 'var(--accent-danger)' }}>
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Protokol K3 Wajib Semprot Pestisida
                </div>
                <p style={{ color: 'var(--text-secondary)' }}>
                  1) Pakai APD lengkap (masker respirator kimia, sarung tangan karet, bot, baju lengan panjang) · 2) Semprot berjalan mundur / searah angin · 3) Jangan makan/merokok/sentuh wajah sebelum cuci tangan · 4) Lepas baju kerja di luar rumah &amp; mandi keramas · 5) Bilas segera dengan air mengalir jika terkena kulit.
                </p>
              </div>
            </div>
          )}

          {tab === 'awd' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
              <div className="bento-inset p-3.5 flex flex-col gap-2">
                <h4 className="text-xs font-semibold" style={{ color: 'var(--accent-weather)' }}>
                  Pipa Pantau AWD (Pani Pipe Ø 5 inci, 35–40 cm)
                </h4>
                <div className="bento-card p-2.5 flex justify-between"><span>Bibir Atas Pipa</span><strong className="font-mono-num">+10 s.d. +15 cm</strong></div>
                <div className="bento-card p-2.5 flex justify-between"><span>Target Genangan Isi Ulang</span><strong className="font-mono-num">+3 s.d. +5 cm</strong></div>
                <div className="bento-card p-2.5 flex justify-between"><span>Permukaan Tanah</span><strong className="font-mono-num">0 cm</strong></div>
                <div className="bento-card p-2.5 flex justify-between border" style={{ borderColor: 'var(--accent-primary)' }}>
                  <span style={{ color: 'var(--accent-primary)' }}><strong>AMBANG ISI ULANG AIR</strong></span>
                  <strong className="font-mono-num" style={{ color: 'var(--accent-primary)' }}>-15 cm</strong>
                </div>
                <p style={{ color: 'var(--text-muted)' }}>
                  Menghemat air 15–35% &amp; menekan emisi metana 38–50%. Khusus fase matang susu jaga genangan 5–7 cm, lalu keringkan total 10–12 hari sebelum panen.
                </p>
              </div>

              <div className="bento-inset p-3.5 flex flex-col gap-2">
                <h4 className="text-xs font-semibold" style={{ color: 'var(--accent-sawah)' }}>
                  Perbandingan Pola Tanam (Populasi / Ha)
                </h4>
                <div className="bento-card p-2.5 flex justify-between"><span>Tegel 25×25 cm (Acuan)</span><strong className="font-mono-num">160.000/ha</strong></div>
                <div className="bento-card p-2.5 flex justify-between"><span>Legowo 2:1 (25×12,5×50)</span><strong className="font-mono-num">213.333 (+33%)</strong></div>
                <div className="bento-card p-2.5 flex justify-between"><span>Legowo 4:1 Tipe 1</span><strong className="font-mono-num">256.000 (+60%)</strong></div>
                <div className="bento-card p-2.5 flex justify-between"><span>Legowo 4:1 Tipe 2</span><strong className="font-mono-num">192.000 (+20%)</strong></div>
                <div className="bento-card p-2.5 flex justify-between"><span>SRI (30×30 cm, 1 bibit muda)</span><strong className="font-mono-num">111.111/ha</strong></div>
                <p style={{ color: 'var(--text-muted)' }}>
                  Hindari Tegel rapat 20×20 cm (lembab, rawan WBC &amp; blas). Legowo 2:1 paling seimbang untuk gabah bernas &amp; akses semprot/landak.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
