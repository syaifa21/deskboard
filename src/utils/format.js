export function formatRupiah(amount, compact = false) {
  const num = Number(amount) || 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';

  if (compact) {
    if (abs >= 1_000_000_000) {
      return `${sign}Rp ${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
    }
    if (abs >= 1_000_000) {
      return `${sign}Rp ${(abs / 1_000_000).toFixed(2).replace(/\.00$/, '').replace('.', ',')} jt`;
    }
    if (abs >= 1_000) {
      return `${sign}Rp ${Math.round(abs / 1_000).toLocaleString('id-ID')} rb`;
    }
  }

  return `${sign}Rp ${Math.round(abs).toLocaleString('id-ID')}`;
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
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function getEstimatedHarvestDate(tanggalTanam, targetPanenHST = 110) {
  if (!tanggalTanam) return null;
  const start = new Date(`${tanggalTanam}T00:00:00`);
  start.setDate(start.getDate() + Number(targetPanenHST || 110));
  return start;
}

export function getRicePhaseInfo(hst, targetPanenHST = 110) {
  if (hst <= 14) {
    return {
      phase: 'Vegetatif Awal',
      reminder: hst >= 7 ? 'Jadwal Pemupukan I (Dasar) & penyulaman bibit' : 'Pantau adaptasi bibit & ketinggian air macak-macak',
      nextMilestone: hst < 7 ? `Pemupukan I dalam ${7 - hst} hari` : `Penyiangan & Pupuk II di 21 HST`,
      urgency: hst >= 7 ? 'action' : 'normal',
      stageIndex: 0,
    };
  }
  if (hst <= 34) {
    return {
      phase: 'Anakan Aktif',
      reminder: hst >= 21 && hst <= 30 ? 'Waktunya Pemupukan II & penyiangan gulma' : 'Jaga pengairan bergilir & pantau hama penggerek',
      nextMilestone: hst < 21 ? `Pemupukan II dalam ${21 - hst} hari` : `Pupuk III / Primordia di 35 HST`,
      urgency: hst >= 21 && hst <= 30 ? 'action' : 'normal',
      stageIndex: 1,
    };
  }
  if (hst <= 54) {
    return {
      phase: 'Primordia & Anakan Maks',
      reminder: hst <= 45 ? 'Fase krusial: Pemupukan III (KCl/NPK) & cek wereng/blas' : 'Persiapan bunting, jaga kecukupan air',
      nextMilestone: `Fase bunting mulai di 55 HST`,
      urgency: hst <= 45 ? 'action' : 'normal',
      stageIndex: 2,
    };
  }
  if (hst <= 79) {
    return {
      phase: 'Bunting & Pembungaan',
      reminder: 'Jangan sampai lahan kering; pantau walang sangit & burung',
      nextMilestone: `Pengisian & pemasakan bulir di 80 HST`,
      urgency: 'normal',
      stageIndex: 3,
    };
  }
  if (hst < targetPanenHST - 7) {
    return {
      phase: 'Pemasakan Bulir',
      reminder: 'Mulai keringkan petakan bertahap 10–14 hari sebelum panen',
      nextMilestone: `Siap panen ~${Math.max(0, targetPanenHST - hst)} hari lagi`,
      urgency: 'normal',
      stageIndex: 4,
    };
  }
  return {
    phase: 'Siap Panen',
    reminder: 'Cek kematangan gabah (>85% menguning) & koordinasi tebas/combine',
    nextMilestone: hst >= targetPanenHST ? 'Sudah masuk jadwal panen' : `H-${targetPanenHST - hst} menuju target panen`,
    urgency: 'harvest',
    stageIndex: 5,
  };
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
