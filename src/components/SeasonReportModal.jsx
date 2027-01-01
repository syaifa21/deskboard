import React, { useMemo, useState } from 'react';
import { X, Copy, Check, Printer, FileSpreadsheet } from 'lucide-react';
import {
  formatRupiah,
  formatNumber,
  calculateHST,
  bataToBau,
  getPlotSeasonRent,
  gkpToGkg,
} from '../utils/format';
import { SAWAH_CATEGORIES } from '../data/defaultData';

const HPP_BULOG = 6500;

export default function SeasonReportModal({
  open,
  onClose,
  season,
  plots,
  expenses,
  harvests,
  kasbon,
  seasonMeta,
  bataPerBau,
}) {
  const [copied, setCopied] = useState(false);

  const report = useMemo(() => {
    const totalBata = plots.reduce((s, p) => s + (Number(p.luasBata) || 0), 0);
    const totalBau = bataToBau(totalBata, bataPerBau);
    const totalHa = totalBau * 0.7;

    const catMap = {};
    let totalOp = 0;
    expenses.forEach((e) => {
      const amt = Number(e.amount) || 0;
      totalOp += amt;
      const cat = e.category || 'lainnya';
      catMap[cat] = (catMap[cat] || 0) + amt;
    });
    const catRows = Object.entries(catMap)
      .map(([id, total]) => ({
        id,
        label: SAWAH_CATEGORIES.find((c) => c.id === id)?.label || id,
        total,
      }))
      .sort((a, b) => b.total - a.total);

    const totalRent = plots.reduce((s, p) => s + getPlotSeasonRent(p), 0);
    const totalModal = totalOp + totalRent;

    const totalHarvestKg = harvests.reduce((s, h) => s + (Number(h.kg) || 0), 0);
    const totalHarvestRev = harvests.reduce((s, h) => s + (Number(h.kg) || 0) * (Number(h.price) || 0), 0);
    const estGkgKg = gkpToGkg(totalHarvestKg, 24, 14);

    const unpaidKasbon = (kasbon || []).reduce(
      (s, k) => s + Math.max(0, (Number(k.totalAmount) || 0) - (Number(k.paidAmount) || 0)),
      0
    );

    const simEstKg = plots.reduce(
      (s, p) => s + bataToBau(Number(p.luasBata) || 0, bataPerBau) * (Number(p.simTonPerBau) || 5) * 1000,
      0
    );
    const baseKg = totalHarvestKg > 0 ? totalHarvestKg : simEstKg;
    const bepPrice = baseKg > 0 ? Math.round(totalModal / baseKg) : 0;
    const revBulog = baseKg * HPP_BULOG;
    const profitActualOrEst = (totalHarvestRev > 0 ? totalHarvestRev : revBulog) - totalModal;
    const roiPct = totalModal > 0 ? Math.round((profitActualOrEst / totalModal) * 100) : 0;

    return {
      totalBata,
      totalBau,
      totalHa,
      catRows,
      totalOp,
      totalRent,
      totalModal,
      totalHarvestKg,
      totalHarvestRev,
      estGkgKg,
      unpaidKasbon,
      baseKg,
      bepPrice,
      revBulog,
      profitActualOrEst,
      roiPct,
    };
  }, [plots, expenses, harvests, kasbon, bataPerBau]);

  if (!open) return null;

  const buildWhatsappText = () => {
    const lines = [
      `*LAPORAN MUSIM SAWAH — ${season?.name || 'Musim Aktif'}*`,
      `Tanggal: ${new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}`,
      `Luas Total: ${formatNumber(report.totalBata)} bata (${formatNumber(report.totalBau, 2)} bau / ~${formatNumber(report.totalHa, 2)} ha)`,
      `Status: e-RDKK ${seasonMeta?.erdkk ? '✅' : '⏳'} | AUTP ${seasonMeta?.autp ? '✅' : '⏳'}`,
      ``,
      `*PETAK SAWAH:*`,
      ...plots.map(
        (p) =>
          `• ${p.name} (${p.ownership === 'sewa' ? 'Sewa' : 'Milik'}) — ${p.luasBata} bata · ${p.varietas} · ${calculateHST(p.tanggalTanam)} HST`
      ),
      ``,
      `*RINCIAN MODAL OPERASIONAL:*`,
      ...(report.catRows.length > 0
        ? report.catRows.map((c) => `• ${c.label}: ${formatRupiah(c.total)}`)
        : ['• Belum ada biaya tercatat']),
      `Subtotal Operasional: ${formatRupiah(report.totalOp)}`,
      ...(report.totalRent > 0 ? [`Sewa Lahan/Musim: ${formatRupiah(report.totalRent)}`] : []),
      `*TOTAL MODAL: ${formatRupiah(report.totalModal)}*`,
      ...(report.unpaidKasbon > 0 ? [`Sisa Kasbon/DP belum lunas: ${formatRupiah(report.unpaidKasbon)}`] : []),
      ``,
      report.totalHarvestKg > 0
        ? `*REALISASI PANEN:*\n• Gabah GKP: ${formatNumber(report.totalHarvestKg)} kg (Est. GKG 14%: ${formatNumber(report.estGkgKg)} kg)\n• Pendapatan: ${formatRupiah(report.totalHarvestRev)}`
        : `*PROYEKSI (HPP BULOG Rp6.500/kg):*\n• Target GKP: ${formatNumber(Math.round(report.baseKg))} kg\n• Est. Pendapatan HPP: ${formatRupiah(report.revBulog)}`,
      `• BEP Harga GKP: ${formatRupiah(report.bepPrice)}/kg (${report.bepPrice <= HPP_BULOG ? 'Aman di bawah HPP Bulog' : 'Di atas HPP Bulog'})`,
      `*${report.totalHarvestKg > 0 ? 'LABA BERSIH' : 'EST. LABA HPP'}: ${formatRupiah(report.profitActualOrEst)} (ROI ${report.roiPct}%)*`,
    ];
    return lines.join('\n');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildWhatsappText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Salin ringkasan WhatsApp di bawah:', buildWhatsappText());
    }
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=800,height=900');
    if (!win) {
      window.print();
      return;
    }
    const textHtml = buildWhatsappText()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/\*(.*?)\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br/>');
    win.document.write(`<!doctype html><html><head><title>Laporan ${season?.name || 'Sawah'}</title><style>body{font-family:Inter,system-ui,sans-serif;padding:32px;line-height:1.65;color:#111;max-width:700px;margin:auto;}strong{color:#0f172a;}</style></head><body>${textHtml}<script>window.onload=function(){window.print();}</script></body></html>`);
    win.document.close();
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bento-card w-full max-w-xl p-5 flex flex-col gap-3.5 max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4" style={{ color: 'var(--accent-sawah)' }} />
            <div>
              <h3 className="font-display text-base font-semibold">Laporan Musim · {season?.name || 'Aktif'}</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Siap salin ke WhatsApp atau cetak / simpan PDF
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto slim-scroll pr-1 flex flex-col gap-3 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="bento-inset p-2.5">
              <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Total Luas</span>
              <span className="font-mono-num font-bold">{formatNumber(report.totalBau, 2)} bau</span>
              <span className="text-[10px] block font-mono-num" style={{ color: 'var(--text-muted)' }}>
                {formatNumber(report.totalBata)} bata
              </span>
            </div>
            <div className="bento-inset p-2.5">
              <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>Total RAB</span>
              <span className="font-mono-num font-bold" style={{ color: 'var(--accent-primary)' }}>
                {formatRupiah(report.totalModal)}
              </span>
              <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>
                Op + Sewa
              </span>
            </div>
            <div className="bento-inset p-2.5">
              <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>BEP vs HPP</span>
              <span
                className="font-mono-num font-bold"
                style={{ color: report.bepPrice <= HPP_BULOG ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}
              >
                {formatRupiah(report.bepPrice)}/kg
              </span>
              <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>
                HPP Rp6.500
              </span>
            </div>
            <div className="bento-inset p-2.5">
              <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>
                {report.totalHarvestKg > 0 ? 'Laba Bersih' : 'Est. Laba HPP'}
              </span>
              <span
                className="font-mono-num font-bold"
                style={{ color: report.profitActualOrEst >= 0 ? 'var(--accent-sawah)' : 'var(--accent-danger)' }}
              >
                {formatRupiah(report.profitActualOrEst)}
              </span>
              <span className="text-[10px] block font-mono-num" style={{ color: 'var(--text-muted)' }}>
                ROI {report.roiPct}%
              </span>
            </div>
          </div>

          <div className="bento-inset p-3 flex flex-col gap-1.5">
            <span className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Rincian Biaya per Kategori
            </span>
            {report.catRows.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>Belum ada biaya tercatat di musim ini.</p>
            ) : (
              report.catRows.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 py-0.5 border-b last:border-0" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span>{c.label}</span>
                  <span className="font-mono-num font-semibold">{formatRupiah(c.total)}</span>
                </div>
              ))
            )}
            {report.totalRent > 0 && (
              <div className="flex items-center justify-between gap-2 pt-1 font-medium">
                <span>Sewa Lahan per Musim</span>
                <span className="font-mono-num">{formatRupiah(report.totalRent)}</span>
              </div>
            )}
          </div>

          <pre
            className="bento-inset p-3 text-[11px] whitespace-pre-wrap font-mono-num leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            {buildWhatsappText()}
          </pre>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onClick={handlePrint}
            className="px-3 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 cursor-pointer"
            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-inset)' }}
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak / PDF
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-sawah)', color: '#04120c' }}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Tersalin!' : 'Salin Teks WA'}
          </button>
        </div>
      </div>
    </div>
  );
}
