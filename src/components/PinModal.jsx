import React, { useState } from 'react';
import { Lock } from 'lucide-react';

export default function PinModal({ open, onSubmit, onClose }) {
  const [pin, setPin] = useState('');
  const [tried, setTried] = useState(false);

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    setTried(true);
    onSubmit(pin);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/85 flex items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="bento-card w-full max-w-xs p-5 flex flex-col gap-3.5">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
          <h3 className="font-display text-base font-semibold">Masukkan PIN</h3>
        </div>
        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          Data tersimpan di server dan dilindungi PIN (diatur di <code>api/config.php</code>). PIN disimpan di perangkat ini.
        </p>
        <input
          type="password"
          inputMode="numeric"
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="PIN"
          className="bento-inset px-3 py-2 text-sm font-mono-num outline-none text-center tracking-[0.4em]"
          required
        />
        {tried && (
          <p className="text-[11px]" style={{ color: 'var(--accent-danger)' }}>
            PIN salah atau server menolak. Coba lagi.
          </p>
        )}
        <div className="flex justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 rounded-lg text-xs border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            Mode Lokal
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
          >
            Buka
          </button>
        </div>
      </form>
    </div>
  );
}
