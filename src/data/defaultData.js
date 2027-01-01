import { getOffsetIsoDate, getCurrentMonthKey } from '../utils/format';

export const SAWAH_CATEGORIES = [
  { id: 'bibit', label: 'Bibit / Benih' },
  { id: 'pupuk', label: 'Pupuk' },
  { id: 'obat', label: 'Obat / Pestisida' },
  { id: 'upah', label: 'Upah / Tandur / Matun' },
  { id: 'drone', label: 'Jasa Semprot / Drone' },
  { id: 'traktor', label: 'Traktor / Olah Lahan' },
  { id: 'irigasi', label: 'Irigasi / Pompa' },
  { id: 'panen', label: 'Panen / Combine / Bawon' },
  { id: 'lainnya', label: 'Lainnya / Custom' },
];

export const FINANCE_POTS = [
  { id: 'operasional', label: 'Operasional', color: 'sky' },
  { id: 'sawah', label: 'Dana Sawah', color: 'emerald' },
  { id: 'tabungan', label: 'Tabungan', color: 'amber' },
  { id: 'darurat', label: 'Darurat', color: 'violet' },
];

export const OLED_COLOR_PRESETS = [
  { id: 'amber', name: 'Amber Hangat', hex: '#f59e0b' },
  { id: 'crimson', name: 'Merah Malam', hex: '#ef4444' },
  { id: 'emerald', name: 'Emerald', hex: '#10b981' },
  { id: 'cyan', name: 'Cyan Neon', hex: '#38bdf8' },
  { id: 'violet', name: 'Violet', hex: '#a78bfa' },
  { id: 'mono', name: 'Putih Redup', hex: '#e4e4e7' },
];

export const DEFAULT_WEATHER_LOCATIONS = [
  {
    id: 'loc-1',
    name: 'Kuningan',
    role: 'Meja Kerja',
    lat: -6.9766,
    lon: 108.4831,
  },
  {
    id: 'loc-2',
    name: 'Indramayu',
    role: 'Area Sawah',
    lat: -6.3276,
    lon: 108.3249,
  },
];

export const DEFAULT_SETTINGS = {
  themeMode: 'dark', // 'dark' | 'light'
  wakeLockPreferred: true,
  clock24h: true,
  showSeconds: true,
  idleStandbyMinutes: 3, // 0 = mati
  prayerChimeEnabled: false,
  bataPerBau: 500, // 1 bau = 500 bata (standar Kuningan/Indramayu)
  m2PerBata: 14, // 1 bata = 14 m² -> 1 bau = 7.000 m²
  weatherLocations: DEFAULT_WEATHER_LOCATIONS,
  musicPresets: [],
};

export function createInitialSawahData() {
  const defaultSeasonId = 'mt-2026-1';
  return {
    activeSeasonId: defaultSeasonId,
    seasons: [
      {
        id: defaultSeasonId,
        name: 'MT 1 2026 (Rendeng)',
        startDate: getOffsetIsoDate(44),
        note: 'Musim tanam aktif saat ini',
      },
    ],
    plots: [
      {
        id: 'plot-milik-1',
        name: 'Blok Kidul (Utama)',
        lokasi: 'Indramayu',
        ownership: 'milik',
        luasBata: 500, // 1,00 bau
        varietas: 'Inpari 32',
        tanggalTanam: getOffsetIsoDate(41),
        targetPanenHST: 112,
        sewaAmount: 0,
        sewaPeriode: 'musim',
        musimPerTahun: 2,
        simTonPerBau: 5.6,
        simHargaGKP: 6600,
      },
      {
        id: 'plot-sewa-1',
        name: 'Blok Lor (Sewa)',
        lokasi: 'Indramayu',
        ownership: 'sewa',
        luasBata: 350, // 0,70 bau
        varietas: 'Ciherang',
        tanggalTanam: getOffsetIsoDate(26),
        targetPanenHST: 110,
        sewaAmount: 14000000, // Rp 14 jt / tahun (2 musim -> Rp 7 jt / musim)
        sewaPeriode: 'tahun',
        musimPerTahun: 2,
        simTonPerBau: 5.2,
        simHargaGKP: 6600,
      },
    ],
    expenses: [
      {
        id: 'exp-1',
        seasonId: defaultSeasonId,
        plotId: 'plot-milik-1',
        category: 'traktor',
        note: 'Bajak & garu 1 bau',
        amount: 1450000,
        date: getOffsetIsoDate(44),
      },
      {
        id: 'exp-2',
        seasonId: defaultSeasonId,
        plotId: 'plot-milik-1',
        category: 'bibit',
        note: 'Benih Inpari 32 (25 kg) + semai',
        amount: 550000,
        date: getOffsetIsoDate(42),
      },
      {
        id: 'exp-3',
        seasonId: defaultSeasonId,
        plotId: 'plot-milik-1',
        category: 'upah',
        note: 'Tanam (tandur) & cabut benih',
        amount: 1350000,
        date: getOffsetIsoDate(41),
      },
      {
        id: 'exp-4',
        seasonId: defaultSeasonId,
        plotId: 'plot-milik-1',
        category: 'pupuk',
        note: 'Urea + Phonska tahap I & II',
        amount: 1850000,
        date: getOffsetIsoDate(18),
      },
      {
        id: 'exp-5',
        seasonId: defaultSeasonId,
        plotId: 'plot-milik-1',
        category: 'obat',
        note: 'Fungisida & insektisida wereng',
        amount: 720000,
        date: getOffsetIsoDate(9),
      },
      {
        id: 'exp-6',
        seasonId: defaultSeasonId,
        plotId: 'plot-sewa-1',
        category: 'traktor',
        note: 'Olah lahan traktor 350 bata',
        amount: 1050000,
        date: getOffsetIsoDate(29),
      },
      {
        id: 'exp-7',
        seasonId: defaultSeasonId,
        plotId: 'plot-sewa-1',
        category: 'bibit',
        note: 'Benih Ciherang 20 kg',
        amount: 420000,
        date: getOffsetIsoDate(27),
      },
      {
        id: 'exp-8',
        seasonId: defaultSeasonId,
        plotId: 'plot-sewa-1',
        category: 'upah',
        note: 'Upah tanam & matun awal',
        amount: 980000,
        date: getOffsetIsoDate(25),
      },
      {
        id: 'exp-9',
        seasonId: defaultSeasonId,
        plotId: 'plot-sewa-1',
        category: 'pupuk',
        note: 'Pupuk dasar NPK & Urea',
        amount: 1120000,
        date: getOffsetIsoDate(12),
      },
    ],
    harvests: [],
    logs: [],
    kasbon: [],
  };
}

export function createInitialFinanceData() {
  const monthKey = getCurrentMonthKey();
  return [
    {
      id: 'fin-1',
      type: 'income',
      pot: 'operasional',
      note: 'Pemasukan Bulanan Utama',
      amount: 12500000,
      date: `${monthKey}-01`,
    },
    {
      id: 'fin-2',
      type: 'income',
      pot: 'tabungan',
      note: 'Alokasi Tabungan & Proyek',
      amount: 4500000,
      date: `${monthKey}-02`,
    },
    {
      id: 'fin-3',
      type: 'income',
      pot: 'sawah',
      note: 'Kas Cadangan Operasional Sawah',
      amount: 6000000,
      date: `${monthKey}-02`,
    },
    {
      id: 'fin-4',
      type: 'income',
      pot: 'darurat',
      note: 'Top-up Dana Darurat',
      amount: 2000000,
      date: `${monthKey}-02`,
    },
    {
      id: 'fin-5',
      type: 'expense',
      pot: 'operasional',
      note: 'Listrik, Internet & Kebutuhan Rumah',
      amount: 2450000,
      date: `${monthKey}-03`,
    },
    {
      id: 'fin-6',
      type: 'expense',
      pot: 'sawah',
      note: 'Belanja Pupuk & Obat Semprot',
      amount: 1840000,
      date: `${monthKey}-03`,
    },
  ];
}

export function createInitialGoalsData() {
  return [
    {
      id: 'goal-1',
      title: 'Dana Cadangan Musim Tanam',
      category: 'Finansial',
      current: 16500000,
      target: 25000000,
      step: 500000,
      unit: 'Rp',
      isCurrency: true,
    },
    {
      id: 'goal-2',
      title: 'Target Tabungan 2026',
      category: 'Finansial',
      current: 42000000,
      target: 60000000,
      step: 1000000,
      unit: 'Rp',
      isCurrency: true,
    },
    {
      id: 'goal-3',
      title: 'Deploy Deskboard v2 (VPS + Docker)',
      category: 'Proyek',
      current: 2,
      target: 5,
      step: 1,
      unit: 'tahap',
      isCurrency: false,
    },
    {
      id: 'goal-4',
      title: 'Jalan Pagi / Olahraga Bulan Ini',
      category: 'Habit',
      current: 14,
      target: 20,
      step: 1,
      unit: 'hari',
      isCurrency: false,
    },
  ];
}

export function createInitialPlannerData() {
  return {
    events: [
      {
        id: 'evt-1',
        title: 'Cek pengairan & pemupukan Blok Kidul',
        date: getOffsetIsoDate(-2),
        time: '07:00',
        category: 'sawah',
        note: 'Bawa sampel daun & cek hama wereng',
      },
      {
        id: 'evt-2',
        title: 'Review arus kas & target bulanan',
        date: getOffsetIsoDate(-5),
        time: '20:00',
        category: 'kerja',
        note: 'Rekap pos operasional & dana sawah',
      },
    ],
    todos: [
      {
        id: 'todo-1',
        title: 'Beli tambahan pupuk NPK & KCl',
        done: false,
        priority: 'high',
        dueDate: getOffsetIsoDate(-1),
      },
      {
        id: 'todo-2',
        title: 'Pasang tablet Deskboard di stand meja',
        done: false,
        priority: 'normal',
        dueDate: getOffsetIsoDate(0),
      },
      {
        id: 'todo-3',
        title: 'Cek prakiraan hujan Indramayu pagi ini',
        done: true,
        priority: 'normal',
        dueDate: getOffsetIsoDate(0),
      },
    ],
    memos: [
      {
        id: 'memo-1',
        title: 'Catatan Sawah & Meja',
        content: 'Prioritaskan cek kadar air sebelum panen. Harga GKP target jual minimal Rp 6.600/kg.',
        pinned: true,
      },
      {
        id: 'memo-2',
        title: 'Ide Upgrade Berikutnya',
        content: 'Tambahkan notifikasi Telegram harian untuk jadwal pemupukan HST & cuaca hujan Indramayu.',
        pinned: false,
      },
    ],
  };
}

