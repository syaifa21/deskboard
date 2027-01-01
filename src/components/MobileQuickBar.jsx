import React from 'react';
import { Plus, SearchCheck, Camera } from 'lucide-react';

export default function MobileQuickBar() {
  const fire = (action) => {
    window.dispatchEvent(new CustomEvent('deskboard:quick-action', { detail: { action } }));
  };

  return (
    <div className="md:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-40 px-2 w-full max-w-xs">
      <div
        className="bento-card px-2 py-1.5 shadow-2xl grid grid-cols-3 gap-1.5 rounded-2xl border"
        style={{ borderColor: 'var(--border-strong)', backdropFilter: 'blur(12px)' }}
      >
        <button
          type="button"
          onClick={() => fire('add-expense')}
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold cursor-pointer active:scale-95 transition"
          style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>+ Biaya</span>
        </button>
        <button
          type="button"
          onClick={() => fire('cek-lahan')}
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold border cursor-pointer active:scale-95 transition"
          style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--accent-weather)' }}
        >
          <SearchCheck className="w-3.5 h-3.5" />
          <span>Cek Lahan</span>
        </button>
        <button
          type="button"
          onClick={() => fire('dokter-padi')}
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold border cursor-pointer active:scale-95 transition"
          style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)', color: 'var(--accent-sawah)' }}
        >
          <Camera className="w-3.5 h-3.5" />
          <span>Dokter Padi</span>
        </button>
      </div>
    </div>
  );
}
