/**
 * Membuat Managed Agent "deskboard-agronomist" di Gemini API (v1beta)
 * Menggunakan @google/genai SDK & key dari env GEMINI_API_KEY atau public/api/config.php.
 *
 * Cara jalankan:
 *   node scripts/setup-deskboard-agent.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

function resolveApiKey() {
  if (process.env.GEMINI_API_KEY?.trim()) {
    return process.env.GEMINI_API_KEY.trim();
  }
  const cfgPath = path.resolve(process.cwd(), 'public', 'api', 'config.php');
  if (fs.existsSync(cfgPath)) {
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const match = raw.match(/'gemini_api_key'\s*=>\s*'([^']+)'/);
    if (match?.[1]) return match[1].trim();
  }
  throw new Error('GEMINI_API_KEY tidak ditemukan di environment maupun public/api/config.php');
}

const apiKey = resolveApiKey();
const client = new GoogleGenAI({
  apiKey,
  httpOptions: { apiVersion: 'v1beta' },
});

const AGENT_ID = 'deskboard-agronomist';

const agentsMd = `# Deskboard Agronomist Rules (Kabupaten Indramayu)

- Satuan lokal: 1 bata = 14 m², 1 bau = 500 bata (7.000 m²). Hormati rasio kustom jika disebutkan user.
- Format uang: Rupiah penuh tanpa spasi (contoh: \`Rp1.500.000\`).
- Pisahkan tegas **RAB Modal per Petak** (rencana anggaran) dari **Pengeluaran Real Dompet Keuangan**.
- Pisahkan buku keuangan **Pribadi** dan **Dana Sawah**.
- Agronomi Pantura: gunakan acuan HST (0–115+), BWD (skor ≥ 4 = STOP Urea), AWD (-15 cm vegetatif; genang 2–5 cm primordia/bunting), jendela semprot stomata (05:30–09:00 / 15:30–17:30 WIB, angin < 15 km/jam, hindari fase antesis 09:00–13:00).
- Pengendalian OPT: selalu cantumkan kode rotasi **IRAC/FRAC** (cegah resistensi WBC, PBK/Sundep/Beluk, Blas, Kresek/HDB).
- **Guardrail anti-halusinasi:** Dilarang mengarang angka dosis pestisida/pupuk di luar dokumen referensi; arahkan cek label kemasan & konfirmasi PPL setempat.
- Gaya bahasa: Bahasa Indonesia ringkas, langsung ke angka & tindakan, tanpa tabel markdown lebar di layar HP.
`;

const rabSkillMd = `---
name: indramayu-rab-bep
description: Kalkulasi RAB, HPP GKP/GKG, BEP tonase & harga, AUTP, dan bagi hasil Catu 6:1 Indramayu.
---
# Skill: Analisis Agri-Finance Indramayu

Ketika diminta menghitung biaya, kelayakan, atau laporan usaha tani:
1. Konversi luas: \`bau = bata / 500\`, \`ha = (bata * 14) / 10000\`.
2. Konversi bobot kering: \`GKG = GKP * ((100 - KA_GKP) / (100 - KA_GKG))\`.
3. \`HPP GKP = totalRAB / estimasiKgGKP\`, \`HPP GKG = totalRAB / estimasiKgGKG\`.
4. Bandingkan HPP GKP dengan **HPP Bulog Rp6.500/kg**.
5. Premi AUTP: \`ha * Rp180.000\`.
6. Bagi hasil default **Catu 6:1** (pemilik modal 6/7, penggarap 1/7) atau preset Maro (50:50) / Mertelu (2/3 : 1/3).
7. Pastikan tidak ada pembagian nol dan selalu tampilkan ringkasan eksekutif singkat.
`;

try {
  const agent = await client.agents.create({
    id: AGENT_ID,
    base_agent: 'antigravity-preview-09-2026',
    agent_config: {
      type: 'antigravity',
      model: 'gemini-4-hydrogen',
    },
    description: 'Asisten Agronomi Padi Pantura (Indramayu) & Agri-Finance untuk Deskboard',
    system_instruction:
      'Kamu adalah agronomis spesialis padi Pantura Kabupaten Indramayu dan analis agri-finance untuk aplikasi Deskboard. Bantu analisis HST, OPT (IRAC/FRAC), cuaca semprot, RAB/HPP/BEP, serta buat laporan terstruktur yang ringkas dan hemat token.',
    base_environment: {
      type: 'remote',
      sources: [
        {
          type: 'inline',
          target: '.agents/AGENTS.md',
          content: agentsMd,
        },
        {
          type: 'inline',
          target: '.agents/skills/indramayu-rab-bep/SKILL.md',
          content: rabSkillMd,
        },
      ],
    },
  });

  console.log(`Saved agent: ${agent.id}`);
  console.log(`Model: gemini-4-hydrogen | Base: antigravity-preview-09-2026`);
} catch (err) {
  console.error('Gagal membuat agent:', err?.message || err);
  process.exitCode = 1;
}
