import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Sparkles,
  RefreshCw,
  Send,
  X,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Loader2,
  AlertCircle,
  BookOpen,
  Upload,
  FileText,
  Trash2,
  CheckCircle2,
  Plus,
  Lock,
  Cpu,
  Camera,
  Users,
  Wallet,
  Sprout,
  ShieldCheck,
  Globe,
} from 'lucide-react';
import {
  calculateHST,
  getPlotHst,
  getRicePhaseInfo,
  bataToBau,
  getPlotSeasonRent,
  getCurrentMonthKey,
  getOffsetIsoDate,
  formatRupiah,
} from '../utils/format';

const GEMINI_API_URL = './api/gemini.php';
const KNOWLEDGE_API_URL = './api/knowledge.php';
const LOCAL_CACHE_KEY = 'deskboard_v1_ai_briefing';
const LOCAL_MODEL_KEY = 'deskboard_v1_ai_locked_model';
const LOCAL_ROLE_KEY = 'deskboard_v1_ai_active_role';
const LOCAL_CHAT_KEY = 'deskboard_v1_ai_chat_by_role';

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

async function compressToDataUrl(file, maxDim = 960, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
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
      canvas.getContext('2d').drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('File foto tidak valid.'));
    };
    img.src = url;
  });
}

function renderInlineMd(str) {
  const clean = String(str || '');
  const parts = clean.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold" style={{ color: 'var(--text-primary)' }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded text-[11px] font-mono-num"
          style={{ backgroundColor: 'var(--bg-inset)', color: 'var(--accent-primary)' }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    // Bersihkan sisa simbol markdown yang tidak berpasangan
    return part.replace(/\*\*/g, '');
  });
}

function renderAiAnswer(text) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const nodes = [];
  lines.forEach((rawLine, i) => {
    const line = rawLine.trim();
    if (!line) {
      nodes.push(<div key={`sp-${i}`} className="h-1.5" />);
      return;
    }
    // Garis pemisah markdown atau separator tabel |---|---|
    if (/^[-_*]{3,}$/.test(line) || /^\|?[\s:-]+\|[\s|:-]+$/.test(line)) {
      nodes.push(<hr key={`hr-${i}`} className="my-1.5 border-0 border-t" style={{ borderColor: 'var(--border-subtle)' }} />);
      return;
    }
    // Heading ### / ## / #
    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      nodes.push(
        <p key={`h-${i}`} className="text-xs font-bold mt-2 mb-0.5" style={{ color: 'var(--text-primary)' }}>
          {renderInlineMd(headingMatch[1])}
        </p>
      );
      return;
    }
    // Baris tabel markdown | a | b | -> format bersih dengan pemisah ·
    if (line.startsWith('|') && line.endsWith('|')) {
      const cells = line.slice(1, -1).split('|').map((c) => c.trim()).filter(Boolean);
      if (cells.length > 0) {
        nodes.push(
          <div key={`tb-${i}`} className="text-xs leading-relaxed flex flex-wrap gap-x-2 py-0.5" style={{ color: 'var(--text-secondary)' }}>
            {cells.map((cell, ci) => (
              <span key={ci}>
                {ci > 0 && <span className="mr-2 opacity-40">·</span>}
                {renderInlineMd(cell)}
              </span>
            ))}
          </div>
        );
      }
      return;
    }
    // Bullet list (- , * , • )
    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      nodes.push(
        <div key={`b-${i}`} className="flex items-start gap-2 text-xs leading-relaxed pl-0.5" style={{ color: 'var(--text-secondary)' }}>
          <span className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--accent-primary)' }} />
          <span className="flex-1 min-w-0">{renderInlineMd(bulletMatch[1])}</span>
        </div>
      );
      return;
    }
    // Numbered list (1. , 2. )
    const numMatch = line.match(/^(\d+)[.)]\s+(.+)$/);
    if (numMatch) {
      nodes.push(
        <div key={`n-${i}`} className="flex items-start gap-2 text-xs leading-relaxed pl-0.5" style={{ color: 'var(--text-secondary)' }}>
          <span className="font-mono-num text-[11px] font-semibold shrink-0" style={{ color: 'var(--accent-primary)' }}>
            {numMatch[1]}.
          </span>
          <span className="flex-1 min-w-0">{renderInlineMd(numMatch[2])}</span>
        </div>
      );
      return;
    }
    // Paragraf biasa
    nodes.push(
      <p key={`p-${i}`} className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        {renderInlineMd(line)}
      </p>
    );
  });
  return <div className="flex flex-col gap-0.5">{nodes}</div>;
}

const AI_ROLES = [
  {
    id: 'panel',
    name: 'Panel 3 Ahli',
    short: 'Panel',
    emoji: '🤝',
    subtitle: 'Diskusi bareng 3 spesialis + opsi keputusan',
    accent: 'var(--accent-primary)',
    Icon: Users,
  },
  {
    id: 'keuangan',
    name: 'Ahli Keuangan',
    short: 'Keuangan',
    emoji: '💰',
    subtitle: 'RAB, BEP, HPP, ROI, arus kas & simulasi',
    accent: 'var(--accent-primary)',
    Icon: Wallet,
  },
  {
    id: 'pertanian',
    name: 'Ahli Pertanian',
    short: 'Pertanian',
    emoji: '🌾',
    subtitle: 'HST, pupuk BWD, AWD, cuaca semprot & OPT',
    accent: 'var(--accent-sawah)',
    Icon: Sprout,
  },
  {
    id: 'auditor',
    name: 'Auditor',
    short: 'Auditor',
    emoji: '🔍',
    subtitle: 'Cek kebocoran, anomali, duplikat & risiko',
    accent: 'var(--accent-weather)',
    Icon: ShieldCheck,
  },
];

const ROLE_QUICK_PROMPTS = {
  panel: [
    'Saya bingung prioritas modal & perawatan minggu ini, bantu diskusi',
    'Evaluasi menyeluruh sawah, RAB/BEP & arus kas saya sekarang',
    'Kalau harga GKP turun ke Rp6.000/kg, strategi terbaik apa?',
  ],
  keuangan: [
    'Hitung lengkap RAB, BEP, HPP & estimasi profit semua petak',
    'Bandingkan RAB modal sawah vs pengeluaran riil Dompet Sawah',
    'Simulasi bagi hasil Catu 6:1 vs Maro & kondisi saldo dompet',
  ],
  pertanian: [
    'Evaluasi HST semua petak, pupuk BWD & jadwal AWD hari ini',
    'Cek cuaca sawah & aman tidak untuk semprot hari ini?',
    'Cek risiko OPT & rotasi bahan aktif IRAC/FRAC dari jurnal terakhir',
  ],
  auditor: [
    'Audit lengkap pembukuan sawah & keuangan: cari kebocoran & anomali',
    'Cek potensi transaksi duplikat & selisih RAB vs kas riil',
    'Audit kasbon, utang jatuh tempo & risiko BEP vs HPP Bulog',
  ],
};

function readPin() {
  try {
    return window.localStorage.getItem('deskboard_v1_pin') || '';
  } catch {
    return '';
  }
}

export default React.memo(function AiAdvisorStrip({
  weather,
  sawahData,
  transactions,
  debts = [],
  goals,
  plannerData,
  settings,
  isNightTheme,
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [briefing, setBriefing] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(LOCAL_CACHE_KEY) || 'null');
      if (saved && saved.date === getOffsetIsoDate(0) && saved.briefing && saved.briefing.quote) return saved;
    } catch {
      // ignore
    }
    return null;
  });
  const [loading, setLoading] = useState(false);
  const [unconfigured, setUnconfigured] = useState(false);
  const [error, setError] = useState('');
  const [tickerIdx, setTickerIdx] = useState(0);

  // Multi-role Discussion Room state
  const [activeRole, setActiveRole] = useState(() => {
    try {
      const saved = window.localStorage.getItem(LOCAL_ROLE_KEY);
      if (saved && ['panel', 'keuangan', 'pertanian', 'auditor'].includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'panel';
  });
  const [chatByRole, setChatByRole] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(LOCAL_CHAT_KEY) || '{}');
      if (saved && typeof saved === 'object') return saved;
    } catch {
      // ignore
    }
    return {};
  });
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState('');
  const [briefingExpanded, setBriefingExpanded] = useState(false);
  const [dbSnapshot, setDbSnapshot] = useState(null);
  const chatEndRef = useRef(null);

  const qaHistory = useMemo(
    () => (Array.isArray(chatByRole[activeRole]) ? chatByRole[activeRole] : []),
    [chatByRole, activeRole]
  );

  const selectRole = (roleId) => {
    setActiveRole(roleId);
    setAskError('');
    try {
      window.localStorage.setItem(LOCAL_ROLE_KEY, roleId);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(LOCAL_CHAT_KEY, JSON.stringify(chatByRole));
    } catch {
      // ignore
    }
  }, [chatByRole]);

  // Modal tab & Knowledge Base (PDF/TXT) state
  const [modalTab, setModalTab] = useState('advisor');

  useEffect(() => {
    if (modalOpen && modalTab === 'advisor') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [qaHistory.length, asking, activeRole, modalOpen, modalTab]);
  const [doctorPhoto, setDoctorPhoto] = useState('');
  const [doctorPlotId, setDoctorPlotId] = useState(() => sawahData?.plots?.[0]?.id || '');
  const [doctorNote, setDoctorNote] = useState('');
  const [doctorLoading, setDoctorLoading] = useState(false);
  const [doctorError, setDoctorError] = useState('');
  const [doctorResult, setDoctorResult] = useState(null);

  const handlePickDoctorPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDoctorError('');
    try {
      const dataUrl = await compressToDataUrl(file, 768, 0.68);
      setDoctorPhoto(dataUrl);
    } catch (err) {
      setDoctorError(err?.message || 'Gagal membaca foto.');
    }
  };

  const handleDiagnosePhoto = async (e) => {
    e.preventDefault();
    if (!doctorPhoto || doctorLoading) return;
    setDoctorLoading(true);
    setDoctorError('');
    try {
      const headers = { 'Content-Type': 'application/json' };
      const pin = readPin();
      if (pin) headers['X-Deskboard-Pin'] = pin;
      const plot = (sawahData?.plots || []).find((p) => p.id === doctorPlotId) || sawahData?.plots?.[0];
      const hst = plot ? calculateHST(plot.tanggalTanam) : null;

      const res = await fetch(GEMINI_API_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'diagnose_photo',
          model: lockedModel || undefined,
          imageBase64: doctorPhoto,
          plotName: plot ? `${plot.name} (${plot.varietas || 'Padi'})` : 'Sawah',
          hst,
          note: doctorNote.trim(),
        }),
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        setDoctorError('API PHP belum aktif di lingkungan ini.');
        return;
      }
      const data = await res.json();
      if (!data.ok) {
        setDoctorError(data.error || 'Gagal menganalisa foto.');
        return;
      }
      setDoctorResult({
        answer: data.answer,
        model: data.model,
        sources: Array.isArray(data.sources) ? data.sources : [],
      });
    } catch (err) {
      setDoctorError(err?.message || 'Gagal menghubungi server AI.');
    } finally {
      setDoctorLoading(false);
    }
  };
  const [availableModels, setAvailableModels] = useState([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelSaving, setModelSaving] = useState(false);
  const [modelNotice, setModelNotice] = useState('');
  const [lockedModel, setLockedModel] = useState(() => {
    try {
      return window.localStorage.getItem(LOCAL_MODEL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [docs, setDocs] = useState([]);
  const [indexStats, setIndexStats] = useState(null);
  const [docsLoading, setDocsLoading] = useState(false);
  const [recap, setRecap] = useState(null);
  const [recapLoading, setRecapLoading] = useState(false);
  const [recapError, setRecapError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [pdfSummary, setPdfSummary] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [knowledgeMsg, setKnowledgeMsg] = useState('');
  const [knowledgeErr, setKnowledgeErr] = useState('');

  const buildAuthUrl = (base) => {
    const pin = readPin();
    return pin ? `${base}?pin=${encodeURIComponent(pin)}` : base;
  };

  const fetchDocs = useCallback(async () => {
    setDocsLoading(true);
    setKnowledgeErr('');
    try {
      const headers = {};
      const pin = readPin();
      if (pin) headers['X-Deskboard-Pin'] = pin;
      const res = await fetch(buildAuthUrl(KNOWLEDGE_API_URL), { headers });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        setKnowledgeErr('API PHP knowledge belum aktif di lingkungan ini.');
        return;
      }
      const data = await res.json();
      if (!data.ok) {
        setKnowledgeErr(data.error || 'Gagal memuat daftar materi AI.');
        return;
      }
      setDocs(Array.isArray(data.docs) ? data.docs : []);
      if (data.indexStats) setIndexStats(data.indexStats);
    } catch (err) {
      setKnowledgeErr(err?.message || 'Gagal memuat daftar materi AI.');
    } finally {
      setDocsLoading(false);
    }
  }, []);

  const fetchModels = useCallback(async () => {
    setModelsLoading(true);
    try {
      const headers = {};
      const pin = readPin();
      if (pin) headers['X-Deskboard-Pin'] = pin;
      const url = pin
        ? `${GEMINI_API_URL}?action=models&pin=${encodeURIComponent(pin)}`
        : `${GEMINI_API_URL}?action=models`;
      const res = await fetch(url, { headers });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) return;
      const data = await res.json();
      if (!data.ok) return;
      if (Array.isArray(data.models)) setAvailableModels(data.models);
      if (typeof data.lockedModel === 'string') {
        setLockedModel(data.lockedModel);
        try {
          window.localStorage.setItem(LOCAL_MODEL_KEY, data.lockedModel);
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    } finally {
      setModelsLoading(false);
    }
  }, []);

  const handleSelectModel = async (nextModel) => {
    const clean = (nextModel || '').trim();
    setLockedModel(clean);
    setModelSaving(true);
    setModelNotice('');
    try {
      window.localStorage.setItem(LOCAL_MODEL_KEY, clean);
    } catch {
      // ignore
    }
    try {
      const headers = { 'Content-Type': 'application/json' };
      const pin = readPin();
      if (pin) headers['X-Deskboard-Pin'] = pin;
      const res = await fetch(GEMINI_API_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'set_model', model: clean }),
      });
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('json')) {
        const data = await res.json();
        if (data.ok) {
          setModelNotice(clean ? `Terkunci ke ${clean}` : 'Mode Auto aktif');
          setTimeout(() => setModelNotice(''), 3000);
        }
      }
    } catch {
      // ignore
    } finally {
      setModelSaving(false);
    }
  };

  useEffect(() => {
    if (modalOpen) {
      fetchModels();
    }
  }, [modalOpen, fetchModels]);

  const fetchKnowledgeRecap = useCallback(
    async (force = false) => {
      setRecapLoading(true);
      setRecapError('');
      try {
        const headers = { 'Content-Type': 'application/json' };
        const pin = readPin();
        if (pin) headers['X-Deskboard-Pin'] = pin;
        const res = await fetch(GEMINI_API_URL, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'recap_knowledge',
            force,
            model: lockedModel || undefined,
          }),
        });
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('json')) {
          setRecapError('API PHP AI belum aktif di lingkungan ini.');
          return;
        }
        const data = await res.json();
        if (!data.ok) {
          setRecapError(data.error || 'Gagal membuat rekapan materi.');
          return;
        }
        setRecap({
          text: data.recap,
          model: data.model,
          cached: Boolean(data.cached),
          generatedAt: data.generatedAt,
          docNames: Array.isArray(data.docNames) ? data.docNames : [],
        });
      } catch (err) {
        setRecapError(err?.message || 'Gagal menghubungi server AI.');
      } finally {
        setRecapLoading(false);
      }
    },
    [lockedModel]
  );

  useEffect(() => {
    if (modalOpen && modalTab === 'knowledge') {
      fetchDocs();
      fetchKnowledgeRecap(false);
    }
  }, [modalOpen, modalTab, fetchDocs, fetchKnowledgeRecap]);

  const handleUploadFile = async (e) => {
    e.preventDefault();
    if (!selectedFile || uploading) return;
    setUploading(true);
    setKnowledgeMsg('');
    setKnowledgeErr('');
    try {
      const headers = { 'Content-Type': 'application/json' };
      const pin = readPin();
      if (pin) headers['X-Deskboard-Pin'] = pin;

      const ext = (selectedFile.name.split('.').pop() || '').toLowerCase();
      let payload;
      if (ext === 'txt' || ext === 'md') {
        const textContent = await selectedFile.text();
        payload = {
          action: 'save_file',
          filename: selectedFile.name,
          content: textContent,
        };
      } else {
        const dataBase64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Gagal membaca file PDF.'));
          reader.readAsDataURL(selectedFile);
        });
        payload = {
          action: 'upload_b64',
          filename: selectedFile.name,
          dataBase64,
          summary: pdfSummary.trim(),
        };
      }

      const res = await fetch(KNOWLEDGE_API_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        if (res.status === 413) {
          setKnowledgeErr('File terlalu besar untuk batas server (HTTP 413). Kompres PDF di bawah 2 MB atau simpan sebagai teks/catatan.');
        } else {
          const preview = (await res.text().catch(() => '')).replace(/<[^>]+>/g, ' ').trim().slice(0, 120);
          setKnowledgeErr(`Server mengembalikan HTTP ${res.status} (bukan JSON)${preview ? `: ${preview}` : '. Pastikan api/ai_cache.php & api/knowledge.php sudah terupload.'}`);
        }
        return;
      }
      const data = await res.json();
      if (!data.ok) {
        setKnowledgeErr(data.error || 'Gagal mengupload file.');
        return;
      }
      setDocs(Array.isArray(data.docs) ? data.docs : []);
      if (data.indexStats) setIndexStats(data.indexStats);
      setKnowledgeMsg(data.message || 'Materi berhasil diupload untuk AI.');
      setSelectedFile(null);
      setPdfSummary('');
      const inputEl = document.getElementById('deskboard-knowledge-file');
      if (inputEl) inputEl.value = '';
      // Auto-rekap begitu ada materi baru diupload
      fetchKnowledgeRecap(true);
    } catch (err) {
      setKnowledgeErr(err?.message || 'Gagal mengupload file.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveNote = async (e) => {
    e.preventDefault();
    if (!noteContent.trim() || uploading) return;
    setUploading(true);
    setKnowledgeMsg('');
    setKnowledgeErr('');
    try {
      const headers = { 'Content-Type': 'application/json' };
      const pin = readPin();
      if (pin) headers['X-Deskboard-Pin'] = pin;

      const res = await fetch(buildAuthUrl(KNOWLEDGE_API_URL), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: noteTitle.trim() || 'catatan_materi',
          content: noteContent.trim(),
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setKnowledgeErr(data.error || 'Gagal menyimpan catatan materi.');
        return;
      }
      setDocs(Array.isArray(data.docs) ? data.docs : []);
      if (data.indexStats) setIndexStats(data.indexStats);
      setKnowledgeMsg(data.message || 'Catatan materi tersimpan.');
      setNoteTitle('');
      setNoteContent('');
      setNoteOpen(false);
      // Auto-rekap begitu ada catatan materi baru disimpan
      fetchKnowledgeRecap(true);
    } catch (err) {
      setKnowledgeErr(err?.message || 'Gagal menyimpan catatan materi.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDoc = async (name) => {
    if (!name || uploading) return;
    setKnowledgeMsg('');
    setKnowledgeErr('');
    try {
      const headers = { 'Content-Type': 'application/json' };
      const pin = readPin();
      if (pin) headers['X-Deskboard-Pin'] = pin;

      const res = await fetch(buildAuthUrl(KNOWLEDGE_API_URL), {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'delete', name }),
      });
      const data = await res.json();
      if (!data.ok) {
        setKnowledgeErr(data.error || 'Gagal menghapus dokumen.');
        return;
      }
      setDocs(Array.isArray(data.docs) ? data.docs : []);
      if (data.indexStats) setIndexStats(data.indexStats);
      setKnowledgeMsg(`Dokumen "${name}" dihapus.`);
    } catch (err) {
      setKnowledgeErr(err?.message || 'Gagal menghapus dokumen.');
    }
  };

  // Build full live context snapshot (weather + fallback full state when MySQL unavailable)
  const buildContext = useCallback(() => {
    const plots = sawahData?.plots || [];
    const expenses = sawahData?.expenses || [];
    const logs = sawahData?.logs || [];
    const seasons = sawahData?.seasons || [];
    const firstSeasonId = seasons[0]?.id || 'mt-2026-1';
    const activeSeasonId = sawahData?.activeSeasonId || firstSeasonId;
    const activeSeasonName = seasons.find((s) => s.id === activeSeasonId)?.name || 'Musim Aktif';
    const bataPerBau = settings?.bataPerBau || 500;

    const seasonExpenses = expenses.filter((e) => (e.seasonId || firstSeasonId) === activeSeasonId);
    const totalBata = plots.reduce((s, p) => s + (Number(p.luasBata) || 0), 0);
    const totalBau = bataToBau(totalBata, bataPerBau);
    const opCost = seasonExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const rentCost = plots.reduce((s, p) => s + getPlotSeasonRent(p), 0);

    const monthKey = getCurrentMonthKey();
    const monthlyTx = (transactions || []).filter((t) => (t.date || '').startsWith(monthKey));
    let income = 0;
    let expense = 0;
    monthlyTx.forEach((t) => {
      if (t.type === 'income') income += Number(t.amount) || 0;
      else if (t.type === 'expense') expense += Number(t.amount) || 0;
    });

    const todayIso = getOffsetIsoDate(0);

    return {
      cuaca: (weather?.locations || []).map((l) => ({
        lokasi: l.name,
        peran: l.role,
        suhuC: l.temp ?? null,
        kelembapanPersen: l.humidity ?? null,
        anginKmJam: l.windSpeed ?? null,
        peluangHujanPersen: l.rainChance ?? null,
        hujanMaksHariIniPersen: l.todayMaxRain ?? null,
      })),
      rawState: {
        settings,
        sawahData,
        transactions,
        debts,
        goals,
        plannerData,
      },
      sawah: {
        musimAktif: activeSeasonName,
        totalBata,
        totalBau: Number(totalBau.toFixed(2)),
        modalOperasionalRp: opCost,
        sewaPerMusimRp: rentCost,
        totalModalRp: opCost + rentCost,
        cuaca30HariTerakhir: (() => {
          try {
            const sawahLoc = weather?.locations?.[1] || weather?.locations?.[0];
            if (!sawahLoc) return null;
            const lat = Number(sawahLoc.lat);
            const lon = Number(sawahLoc.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
            const cacheKey = `deskboard_v1_weather_log_90d_${lat.toFixed(3)}_${lon.toFixed(3)}`;
            const cached = JSON.parse(window.localStorage.getItem(cacheKey) || 'null');
            const recent = Array.isArray(cached?.rows) ? cached.rows.slice(0, 30) : [];
            if (!recent.length) return null;
            let rainyDays = 0;
            let heavyDays = 0;
            let totalRainMm = 0;
            let maxWind = 0;
            recent.forEach((r) => {
              const rain = Number(r.rainMm) || 0;
              if (rain >= 1) rainyDays += 1;
              if (rain >= 10) heavyDays += 1;
              totalRainMm += rain;
              if ((Number(r.windMax) || 0) > maxWind) maxWind = Number(r.windMax) || 0;
            });
            return {
              lokasi: sawahLoc.name,
              hariTercatat: recent.length,
              hariHujan: rainyDays,
              hariHujanLebat: heavyDays,
              totalCurahHujanMm: Math.round(totalRainMm * 10) / 10,
              anginMaksKmJ: Math.round(maxWind * 10) / 10,
            };
          } catch {
            return null;
          }
        })(),
        petak: plots.map((p) => {
          const hst = getPlotHst(p);
          const phase = getRicePhaseInfo(hst, p.targetPanenHST);
          return {
            nama: p.name,
            status: p.ownership,
            luasBata: p.luasBata,
            varietas: p.varietas,
            hst: hst < 0 ? 'Pra-Tanam' : hst,
            targetPanenHst: p.targetPanenHST,
            fase: phase.phase,
            pengingat: phase.reminder,
          };
        }),
        jurnalTerakhir: logs.slice(0, 5).map((l) => ({
          tanggal: l.date,
          hst: l.hst,
          jenis: l.type,
          produk: l.product,
          dosis: l.dose,
        })),
      },
      keuanganBulanIni: {
        pemasukanRp: income,
        pengeluaranRp: expense,
        sisaSaldoRp: income - expense,
      },
      todoAktif: (plannerData?.todos || [])
        .filter((t) => !t.done)
        .slice(0, 6)
        .map((t) => ({ judul: t.title, prioritas: t.priority, jatuhTempo: t.dueDate })),
      agendaTerdekat: (plannerData?.events || [])
        .filter((e) => (e.date || '') >= todayIso)
        .slice(0, 4)
        .map((e) => ({ tanggal: e.date, jam: e.time, judul: e.title })),
      target: (goals || []).slice(0, 4).map((g) => ({
        nama: g.title,
        persen: Math.round(((Number(g.current) || 0) / Math.max(1, Number(g.target) || 1)) * 100),
      })),
    };
  }, [weather, sawahData, transactions, debts, goals, plannerData, settings]);

  // Hitung ringkasan lokal langsung untuk bar status (dan akan diperkaya dari server MySQL saat modal dibuka)
  const localSnapshot = useMemo(() => {
    const plots = sawahData?.plots || [];
    const expenses = sawahData?.expenses || [];
    const seasons = sawahData?.seasons || [];
    const firstSeasonId = seasons[0]?.id || 'mt-2026-1';
    const activeSeasonId = sawahData?.activeSeasonId || firstSeasonId;
    const bataPerBau = settings?.bataPerBau || 500;
    const seasonExpenses = expenses.filter((e) => (e.seasonId || firstSeasonId) === activeSeasonId);
    const opCost = seasonExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const rentCost = plots.reduce((s, p) => s + getPlotSeasonRent(p), 0);
    const totalRabRp = opCost + rentCost;
    const estKg = plots.reduce(
      (s, p) => s + bataToBau(Number(p.luasBata) || 0, bataPerBau) * (Number(p.simTonPerBau) || 5.5) * 1000,
      0
    );
    const bepHargaGkpRp = estKg > 0 ? Math.round(totalRabRp / estKg) : 0;
    let saldoSawahRp = 0;
    (transactions || []).forEach((t) => {
      const pot = String(t.pot || '');
      if (pot !== 'sawah' && !/sawah|tani|padi/i.test(pot)) return;
      const amt = Number(t.amount) || 0;
      if (t.type === 'income' || t.type === 'transfer_in') saldoSawahRp += amt;
      else saldoSawahRp -= amt;
    });
    return { totalRabRp, bepHargaGkpRp, saldoSawahRp, skorAudit: null, temuanAudit: null, source: 'web-local' };
  }, [sawahData, transactions, settings]);

  const activeSnapshot = dbSnapshot || localSnapshot;

  const fetchSnapshot = useCallback(async () => {
    try {
      const headers = { 'Content-Type': 'application/json' };
      const pin = readPin();
      if (pin) headers['X-Deskboard-Pin'] = pin;
      const res = await fetch(GEMINI_API_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'snapshot', context: buildContext() }),
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) return;
      const data = await res.json();
      if (!data.ok) return;
      setDbSnapshot({
        totalRabRp: data.sawahSummary?.totalRabRp ?? 0,
        bepHargaGkpRp: data.sawahSummary?.bepHargaGkpRp ?? 0,
        saldoSawahRp: data.keuanganSummary?.saldoDanaSawahRp ?? 0,
        saldoPribadiRp: data.keuanganSummary?.saldoPribadiRp ?? 0,
        skorAudit: data.auditSummary?.skorKesehatan ?? 100,
        temuanAudit: data.auditSummary?.jumlahTemuan ?? 0,
        source: data.source || 'mysql',
      });
    } catch {
      // ignore
    }
  }, [buildContext]);

  useEffect(() => {
    if (modalOpen && modalTab === 'advisor') {
      fetchSnapshot();
    }
  }, [modalOpen, modalTab, fetchSnapshot]);

  const fetchBriefing = useCallback(
    async (force = false) => {
      setLoading(true);
      setError('');
      try {
        const headers = { 'Content-Type': 'application/json' };
        const pin = readPin();
        if (pin) headers['X-Deskboard-Pin'] = pin;

        const res = await fetch(GEMINI_API_URL, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'briefing',
            force,
            model: lockedModel || undefined,
            context: buildContext(),
          }),
        });
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('json')) {
          setUnconfigured(true);
          return;
        }
        const data = await res.json();
        if (data.unconfigured) {
          setUnconfigured(true);
          return;
        }
        if (!data.ok) {
          setError(data.error || 'Gagal memuat saran AI.');
          return;
        }
        setUnconfigured(false);
        const packed = {
          date: getOffsetIsoDate(0),
          model: data.model,
          generatedAt: data.generatedAt,
          briefing: data.briefing,
        };
        setBriefing(packed);
        try {
          window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(packed));
        } catch {
          // ignore
        }
      } catch (err) {
        setError(err?.message || 'Gagal menghubungi server AI.');
      } finally {
        setLoading(false);
      }
    },
    [buildContext, lockedModel]
  );

  // Auto-load sekali saat mount jika belum punya cache hari ini
  useEffect(() => {
    if (!briefing) {
      const t = setTimeout(() => fetchBriefing(false), 1800);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [briefing, fetchBriefing]);

  const tickerMessages = useMemo(() => {
    if (!briefing?.briefing) return [];
    const arr = [];
    if (briefing.briefing.headline) {
      arr.push({ area: 'Prioritas', text: briefing.briefing.headline });
    }
    (briefing.briefing.items || []).forEach((it) => {
      arr.push({ area: it.area || 'Saran', text: `${it.title}: ${it.tip}` });
    });
    if (briefing.briefing.quote) {
      arr.push({ area: 'Quote', text: `"${briefing.briefing.quote}"` });
    }
    return arr;
  }, [briefing]);

  // Rotate strip message every 15s (zero per-second cost)
  useEffect(() => {
    if (tickerMessages.length <= 1) return undefined;
    const t = setInterval(() => {
      setTickerIdx((i) => (i + 1) % tickerMessages.length);
    }, 15_000);
    return () => clearInterval(t);
  }, [tickerMessages.length]);

  const handleAsk = async (promptText, opts = {}) => {
    const q = (typeof promptText === 'string' ? promptText : question).trim();
    if (!q || asking) return;
    const targetRole = opts.role || activeRole;
    if (opts.role && opts.role !== activeRole) {
      selectRole(opts.role);
    }
    setAsking(true);
    setAskError('');
    try {
      const headers = { 'Content-Type': 'application/json' };
      const pin = readPin();
      if (pin) headers['X-Deskboard-Pin'] = pin;

      const res = await fetch(GEMINI_API_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'ask',
          role: targetRole,
          question: q,
          model: lockedModel || undefined,
          webSearch: opts.webSearch || 'auto',
          context: buildContext(),
        }),
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        setAskError('API PHP belum aktif di lingkungan ini.');
        return;
      }
      const data = await res.json();
      if (data.unconfigured) {
        setUnconfigured(true);
        setAskError(data.error);
        return;
      }
      if (!data.ok) {
        setAskError(data.error || 'Gagal mendapatkan jawaban AI.');
        return;
      }
      const roleMeta = AI_ROLES.find((r) => r.id === (data.role || targetRole)) || AI_ROLES[0];
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        q,
        a: data.answer,
        role: roleMeta.id,
        roleName: data.roleName || roleMeta.name,
        roleEmoji: data.roleEmoji || roleMeta.emoji,
        model: data.model,
        cached: Boolean(data.cached),
        webStored: Boolean(data.webStored),
        webError: data.webError || '',
        sources: Array.isArray(data.sources) ? data.sources : [],
        ts: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      };
      setChatByRole((prev) => {
        const list = Array.isArray(prev[roleMeta.id]) ? prev[roleMeta.id] : [];
        return {
          ...prev,
          [roleMeta.id]: [...list, entry].slice(-12),
        };
      });
      if (data.snapshot) {
        setDbSnapshot(data.snapshot);
      }
      setQuestion('');
      if (data.webStored) {
        setIndexStats((s) => (s ? { ...s, chunkCount: (s.chunkCount || 0) + 1 } : s));
        setKnowledgeMsg('Hasil pencarian web terpercaya otomatis disimpan ke Materi AI.');
      }
    } catch (err) {
      setAskError(err?.message || 'Gagal menghubungi server AI.');
    } finally {
      setAsking(false);
    }
  };

  const handleClearChat = async () => {
    setChatByRole((prev) => ({ ...prev, [activeRole]: [] }));
    setAskError('');
    try {
      const headers = { 'Content-Type': 'application/json' };
      const pin = readPin();
      if (pin) headers['X-Deskboard-Pin'] = pin;
      await fetch(GEMINI_API_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'clear_history', channel: 'web', role: activeRole }),
      });
    } catch {
      // abaikan
    }
  };

  const activeTicker = tickerMessages[tickerIdx % Math.max(1, tickerMessages.length)];

  return (
    <>
      {/* Ultra-slim Glanceable AI Advisor Strip */}
      <div
        className="flex items-center justify-between gap-2 px-2.5 py-1 mb-1.5 rounded-lg border shrink-0"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
          title="Klik untuk membuka Saran Harian & Tanya AI"
        >
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider shrink-0"
            style={{
              backgroundColor: 'var(--glow-primary)',
              color: 'var(--accent-primary)',
            }}
          >
            <Sparkles className="w-3 h-3" />
            {activeTicker?.area || 'Saran AI'}
          </span>

          <span className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
            {loading && !activeTicker
              ? 'Menyiapkan saran harian AI...'
              : unconfigured
                ? 'Saran AI siap — masukkan groq_api_key / gemini_api_key di api/config.php'
                : error && !activeTicker
                  ? error
                  : activeTicker?.text || 'Ketuk untuk lihat saran harian & tanya AI'}
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => fetchBriefing(true)}
            disabled={loading}
            className="p-1 rounded-md opacity-70 hover:opacity-100 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
            title="Perbarui saran AI sekarang"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium border transition hover:border-[var(--border-strong)] cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent-primary)',
            }}
          >
            <Users className="w-3 h-3" />
            <span className="hidden sm:inline">Tim Ahli AI</span>
            <ChevronRight className="w-3 h-3 opacity-70" />
          </button>
        </div>
      </div>

      {/* ================= POPUP: RUANG DISKUSI TIM AHLI AI ================= */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-2.5 sm:p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-3xl p-4 sm:p-5 flex flex-col gap-3 max-h-[92vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold truncate">Tim Ahli AI · Deskboard Advisor</h3>
                  <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    Full DB MySQL (RAB, BEP, Kas, Audit) · 3 Peran Spesialis · Referensi Web &amp; PDF
                    {briefing?.model ? ` · ${briefing.model}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {modalTab === 'advisor' ? (
                  <button
                    type="button"
                    onClick={() => {
                      fetchBriefing(true);
                      fetchSnapshot();
                    }}
                    disabled={loading}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-inset)' }}
                    title="Segarkan data & briefing harian"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">Perbarui</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={fetchDocs}
                    disabled={docsLoading}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-inset)' }}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${docsLoading ? 'animate-spin' : ''}`} />
                    Segarkan
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Tab Switcher: Diskusi AI | Brief Harian | Dokter Padi | Materi AI */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl border" style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setModalTab('advisor')}
                className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
                style={
                  modalTab === 'advisor'
                    ? { backgroundColor: 'var(--bg-card)', color: 'var(--accent-primary)', border: '1px solid var(--border-strong)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Diskusi AI</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('brief')}
                className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
                style={
                  modalTab === 'brief'
                    ? { backgroundColor: 'var(--bg-card)', color: 'var(--accent-primary)', border: '1px solid var(--border-strong)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Brief Harian</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('doctor')}
                className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
                style={
                  modalTab === 'doctor'
                    ? { backgroundColor: 'var(--bg-card)', color: 'var(--accent-sawah)', border: '1px solid var(--border-strong)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <Camera className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Dokter Padi</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('knowledge')}
                className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
                style={
                  modalTab === 'knowledge'
                    ? { backgroundColor: 'var(--bg-card)', color: 'var(--accent-primary)', border: '1px solid var(--border-strong)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Materi AI</span>
                {docs.length > 0 && (
                  <span
                    className="px-1.5 py-0.2 rounded-full text-[10px] font-mono-num shrink-0"
                    style={{ backgroundColor: 'var(--glow-primary)', color: 'var(--accent-primary)' }}
                  >
                    {docs.length}
                  </span>
                )}
              </button>
            </div>

            {/* Model Selector & Lock Bar */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border"
              style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-medium shrink-0">
                {lockedModel ? (
                  <Lock className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                ) : (
                  <Cpu className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                )}
                <span style={{ color: lockedModel ? 'var(--accent-primary)' : 'var(--text-secondary)' }}>
                  {lockedModel ? 'Model Terkunci:' : 'Model AI:'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                <select
                  value={lockedModel}
                  onChange={(e) => handleSelectModel(e.target.value)}
                  disabled={modelSaving}
                  className="bento-card flex-1 min-w-0 px-2.5 py-1 text-xs outline-none cursor-pointer font-mono-num"
                  style={{ color: 'var(--text-primary)' }}
                  title="Pilih model untuk dikunci (berlaku untuk Web & Telegram /tanya)"
                >
                  <option value="">Auto (Fallback otomatis)</option>
                  {lockedModel && !availableModels.includes(lockedModel) && (
                    <option value={lockedModel}>{lockedModel} (terkunci)</option>
                  )}
                  {availableModels.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={fetchModels}
                  disabled={modelsLoading}
                  className="p-1.5 rounded-lg border opacity-75 hover:opacity-100 cursor-pointer shrink-0"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}
                  title="Muat ulang daftar model aktif dari provider"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${modelsLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {modelNotice && (
                <span className="text-[10px] font-medium" style={{ color: 'var(--accent-sawah)' }}>
                  {modelNotice}
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto slim-scroll pr-1 flex flex-col gap-4">
              {modalTab === 'brief' ? (
                <div className="flex flex-col gap-3">
                  <div className="bento-inset p-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className="text-[10px] uppercase tracking-wider font-bold px-1.5 py-0.5 rounded inline-block"
                        style={{ backgroundColor: 'var(--glow-primary)', color: 'var(--accent-primary)' }}
                      >
                        Briefing Harian Terpisah
                      </span>
                      <p className="text-xs font-semibold mt-1" style={{ color: 'var(--text-primary)' }}>
                        {briefing?.briefing?.headline || 'Ringkasan harian sawah, keuangan, tugas & fokus.'}
                      </p>
                      {briefing?.generatedAt && (
                        <p className="text-[10px] font-mono-num mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          Tanggal: {briefing.date || getOffsetIsoDate(0)}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => fetchBriefing(true)}
                      disabled={loading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-50 shrink-0"
                      style={{ borderColor: 'var(--accent-primary)', backgroundColor: 'var(--bg-card)', color: 'var(--accent-primary)' }}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                      {loading ? 'Membuat...' : 'Perbarui Brief'}
                    </button>
                  </div>

                  {briefing?.briefing ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(briefing.briefing.items || []).map((item, idx) => {
                        const areaColor = isNightTheme
                          ? 'var(--accent-primary)'
                          : item.area === 'Sawah'
                            ? 'var(--accent-sawah)'
                            : item.area === 'Keuangan'
                              ? 'var(--accent-primary)'
                              : item.area === 'Tugas'
                                ? 'var(--accent-weather)'
                                : item.area === 'Fokus'
                                  ? 'var(--accent-music)'
                                  : 'var(--accent-sawah)';
                        return (
                          <div key={idx} className="bento-inset p-3 flex flex-col gap-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded"
                                style={{ backgroundColor: 'var(--bg-card)', color: areaColor }}
                              >
                                {item.area}
                              </span>
                              {item.priority === 'high' && (
                                <span className="text-[9px] uppercase font-bold" style={{ color: 'var(--accent-danger)' }}>
                                  Penting
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-semibold">{item.title}</p>
                            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                              {item.tip}
                            </p>
                          </div>
                        );
                      })}
                      {briefing.briefing.quote && (
                        <div className="bento-inset p-3 flex flex-col justify-between gap-1.5 border sm:col-span-2" style={{ borderColor: 'var(--border-strong)' }}>
                          <span
                            className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded w-fit"
                            style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent-primary)' }}
                          >
                            Quote Hari Ini
                          </span>
                          <p className="text-xs italic leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                            &ldquo;{briefing.briefing.quote}&rdquo;
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="bento-inset p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      {loading ? 'Sedang menyusun brief harian...' : 'Belum ada brief harian hari ini. Klik "Perbarui Brief".'}
                    </div>
                  )}
                </div>
              ) : modalTab === 'doctor' ? (
                <div className="flex flex-col gap-3">
                  <form onSubmit={handleDiagnosePhoto} className="bento-inset p-3.5 flex flex-col gap-2.5">
                    <div>
                      <p className="text-xs font-semibold flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5" style={{ color: 'var(--accent-sawah)' }} />
                        Dokter Padi AI — Diagnosa Hama &amp; Penyakit via Foto
                      </p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        Foto daun menguning, bercak, sundep, atau wereng. AI menganalisa &amp; memberi rekomendasi bahan aktif sesuai panduan Indramayu.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label
                        className="bento-card px-3 py-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer font-medium"
                        style={{ color: 'var(--accent-sawah)' }}
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{doctorPhoto ? '✓ Foto siap (Ganti Foto)' : 'Ambil / Pilih Foto Daun Padi'}</span>
                        <input type="file" accept="image/*" capture="environment" onChange={handlePickDoctorPhoto} className="hidden" />
                      </label>

                      <select
                        value={doctorPlotId}
                        onChange={(e) => setDoctorPlotId(e.target.value)}
                        className="bento-card px-2.5 py-2 text-xs outline-none"
                      >
                        {(sawahData?.plots || []).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({calculateHST(p.tanggalTanam)} HST)
                          </option>
                        ))}
                      </select>
                    </div>

                    {doctorPhoto && (
                      <div className="flex items-center gap-3">
                        <img
                          src={doctorPhoto}
                          alt="Foto padi"
                          className="w-20 h-20 rounded-xl object-cover border shrink-0"
                          style={{ borderColor: 'var(--border-strong)' }}
                        />
                        <input
                          type="text"
                          placeholder="Gejala tambahan (cth: pucuk kuning 3 hari, banyak ngengat)..."
                          value={doctorNote}
                          onChange={(e) => setDoctorNote(e.target.value)}
                          className="bento-card flex-1 min-w-0 px-3 py-2 text-xs outline-none"
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={!doctorPhoto || doctorLoading}
                      className="py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
                    >
                      {doctorLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      {doctorLoading ? 'Menganalisa foto padi...' : 'Analisa Foto Padi'}
                    </button>
                  </form>

                  {doctorError && (
                    <p className="text-xs px-3 py-2 rounded-lg border" style={{ borderColor: 'var(--accent-danger)', color: 'var(--accent-danger)' }}>
                      {doctorError}
                    </p>
                  )}

                  {doctorResult && (
                    <div className="bento-card p-3.5 flex flex-col gap-1.5 border" style={{ borderColor: 'var(--accent-sawah)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold" style={{ color: 'var(--accent-sawah)' }}>
                          🩺 Hasil Diagnosa Dokter Padi
                        </span>
                        {doctorResult.model && (
                          <span className="text-[9px] font-mono-num px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-inset)', color: 'var(--text-muted)' }}>
                            {doctorResult.model}
                          </span>
                        )}
                      </div>
                      <div className="pt-0.5">{renderAiAnswer(doctorResult.answer)}</div>
                      {Array.isArray(doctorResult.sources) && doctorResult.sources.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-1.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                          <span className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>📚 Sumber:</span>
                          {doctorResult.sources.map((src, si) => (
                            <span
                              key={si}
                              className="text-[9px] px-1.5 py-0.5 rounded"
                              style={{ backgroundColor: 'var(--bg-inset)', color: 'var(--text-secondary)' }}
                            >
                              {src}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : modalTab === 'knowledge' ? (
                <>
                  {indexStats && (
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-[11px]"
                      style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="font-medium" style={{ color: 'var(--accent-sawah)' }}>
                        ⚡ Index Cache BM25 Aktif · {indexStats.docCount} dokumen · {indexStats.chunkCount} potongan cepat
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        Hemat token: hanya kirim potongan relevan
                      </span>
                    </div>
                  )}

                  {/* Auto-Rekap Materi AI + Tombol Buat Rekapan Baru */}
                  <div className="bento-inset p-3.5 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                        <span className="text-xs font-semibold">Rekap Otomatis Materi AI</span>
                        {recap?.cached && (
                          <span
                            className="text-[9px] font-semibold px-1.5 py-0.5 rounded"
                            style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent-sawah)' }}
                          >
                            ⚡ Cache (0 token)
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => fetchKnowledgeRecap(true)}
                        disabled={recapLoading}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer disabled:opacity-50"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--accent-primary)',
                        }}
                      >
                        {recapLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                        {recapLoading ? 'Merekap...' : 'Buat Rekapan Baru'}
                      </button>
                    </div>

                    {recapError && (
                      <p className="text-[11px]" style={{ color: 'var(--accent-danger)' }}>
                        {recapError}
                      </p>
                    )}

                    {recapLoading && !recap && (
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Menyiapkan rekapan otomatis dari semua materi...
                      </p>
                    )}

                    {recap?.text && (
                      <div className="bento-card p-3 flex flex-col gap-1.5">
                        <div className="max-h-48 overflow-y-auto slim-scroll pr-1">
                          {renderAiAnswer(recap.text)}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1 pt-1.5 border-t text-[9px] font-mono-num" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                          <span>📚 {recap.docNames?.length || 0} dokumen direkap</span>
                          <span>{recap.model || 'AI'}</span>
                        </div>
                      </div>
                    )}
                  </div>
                  {/* Upload PDF / TXT / MD */}
                  <form onSubmit={handleUploadFile} className="bento-inset p-3.5 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                          Upload Materi Referensi AI (.pdf, .txt, .md)
                        </p>
                        <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          File yang diupload otomatis dibaca oleh Groq AI di web maupun Telegram <code>/tanya</code>.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        id="deskboard-knowledge-file"
                        type="file"
                        accept=".pdf,.txt,.md"
                        onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                        className="bento-card flex-1 min-w-0 px-2.5 py-1.5 text-xs file:mr-2.5 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-[11px] file:font-semibold file:cursor-pointer"
                      />
                      <button
                        type="submit"
                        disabled={!selectedFile || uploading}
                        className="px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                        style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
                      >
                        {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                        Upload ke Web
                      </button>
                    </div>

                    {selectedFile && selectedFile.name.toLowerCase().endsWith('.pdf') && (
                      <textarea
                        rows={2}
                        value={pdfSummary}
                        onChange={(e) => setPdfSummary(e.target.value)}
                        placeholder="(Opsional) Catatan/ringkasan tambahan jika PDF berupa hasil scan gambar..."
                        className="bento-card w-full px-3 py-2 text-xs outline-none resize-none"
                      />
                    )}
                  </form>

                  {/* Tambah Catatan Teks Manual */}
                  <div className="bento-inset p-3.5 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => setNoteOpen((v) => !v)}
                      className="flex items-center justify-between text-xs font-semibold cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Plus className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                        Tambah Materi Teks Cepat (Catatan / SOP)
                      </span>
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {noteOpen ? 'Tutup' : 'Buka'}
                      </span>
                    </button>

                    {noteOpen && (
                      <form onSubmit={handleSaveNote} className="flex flex-col gap-2 pt-1">
                        <input
                          type="text"
                          value={noteTitle}
                          onChange={(e) => setNoteTitle(e.target.value)}
                          placeholder="Judul materi (cth: dosis_herbisida_mt2)"
                          className="bento-card px-3 py-2 text-xs outline-none"
                        />
                        <textarea
                          rows={4}
                          value={noteContent}
                          onChange={(e) => setNoteContent(e.target.value)}
                          placeholder="Tempel ringkasan materi, tabel dosis, atau SOP di sini..."
                          className="bento-card px-3 py-2 text-xs outline-none resize-y"
                        />
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={!noteContent.trim() || uploading}
                            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                            style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
                          >
                            Simpan Materi
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {knowledgeMsg && (
                    <div
                      className="text-xs px-3 py-2 rounded-lg border flex items-center gap-2"
                      style={{ borderColor: 'var(--accent-sawah)', color: 'var(--accent-sawah)', backgroundColor: 'var(--bg-inset)' }}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{knowledgeMsg}</span>
                    </div>
                  )}

                  {knowledgeErr && (
                    <div
                      className="text-xs px-3 py-2 rounded-lg border flex items-center gap-2"
                      style={{ borderColor: 'var(--accent-danger)', color: 'var(--accent-danger)', backgroundColor: 'var(--bg-inset)' }}
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{knowledgeErr}</span>
                    </div>
                  )}

                  {/* Daftar Dokumen Aktif */}
                  <div className="bento-inset p-3.5 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">
                        Dokumen di Server (<code>api/knowledge/</code>)
                      </span>
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {docsLoading ? 'Memuat...' : `${docs.length} file`}
                      </span>
                    </div>

                    {docs.length === 0 && !docsLoading ? (
                      <p className="text-xs py-3 text-center" style={{ color: 'var(--text-muted)' }}>
                        Belum ada dokumen materi. Upload PDF/TXT di atas agar AI dapat mengambil data dari sana.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {docs.map((doc) => (
                          <div
                            key={doc.name}
                            className="bento-card px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                              <div className="min-w-0">
                                <p className="text-xs font-medium truncate">{doc.name}</p>
                                <div className="flex items-center gap-2 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  <span className="font-mono-num">{formatBytes(doc.size)}</span>
                                  <span>·</span>
                                  <span style={{ color: doc.readableByAi ? 'var(--accent-sawah)' : 'var(--accent-primary)' }}>
                                    {doc.readableByAi ? 'Aktif dibaca AI' : 'Arsip PDF'}
                                  </span>
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteDoc(doc.name)}
                              className="p-1.5 rounded-md opacity-60 hover:opacity-100 cursor-pointer"
                              style={{ color: 'var(--accent-danger)' }}
                              title="Hapus dokumen"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {unconfigured && (
                    <div className="bento-inset p-3.5 text-xs flex flex-col gap-1.5 border" style={{ borderColor: 'var(--accent-primary)' }}>
                      <div className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--accent-primary)' }}>
                        <AlertCircle className="w-4 h-4" />
                        Token API Gemini / Groq belum dipasang
                      </div>
                      <p style={{ color: 'var(--text-secondary)' }}>
                        Tambahkan baris berikut ke dalam file <code>api/config.php</code> di hosting, lalu klik <strong>Perbarui</strong>:
                      </p>
                      <pre className="bento-card p-2 text-[11px] font-mono-num overflow-x-auto">
                        {`'gemini_api_key' => 'AIzaSy...token_kamu...',`}
                      </pre>
                    </div>
                  )}

                  {error && (
                    <p className="text-xs px-3 py-2 rounded-lg border" style={{ borderColor: 'var(--accent-danger)', color: 'var(--accent-danger)' }}>
                      {error}
                    </p>
                  )}

                  {/* Live Exact DB Snapshot Bar (RAB, BEP, Saldo Sawah, Skor Audit) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    <div className="bento-inset px-2.5 py-2 flex flex-col">
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Total RAB Sawah</span>
                      <span className="font-mono-num text-xs font-bold" style={{ color: 'var(--accent-primary)' }}>
                        {formatRupiah(activeSnapshot?.totalRabRp || 0)}
                      </span>
                    </div>
                    <div className="bento-inset px-2.5 py-2 flex flex-col">
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>BEP vs HPP Bulog</span>
                      <span
                        className="font-mono-num text-xs font-bold"
                        style={{
                          color: (activeSnapshot?.bepHargaGkpRp || 0) <= 6500 ? 'var(--accent-sawah)' : 'var(--accent-danger)',
                        }}
                      >
                        {formatRupiah(activeSnapshot?.bepHargaGkpRp || 0)}/kg
                      </span>
                    </div>
                    <div className="bento-inset px-2.5 py-2 flex flex-col">
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Saldo Dana Sawah</span>
                      <span className="font-mono-num text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        {formatRupiah(activeSnapshot?.saldoSawahRp || 0)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        selectRole('auditor');
                        handleAsk(ROLE_QUICK_PROMPTS.auditor[0], { role: 'auditor' });
                      }}
                      disabled={asking}
                      className="bento-inset px-2.5 py-2 flex flex-col text-left cursor-pointer hover:border-[var(--border-strong)] transition"
                      title="Klik untuk langsung audit pembukuan"
                    >
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        Pra-Audit ({activeSnapshot?.source === 'mysql' ? 'MySQL' : 'Live'})
                      </span>
                      <span
                        className="font-mono-num text-xs font-bold"
                        style={{
                          color:
                            activeSnapshot?.skorAudit == null
                              ? 'var(--accent-weather)'
                              : activeSnapshot.skorAudit >= 80
                                ? 'var(--accent-sawah)'
                                : activeSnapshot.skorAudit >= 60
                                  ? 'var(--accent-primary)'
                                  : 'var(--accent-danger)',
                        }}
                      >
                        {activeSnapshot?.skorAudit != null
                          ? `${activeSnapshot.skorAudit}/100 · ${activeSnapshot.temuanAudit || 0} temuan`
                          : 'Klik untuk Audit →'}
                      </span>
                    </button>
                  </div>

                  {/* Role Selector (4 Peran Spesialis) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {AI_ROLES.map((role) => {
                      const isActive = activeRole === role.id;
                      const count = Array.isArray(chatByRole[role.id]) ? chatByRole[role.id].length : 0;
                      const RoleIcon = role.Icon;
                      return (
                        <button
                          key={role.id}
                          type="button"
                          onClick={() => selectRole(role.id)}
                          className="p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col gap-0.5"
                          style={
                            isActive
                              ? {
                                  backgroundColor: 'var(--bg-card)',
                                  borderColor: role.accent,
                                  boxShadow: '0 0 0 1px var(--border-strong)',
                                }
                              : {
                                  backgroundColor: 'var(--bg-inset)',
                                  borderColor: 'var(--border-subtle)',
                                  opacity: 0.85,
                                }
                          }
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: isActive ? role.accent : 'var(--text-primary)' }}>
                              <RoleIcon className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{role.name}</span>
                            </span>
                            {count > 0 && (
                              <span
                                className="text-[9px] font-mono-num px-1.5 py-0.2 rounded-full shrink-0"
                                style={{ backgroundColor: 'var(--bg-inset)', color: role.accent }}
                              >
                                {count}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] leading-tight line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                            {role.subtitle}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Brief Harian dipindahkan ke tab khusus "Brief Harian" agar diskusi tetap bersih */}

                  {/* Ruang Diskusi Chronological Chat Room */}
                  {(() => {
                    const currentRoleMeta = AI_ROLES.find((r) => r.id === activeRole) || AI_ROLES[0];
                    const rolePrompts = ROLE_QUICK_PROMPTS[activeRole] || ROLE_QUICK_PROMPTS.panel;
                    return (
                      <div className="bento-inset p-3.5 flex flex-col gap-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-semibold truncate" style={{ color: currentRoleMeta.accent }}>
                              {currentRoleMeta.emoji} Ruang Diskusi · {currentRoleMeta.name}
                            </span>
                            {qaHistory.length > 0 && (
                              <span
                                className="text-[9px] font-semibold px-1.5 py-0.5 rounded shrink-0"
                                style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent-sawah)' }}
                                title="Konteks diskusi sebelumnya otomatis tersambung"
                              >
                                💬 Konteks aktif ({qaHistory.length})
                              </span>
                            )}
                          </div>
                          {qaHistory.length > 0 && (
                            <button
                              type="button"
                              onClick={handleClearChat}
                              className="text-[10px] px-2 py-0.5 rounded-md border cursor-pointer font-medium"
                              style={{
                                backgroundColor: 'var(--bg-card)',
                                borderColor: 'var(--border-strong)',
                                color: 'var(--text-secondary)',
                              }}
                              title="Reset riwayat diskusi peran ini & mulai topik baru"
                            >
                              🆕 Topik Baru
                            </button>
                          )}
                        </div>

                        {/* Chat Thread */}
                        {qaHistory.length === 0 ? (
                          <div className="bento-card p-3.5 flex flex-col gap-2">
                            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                              Lagi bingung ambil keputusan sawah atau keuangan? Ceritain aja santai ke{' '}
                              <strong style={{ color: currentRoleMeta.accent }}>{currentRoleMeta.name}</strong> — AI langsung
                              membaca data lengkap <strong>RAB, BEP, Dompet, Panen, Jurnal, Utang, Kasbon &amp; Cuaca</strong>.
                            </p>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {rolePrompts.map((qp) => (
                                <button
                                  key={qp}
                                  type="button"
                                  disabled={asking}
                                  onClick={() => handleAsk(qp)}
                                  className="text-[11px] text-left px-2.5 py-1.5 rounded-lg border transition hover:border-[var(--accent-primary)] cursor-pointer"
                                  style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                                >
                                  {qp}
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-3 max-h-[38vh] overflow-y-auto slim-scroll pr-1">
                            {qaHistory.map((item, idx) => {
                              const itemRole = AI_ROLES.find((r) => r.id === item.role) || currentRoleMeta;
                              return (
                                <div key={item.id || idx} className="flex flex-col gap-1.5">
                                  {/* User message bubble */}
                                  <div className="flex justify-end">
                                    <div
                                      className="max-w-[88%] px-3 py-2 rounded-2xl rounded-tr-sm text-xs leading-relaxed border"
                                      style={{
                                        backgroundColor: 'var(--glow-primary)',
                                        borderColor: 'var(--border-strong)',
                                        color: 'var(--text-primary)',
                                      }}
                                    >
                                      <p className="whitespace-pre-wrap">{item.q}</p>
                                      {item.ts && (
                                        <span className="block text-right text-[9px] mt-0.5 opacity-60 font-mono-num">
                                          {item.ts}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Expert AI response card */}
                                  <div
                                    className="bento-card p-3 flex flex-col gap-2 border"
                                    style={{ borderColor: 'var(--border-subtle)' }}
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                                      <span className="text-[11px] font-semibold inline-flex items-center gap-1" style={{ color: itemRole.accent }}>
                                        <span>{item.roleEmoji || itemRole.emoji}</span>
                                        <span>{item.roleName || itemRole.name}</span>
                                      </span>
                                      <div className="flex items-center gap-1 shrink-0">
                                        {item.webStored && (
                                          <span
                                            className="text-[9px] font-semibold px-1.5 py-0.5 rounded"
                                            style={{ backgroundColor: 'var(--glow-primary)', color: 'var(--accent-primary)' }}
                                            title="Dicari dari sumber web terpercaya & disimpan ke Materi AI"
                                          >
                                            🌐 Referensi Web
                                          </span>
                                        )}
                                        {item.cached && (
                                          <span
                                            className="text-[9px] font-semibold px-1.5 py-0.5 rounded"
                                            style={{ backgroundColor: 'var(--glow-sawah)', color: 'var(--accent-sawah)' }}
                                            title="Dijawab instan dari cache tanpa memakai token AI"
                                          >
                                            ⚡ Cache
                                          </span>
                                        )}
                                        {item.model && (
                                          <span
                                            className="text-[9px] font-mono-num px-1.5 py-0.5 rounded"
                                            style={{ backgroundColor: 'var(--bg-inset)', color: 'var(--text-muted)' }}
                                          >
                                            {item.model}
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    <div>{renderAiAnswer(item.a)}</div>

                                    {item.webError && (
                                      <p className="text-[10px]" style={{ color: 'var(--accent-danger)' }}>
                                        ⚠️ Auto-cari web gagal: {item.webError}
                                      </p>
                                    )}

                                    {Array.isArray(item.sources) && item.sources.length > 0 && (
                                      <div className="flex flex-wrap items-center gap-1 pt-1.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                                        <span className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>📚 Referensi:</span>
                                        {item.sources.map((src, si) => (
                                          <span
                                            key={si}
                                            className="text-[9px] px-1.5 py-0.5 rounded"
                                            style={{ backgroundColor: 'var(--bg-inset)', color: 'var(--text-secondary)' }}
                                          >
                                            {src}
                                          </span>
                                        ))}
                                      </div>
                                    )}

                                    {/* 1-tap ask another role for second opinion on the latest message */}
                                    {idx === qaHistory.length - 1 && (
                                      <div className="flex flex-wrap items-center gap-1 pt-1">
                                        <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Minta sudut pandang lain:</span>
                                        {AI_ROLES.filter((r) => r.id !== itemRole.id).map((other) => (
                                          <button
                                            key={other.id}
                                            type="button"
                                            disabled={asking}
                                            onClick={() => handleAsk(item.q, { role: other.id })}
                                            className="text-[10px] px-2 py-0.5 rounded-md border transition hover:border-[var(--accent-primary)] cursor-pointer disabled:opacity-50"
                                            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                                          >
                                            {other.emoji} {other.short}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                            {asking && (
                              <div className="bento-card p-3 flex items-center gap-2 text-xs" style={{ color: currentRoleMeta.accent }}>
                                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                                <span>{currentRoleMeta.emoji} {currentRoleMeta.name} sedang menganalisa data lengkap database...</span>
                              </div>
                            )}
                            <div ref={chatEndRef} />
                          </div>
                        )}

                        {/* Quick prompt chips when chat already has messages */}
                        {qaHistory.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {rolePrompts.map((qp) => (
                              <button
                                key={qp}
                                type="button"
                                disabled={asking}
                                onClick={() => handleAsk(qp)}
                                className="text-[10px] px-2 py-0.5 rounded-md border transition hover:border-[var(--accent-primary)] cursor-pointer"
                                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                              >
                                {qp}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Multi-line Discussion Composer */}
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleAsk();
                          }}
                          className="flex items-end gap-2"
                        >
                          <textarea
                            rows={2}
                            placeholder={`Tanya atau curhat ke ${currentRoleMeta.name}... (Enter kirim, Shift+Enter baris baru)`}
                            value={question}
                            onChange={(e) => setQuestion(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleAsk();
                              }
                            }}
                            className="bento-card flex-1 min-w-0 px-3 py-2 text-xs outline-none resize-none leading-relaxed"
                          />
                          <div className="flex flex-col gap-1.5 shrink-0">
                            <button
                              type="submit"
                              disabled={asking || !question.trim()}
                              className="px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                              style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
                            >
                              {asking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                              Kirim
                            </button>
                            <button
                              type="button"
                              disabled={asking || !question.trim()}
                              onClick={() => handleAsk(question, { webSearch: 'force' })}
                              title="Cari referensi web terpercaya (.go.id / .ac.id) lalu kombinasikan dengan data database"
                              className="px-2.5 py-1 rounded-lg text-[10px] font-semibold inline-flex items-center justify-center gap-1 border cursor-pointer disabled:opacity-50"
                              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--accent-sawah)', color: 'var(--accent-sawah)' }}
                            >
                              <Globe className="w-3 h-3" />
                              <span>+Web</span>
                            </button>
                          </div>
                        </form>

                        {askError && (
                          <p className="text-[11px]" style={{ color: 'var(--accent-danger)' }}>
                            {askError}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
});
