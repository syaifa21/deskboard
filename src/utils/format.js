export function formatRupiah(amount) {
  const num = Number(amount) || 0;
  const abs = Math.round(Math.abs(num));
  const sign = num < 0 ? '-' : '';
  return `${sign}Rp${abs.toLocaleString('id-ID')}`;
}

export function formatNumber(value, decimals = 0) {
  const num = Number(value) || 0;
  return num.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatIndonesianDate(date) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatShortDate(isoDate) {
  if (!isoDate) return '-';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function getOffsetIsoDate(daysAgo) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function calculateHST(tanggalTanam) {
  if (!tanggalTanam) return 0;
  const start = new Date(`${tanggalTanam}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffMs = today.getTime() - start.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export function getPlotHst(plot) {
  if (!plot) return 0;
  if (plot.stageOverride === 'pra-tanam') return -1;
  return calculateHST(plot.tanggalTanam);
}

export function formatHstLabel(hst) {
  if (hst < 0) return 'Pra-Tanam';
  return `${hst} HST`;
}

export function getEstimatedHarvestDate(tanggalTanam, targetPanenHST = 110) {
  if (!tanggalTanam) return null;
  const start = new Date(`${tanggalTanam}T00:00:00`);
  start.setDate(start.getDate() + Number(targetPanenHST || 110));
  return start;
}

export function getRicePhaseInfo(hst, targetPanenHST = 115) {
  if (hst < 0) {
    const daysToPlant = Math.abs(hst);
    return {
      phase: 'Pra-Tanam (Olah Lahan)',
      reminder: 'Bajak/lumpur rata, perbaiki pematang, siapkan persemaian & bersihkan gulma/keong',
      nextMilestone: hst === -1 ? 'Mode Pra-Tanam aktif (ubah ke Otomatis saat sudah tanam)' : `Rencana tanam dalam ${daysToPlant} hari lagi`,
      urgency: hst >= -3 && hst < -1 ? 'action' : 'normal',
      stageIndex: -1,
    };
  }
  if (hst <= 10) {
    return {
      phase: 'Tanam & Adaptasi',
      reminder:
        hst >= 7
          ? 'Pupuk dasar (7–14 HST): seluruh P & K + sebagian N; genangi 2–5 cm; cegah keong mas'
          : 'Sulam bibit mati (5–7 HST); herbisida pra-tumbuh (3–5 HST); jaga air 2–5 cm',
      nextMilestone: hst < 7 ? `Pupuk dasar mulai 7 HST` : `Mulai AWD & Masa Kritis Gulma di 11–15 HST`,
      urgency: hst >= 5 ? 'action' : 'normal',
      stageIndex: 0,
    };
  }
  if (hst <= 35) {
    return {
      phase: 'Anakan Aktif (Vegetatif)',
      reminder:
        hst >= 21
          ? 'Ukur BWD tiap 7–10 hari (tambah Urea jika skor ≤ 3); AWD isi ulang di -15 cm; siangi gulma'
          : 'Masa Kritis Gulma (15–45 HST): siangi landak/herbisida selektif; jalankan AWD (-15 cm)',
      nextMilestone: hst < 21 ? `Mulai ukur BWD di 21 HST` : `Susulan N terakhir & Primordia di 36 HST`,
      urgency: hst >= 15 && hst <= 30 ? 'action' : 'normal',
      stageIndex: 1,
    };
  }
  if (hst <= 55) {
    return {
      phase: 'Primordia / Bunting',
      reminder:
        hst <= 50
          ? 'Susulan N terakhir berdasar BWD (s.d. 50 HST) + lengkapi K; hindari stres kekeringan; pantau HDB/blas/WBC'
          : 'Fase kritis bunting: jangan sampai lahan kering; pantau blas leher & wereng coklat',
      nextMilestone: `Fase berbunga & pengisian bulir di 56 HST`,
      urgency: hst <= 50 ? 'action' : 'normal',
      stageIndex: 2,
    };
  }
  if (hst <= 90) {
    return {
      phase: 'Berbunga & Pengisian',
      reminder:
        hst <= 65
          ? 'Matang susu: jaga genangan 5–7 cm; kendalikan walang sangit (AE: 2 ekor/m²) & blas leher'
          : 'Lanjut AWD batas -10 s.d. -15 cm (65–85 HST); pupuk daun/K bila perlu; waspadai tikus',
      nextMilestone: `Keringkan total 10–12 hari sebelum panen`,
      urgency: 'normal',
      stageIndex: 3,
    };
  }
  if (hst < targetPanenHST - 5) {
    return {
      phase: 'Pematangan Bulir',
      reminder: 'Keringkan petakan total 10–12 hari sebelum panen; tidak ada pemupukan',
      nextMilestone: `Siap panen ~${Math.max(0, targetPanenHST - hst)} hari lagi`,
      urgency: 'normal',
      stageIndex: 4,
    };
  }
  return {
    phase: 'Siap Panen',
    reminder: 'Panen saat 90–100% gabah kuning keras (KA 22–25%; 30–40 hari pascabunga)',
    nextMilestone: hst >= targetPanenHST ? 'Sudah masuk jadwal panen' : `H-${targetPanenHST - hst} menuju target panen`,
    urgency: 'harvest',
    stageIndex: 5,
  };
}

export function gkpToGkg(gkpKg, kaGkp = 24, kaGkg = 14) {
  const w = Number(gkpKg) || 0;
  const denom = Math.max(1, 100 - Number(kaGkg));
  return w * ((100 - Number(kaGkp)) / denom);
}

export function bataToBau(bata, bataPerBau = 500) {
  return (Number(bata) || 0) / (Number(bataPerBau) || 500);
}

export function bataToM2(bata, m2PerBata = 14) {
  return (Number(bata) || 0) * (Number(m2PerBata) || 14);
}

export function getPlotSeasonRent(plot) {
  if (!plot || plot.ownership !== 'sewa') return 0;
  const amount = Number(plot.sewaAmount) || 0;
  if (plot.sewaPeriode === 'tahun') {
    const seasons = Math.max(1, Number(plot.musimPerTahun) || 2);
    return amount / seasons;
  }
  return amount;
}

export function getCurrentMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}


/**
 * Checklist SOP Harian Sawah otomatis sesuai HST (Panduan Indramayu / Lelea).
 */
export function getHstSopChecklist(hst) {
  const d = Number(hst) || 0;
  if (d < 0) {
    return [
      { id: 'sop-olah-tanah', type: 'pantau', title: 'Olah tanah / Traktor (singkal & rotari)', detail: 'Ratakan lumpur & benamkan jerami sisa musim lalu' },
      { id: 'sop-pematang', type: 'air', title: 'Perbaiki pematang & saluran air', detail: 'Tambal bocoran & bersihkan parit keliling petak' },
      { id: 'sop-semai', type: 'pantau', title: 'Persiapan benih & persemaian', detail: 'Seleksi air garam, rendam 24 jam, peram 48 jam' },
      { id: 'sop-keong-tikus', type: 'semprot', title: 'Cek keong mas, tikus & gulma awal', detail: 'Bersihkan jerami/sarang tikus & pasang umpan' },
    ];
  }
  if (d <= 10) {
    return [
      { id: 'sop-air-awal', type: 'air', title: 'Jaga air macak-macak 1–3 cm', detail: 'Cegah keong mas & stres pindah tanam' },
      { id: 'sop-sulam', type: 'pantau', title: 'Sulam bibit mati (5–7 HST)', detail: 'Pastikan populasi rumpun rapat seragam' },
      { id: 'sop-pupuk-1', type: 'pupuk', title: 'Pupuk Dasar (7–10 HST)', detail: '100–150 kg NPK Phonska/bau, injak lumpur' },
      { id: 'sop-herbi', type: 'semprot', title: 'Herbisida selektif (7–12 HST)', detail: 'Penoksulam/Metsulfuron/Lindomin cegah gulma' },
    ];
  }
  if (d <= 20) {
    return [
      { id: 'sop-matun-1', type: 'pantau', title: 'Ngarambet / Garuk Landak (15–20 HST)', detail: 'Aerasi akar & putus lumut permukaan' },
      { id: 'sop-sundep', type: 'semprot', title: 'Preventif Penggerek Batang (Sundep)', detail: 'Klorantraniliprol (Virtako/Prevathon) pagi/sore' },
      { id: 'sop-awd-start', type: 'air', title: 'Mulai siklus AWD (pipa -15 cm)', detail: 'Keringkan berkala, genangi 3–5 cm saat air -15 cm' },
    ];
  }
  if (d <= 35) {
    return [
      { id: 'sop-bwd-1', type: 'pantau', title: 'Cek Bagan Warna Daun (BWD 10 rumpun)', detail: 'Skor < 4 tambah Urea; ≥ 4 STOP Urea' },
      { id: 'sop-pupuk-2', type: 'pupuk', title: 'Pupuk Susulan I (21–25 HST)', detail: '50–100 kg Phonska + 50 kg Urea/bau' },
      { id: 'sop-awd-veg', type: 'air', title: 'Lanjutkan irigasi AWD (-15 cm)', detail: 'Kuatkan akar & hemat air 15–40%' },
    ];
  }
  if (d <= 55) {
    return [
      { id: 'sop-pupuk-3', type: 'pupuk', title: 'Pupuk Susulan II / Primordia (35–45 HST)', detail: '50 kg Urea (cek BWD dulu!) + KCl penguat batang' },
      { id: 'sop-blast', type: 'semprot', title: 'Fungisida Preventif Blast & Kresek', detail: 'Azoxystrobin + Difenoconazole (AmistarTop/Envoy)' },
      { id: 'sop-beluk', type: 'semprot', title: 'Antisipasi Beluk & WBC (45–55 HST)', detail: 'Pexalon/Plenum + Prevathon arah pangkal batang' },
      { id: 'sop-air-gen', type: 'air', title: 'Stop AWD — Genangi 2–5 cm kontinu', detail: 'Wajib cukup air saat fase bunting/primordia' },
    ];
  }
  if (d <= 70) {
    return [
      { id: 'sop-pantang', type: 'pantau', title: 'PANTANGAN: Jangan semprot 09:00–13:00', detail: 'Fase antesis/nyiram — cegah polen gugur & hampa' },
      { id: 'sop-foliar-65', type: 'semprot', title: 'Foliar & ZPT GA3 pasca penyerbukan (65 HST)', detail: 'Gandasil B + AmistarTop + Gibgro (sore hari)' },
      { id: 'sop-air-isi', type: 'air', title: 'Pertahankan air 2–5 cm saat pengisian', detail: 'Cegah gabah hampa saat malai keluar serempak' },
    ];
  }
  if (d <= 90) {
    return [
      { id: 'sop-walang', type: 'semprot', title: 'Pantau & Kendalikan Walang Sangit (75 HST)', detail: 'Beauveria bassiana / kontak pagi/senja saat masak susu' },
      { id: 'sop-tikus', type: 'pantau', title: 'Sanitasi galengan & pantau tikus/burung', detail: 'Pasang jaring/penghalau saat bulir menguning' },
      { id: 'sop-kering-bertahap', type: 'air', title: 'Kurangi air bertahap (intermittent)', detail: 'Dorong translokasi pati & kalium ke malai' },
    ];
  }
  return [
    { id: 'sop-kering-total', type: 'air', title: 'Keringkan lahan total (10–15 hari pra-panen)', detail: 'Keraskan tanah liat agar Combine tidak amblas' },
    { id: 'sop-cek-masak', type: 'pantau', title: 'Cek kematangan 90–95% kuning keemasan', detail: 'Target kadar air GKP 22–25%' },
    { id: 'sop-combine', type: 'pantau', title: 'Booking Combine Harvester & armada angkut', detail: 'Tekan susut gabah hingga 300 kg/ha' },
  ];
}

/**
 * Evaluasi jendela semprot ideal berdasarkan cuaca live Area Sawah & aturan stomata.
 * Jendela ideal: 05:00-09:15 & 15:15-17:45 WIB, suhu <= 31°C, peluang hujan < 50%, angin < 15 km/j.
 */
export function getSprayWindowStatus(sawahLoc, now = new Date()) {
  const hour = now.getHours() + now.getMinutes() / 60;
  const temp = typeof sawahLoc?.temp === 'number' ? sawahLoc.temp : null;
  const rain = typeof sawahLoc?.rainChance === 'number' ? sawahLoc.rainChance : null;
  const wind = typeof sawahLoc?.windSpeed === 'number' ? sawahLoc.windSpeed : null;
  const humidity = typeof sawahLoc?.humidity === 'number' ? sawahLoc.humidity : null;
  const fungusNote =
    humidity !== null && humidity >= 88
      ? ` · Kelembapan ${humidity}% tinggi (waspada Blas/Kresek).`
      : '';

  if (rain !== null && rain >= 50) {
    return {
      status: 'avoid',
      label: `Tunda Semprot · Hujan ${rain}%`,
      shortLabel: `Tunda (${rain}% hujan)`,
      detail: `Peluang hujan tinggi, pestisida berisiko tercuci sebelum terserap.${fungusNote}`,
    };
  }
  if (wind !== null && wind >= 15) {
    return {
      status: 'avoid',
      label: `Tunda Semprot · Angin ${wind} km/j`,
      shortLabel: `Angin ${wind} km/j`,
      detail: `Kecepatan angin ≥15 km/j menyebabkan drift tinggi (butiran semprot melayang).${fungusNote}`,
    };
  }
  if (temp !== null && temp > 31) {
    return {
      status: 'avoid',
      label: `Terik ${temp}°C · Tunggu Sore`,
      shortLabel: `Terik ${temp}°C`,
      detail: `Stomata menutup & cairan cepat menguap di atas 31°C. Tunggu 15:30 WIB.${fungusNote}`,
    };
  }
  const inMorning = hour >= 5 && hour <= 9.25;
  const inAfternoon = hour >= 15.25 && hour <= 17.75;
  if (inMorning || inAfternoon) {
    if (wind !== null && wind >= 12) {
      return {
        status: 'caution',
        label: `Waspada Angin ${wind} km/j`,
        shortLabel: `Angin ${wind} km/j`,
        detail: `Jam stomata pas, tapi angin agak kencang — rendahkan nozel agar minim drift.${fungusNote}`,
      };
    }
    if (rain !== null && rain >= 35) {
      return {
        status: 'caution',
        label: `Waspada Hujan ${rain}%`,
        shortLabel: `Waspada (${rain}%)`,
        detail: `Jam stomata pas, tapi pantau awan hujan sebelum menyemprot.${fungusNote}`,
      };
    }
    return {
      status: 'safe',
      label: 'Aman Semprot (Stomata Terbuka)',
      shortLabel: 'Aman Semprot',
      detail: `Jendela ideal (${inMorning ? 'Pagi' : 'Sore'})${temp !== null ? ` · ${temp}°C` : ''}${wind !== null ? ` · Angin ${wind} km/j` : ''}.${fungusNote}`,
    };
  }
  if (hour > 9.25 && hour < 15.25) {
    return {
      status: 'caution',
      label: 'Tunggu Sore 15:30 WIB',
      shortLabel: 'Tunggu 15:30',
      detail: `Hindari semprot terik siang (09:00–15:30), apalagi saat fase antesis/berbunga.${fungusNote}`,
    };
  }
  return {
    status: 'caution',
    label: 'Jadwal Besok 05:30–09:00',
    shortLabel: 'Pagi 05:30',
    detail: `Jendela stomata berikutnya besok pagi fajar hingga pukul 09:00 WIB.${fungusNote}`,
  };
}

/**
 * Preset varietas populer Pantura / Kabupaten Indramayu beserta umur panen (HST) standar.
 */
export const PANTURA_VARIETIES = [
  { name: 'Inpari 32 HDB', hst: 112, note: 'Tahan HDB/Kresek, populer Indramayu' },
  { name: 'Inpari 33', hst: 107, note: 'Tahan WBC biotipe 1–3, umur genjah' },
  { name: 'Inpari 49 Jembar', hst: 112, note: 'Potensi hasil tinggi, nasi pulen' },
  { name: 'Ciherang', hst: 115, note: 'Varietas klasik Pantura, pasar luas' },
  { name: 'Mekongga', hst: 116, note: 'Batang kokoh, rendemen beras baik' },
  { name: 'Gredel', hst: 110, note: 'Favorit lokal Indramayu, malai panjang' },
  { name: 'Bojeng 03', hst: 105, note: 'Umur pendek, cocok musim Sadon' },
  { name: 'IF16', hst: 110, note: 'Anakan produktif banyak' },
];

/**
 * Deteksi golongan bahan aktif IRAC (Insektisida) & FRAC (Fungisida) untuk mencegah resistensi OPT.
 */
const MOA_RULES = [
  { rx: /(virtako|prevathon|klorantraniliprol|chlorantraniliprole|ferterra|incidio)/i, code: 'IRAC 28', group: 'Diamida', kind: 'Insektisida', rotate: 'Rotasi ke IRAC 2B (Fipronil) atau IRAC 14 (Dimehipo/Bensultap).' },
  { rx: /(pexalon|triflumezopyrim)/i, code: 'IRAC 4E', group: 'Mesoionik (WBC)', kind: 'Insektisida', rotate: 'Rotasi ke IRAC 9B (Pimetrozine/Plenum) atau IRAC 16 (Buprofezin).' },
  { rx: /(plenum|pimetrozine|pymetrozine)/i, code: 'IRAC 9B', group: 'Modulator Organ Kordotonal', kind: 'Insektisida', rotate: 'Rotasi ke IRAC 4E (Pexalon) atau IRAC 4A (Dinotefuran).' },
  { rx: /(oshin|dinotefuran|actara|tiametoksam|thiamethoxam|confidor|imidakloprid|imidacloprid|klotianidin)/i, code: 'IRAC 4A', group: 'Neonikotinoid', kind: 'Insektisida', rotate: 'Rotasi ke IRAC 9B (Plenum) atau IRAC 4E (Pexalon) — hindari 4A berulang!' },
  { rx: /(applaud|buprofezin)/i, code: 'IRAC 16', group: 'Penghambat Kitin (Nimfa WBC)', kind: 'Insektisida', rotate: 'Rotasi ke IRAC 9B (Plenum) atau IRAC 4E (Pexalon).' },
  { rx: /(regent|fipronil)/i, code: 'IRAC 2B', group: 'Fenilpirazol', kind: 'Insektisida', rotate: 'Rotasi ke IRAC 28 (Prevathon/Virtako) atau IRAC 14 (Dimehipo).' },
  { rx: /(spontan|dimehipo|bensultap|manuver)/i, code: 'IRAC 14', group: 'Nereistoksin', kind: 'Insektisida', rotate: 'Rotasi ke IRAC 28 (Klorantraniliprol) atau IRAC 2B (Fipronil).' },
  { rx: /(furadan|karbofuran|mipc|bassa|bpmc|fenobukarb)/i, code: 'IRAC 1A', group: 'Karbamat', kind: 'Insektisida', rotate: 'Rotasi ke IRAC 9B / 4E; hati-hati terhadap musuh alami.' },
  { rx: /(amistartop|amistar|azoxystrobin|azoksistrobin|trifloksistrobin|nativo)/i, code: 'FRAC 11', group: 'QoI / Strobilurin', kind: 'Fungisida', rotate: 'Maks 2x/musim! Rotasi ke FRAC 3 (Difenokonazol/Score) atau FRAC 16.1 (Trisiklazol).' },
  { rx: /(score|difenokonazol|difenoconazole|tilt|propikonazol|folicur|tebukonazol|envoy)/i, code: 'FRAC 3', group: 'DMI / Triazol', kind: 'Fungisida', rotate: 'Rotasi ke FRAC 11 (Azoksistrobin) atau FRAC 16.1 (Trisiklazol/Filia).' },
  { rx: /(beam|filia|trisiklazol|tricyclazole|fujiwan|isoprotiolan)/i, code: 'FRAC 16.1', group: 'MBI-R (Spesialis Blas)', kind: 'Fungisida', rotate: 'Rotasi ke FRAC 11+3 (AmistarTop) atau FRAC 3 (Propikonazol).' },
  { rx: /(nordox|kocide|tembaga|kuproksat|bakterisida|streptomisin|agrept|kuproxat)/i, code: 'FRAC M01', group: 'Bakterisida Tembaga/Antibiotik', kind: 'Bakterisida', rotate: 'Kombinasikan dengan pengeringan AWD & kurangi Nitrogen (Urea).' },
];

export function detectPesticideModeOfAction(productText) {
  const s = String(productText || '').trim();
  if (!s) return null;
  for (const rule of MOA_RULES) {
    if (rule.rx.test(s)) return rule;
  }
  return null;
}


/**
 * Unduh file CSV yang langsung rapi dibuka di Microsoft Excel / Google Sheets (UTF-8 BOM).
 */
export function downloadCsv(filename, headers, rows) {
  const escapeCell = (val) => {
    const s = String(val ?? '');
    if (/[",\n\r;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
