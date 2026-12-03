import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Music2,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  X,
  Plus,
  Trash2,
  ChevronDown,
} from 'lucide-react';
import { useLocalStorage } from '../hooks/useLocalStorage';

function parseYoutube(input) {
  try {
    const u = new URL(String(input).trim());
    const list = u.searchParams.get('list');
    const v = u.searchParams.get('v') || (u.hostname === 'youtu.be' ? u.pathname.slice(1) : null);
    // Radio/mix playlists (RD...) are not playable in embeds -> use the single video
    if (list && !list.startsWith('RD')) return { type: 'playlist', id: list };
    if (v) return { type: 'video', id: v };
  } catch {
    // not a URL
  }
  return null;
}

let apiPromise = null;
function loadYtApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prev) prev();
        resolve(window.YT);
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

export default function MusicPlayer() {
  const [expanded, setExpanded] = useState(false);
  const [presets, setPresets] = useLocalStorage('deskboard_v1_music_presets', []);
  const [volume, setVolume] = useLocalStorage('deskboard_v1_music_volume', 60);
  const [urlInput, setUrlInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const [title, setTitle] = useState('');

  const hostRef = useRef(null);
  const playerRef = useRef(null);
  const pendingRef = useRef(null);
  const volumeRef = useRef(volume);

  useEffect(() => {
    volumeRef.current = volume;
    if (playerRef.current?.setVolume) playerRef.current.setVolume(volume);
  }, [volume]);

  const loadItem = useCallback((player, item) => {
    if (item.type === 'playlist') {
      player.loadPlaylist({ list: item.id, listType: 'playlist', index: 0 });
    } else {
      player.loadVideoById(item.id);
    }
  }, []);

  const ensurePlayer = useCallback(async () => {
    if (playerRef.current) return playerRef.current;
    const YT = await loadYtApi();
    return new Promise((resolve) => {
      const mount = document.createElement('div');
      hostRef.current.innerHTML = '';
      hostRef.current.appendChild(mount);
      const player = new YT.Player(mount, {
        width: '100%',
        height: '100%',
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: () => {
            playerRef.current = player;
            player.setVolume(volumeRef.current);
            if (pendingRef.current) {
              loadItem(player, pendingRef.current);
              pendingRef.current = null;
            }
            resolve(player);
          },
          onStateChange: (e) => {
            setPlaying(e.data === 1);
            if (e.data === 1 || e.data === 2) {
              try {
                setTitle(player.getVideoData()?.title || '');
              } catch {
                // ignore
              }
            }
          },
          onError: () => setError('Video tidak bisa diputar (dibatasi pemilik / link salah).'),
        },
      });
    });
  }, [loadItem]);

  const playItem = useCallback(
    async (item) => {
      setError('');
      if (playerRef.current) {
        loadItem(playerRef.current, item);
      } else {
        pendingRef.current = item;
        await ensurePlayer();
      }
    },
    [ensurePlayer, loadItem]
  );

  const handlePlayUrl = (e) => {
    e.preventDefault();
    const item = parseYoutube(urlInput);
    if (!item) {
      setError('Link tidak valid. Tempel link YouTube / YouTube Music (ada v= atau list=).');
      return;
    }
    playItem(item);
  };

  const handleSavePreset = () => {
    const item = parseYoutube(urlInput);
    if (!item) {
      setError('Link tidak valid.');
      return;
    }
    setPresets((prev) => [
      ...prev,
      { id: `pl-${Date.now()}`, name: nameInput.trim() || title || 'Playlist', ...item },
    ]);
    setNameInput('');
    setUrlInput('');
  };

  const togglePlay = () => {
    const p = playerRef.current;
    if (!p) {
      setExpanded(true);
      return;
    }
    if (playing) p.pauseVideo();
    else p.playVideo();
  };

  const next = () => playerRef.current?.nextVideo?.();
  const prev = () => playerRef.current?.previousVideo?.();

  return (
    <div className="fixed bottom-3 right-3 z-40 flex flex-col items-end gap-2">
      {/* Panel (the video wrapper stays mounted so music never stops) */}
      <div
        className="bento-card w-[min(22rem,calc(100vw-1.5rem))] p-3 flex flex-col gap-2.5"
        style={
          expanded
            ? { backgroundColor: '#0b0e14' }
            : {
                backgroundColor: '#0b0e14',
                position: 'fixed',
                left: '-9999px',
                top: 0,
                pointerEvents: 'none',
              }
        }
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold inline-flex items-center gap-1.5">
            <Music2 className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            YouTube Music
          </span>
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            title="Kecilkan"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handlePlayUrl} className="flex flex-col gap-1.5">
          <input
            type="url"
            placeholder="Tempel link YouTube / YT Music (video atau playlist)"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            className="bento-inset px-2.5 py-1.5 text-xs outline-none"
            required
          />
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              placeholder="Nama (untuk simpan)"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="bento-inset flex-1 min-w-0 px-2.5 py-1.5 text-xs outline-none"
            />
            <button
              type="button"
              onClick={handleSavePreset}
              className="p-1.5 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
              title="Simpan ke daftar"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#1a1002' }}
            >
              Putar
            </button>
          </div>
        </form>

        {error && (
          <p className="text-[11px]" style={{ color: 'var(--accent-danger)' }}>
            {error}
          </p>
        )}

        {/* Video area */}
        <div
          className="w-full rounded-lg overflow-hidden bg-black"
          style={{ aspectRatio: '16 / 9' }}
        >
          <div
            ref={hostRef}
            className="w-full h-full flex items-center justify-center text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            Belum ada lagu diputar
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] truncate flex-1" style={{ color: 'var(--text-secondary)' }}>
            {title || '—'}
          </p>
          <div className="flex items-center gap-1">
            <button type="button" onClick={prev} className="p-1.5 cursor-pointer opacity-80 hover:opacity-100">
              <SkipBack className="w-4 h-4" />
            </button>
            <button type="button" onClick={togglePlay} className="p-1.5 cursor-pointer" style={{ color: 'var(--accent-primary)' }}>
              {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </button>
            <button type="button" onClick={next} className="p-1.5 cursor-pointer opacity-80 hover:opacity-100">
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Volume2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="desk-slider"
          />
        </div>

        {presets.length > 0 && (
          <div className="flex flex-col gap-1 max-h-28 overflow-y-auto slim-scroll">
            {presets.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border"
                style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => playItem(p)}
                  className="text-xs truncate text-left flex-1 cursor-pointer"
                >
                  {p.type === 'playlist' ? '▶ ' : '♪ '}
                  {p.name}
                </button>
                <button
                  type="button"
                  onClick={() => setPresets((prev) => prev.filter((x) => x.id !== p.id))}
                  className="opacity-45 hover:opacity-100 cursor-pointer"
                  style={{ color: 'var(--accent-danger)' }}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Collapsed pill */}
      {!expanded && (
        <div
          className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-full border"
          style={{ backgroundColor: '#0b0e14', borderColor: 'var(--border-strong)' }}
        >
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex items-center gap-2 cursor-pointer max-w-[11rem]"
            title="Buka pemutar musik"
          >
            <Music2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
              {title || 'Musik'}
            </span>
          </button>
          <button
            type="button"
            onClick={togglePlay}
            className="p-1 cursor-pointer"
            style={{ color: 'var(--accent-primary)' }}
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
        </div>
      )}
    </div>
  );
}
