import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Music2,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  Plus,
  Trash2,
  ChevronDown,
  Shuffle,
  Repeat,
  Radio,
  BookmarkPlus,
} from 'lucide-react';
import { useLocalStorage } from '../hooks/useLocalStorage';

function parseYoutube(input) {
  try {
    const u = new URL(String(input).trim());
    const list = u.searchParams.get('list');
    const v = u.searchParams.get('v') || (u.hostname === 'youtu.be' ? u.pathname.slice(1) : null);
    // Mix / Radio otomatis YouTube (RD...) + ada video -> coba mode radio mix, fallback ke video tunggal
    if (list && list.startsWith('RD') && v) {
      return { type: 'video', id: v, wasRadioMix: true };
    }
    if (list) return { type: 'playlist', id: list };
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

function buildEmbedSrc(item) {
  const params = ['enablejsapi=1', 'playsinline=1', 'rel=0', 'modestbranding=1', 'autoplay=1'];
  try {
    if (window.location.origin && window.location.origin !== 'null') {
      params.push(`origin=${encodeURIComponent(window.location.origin)}`);
    }
  } catch {
    // ignore
  }
  const qs = params.join('&');
  if (item.type === 'playlist') {
    return `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(item.id)}&${qs}`;
  }
  return `https://www.youtube.com/embed/${encodeURIComponent(item.id)}?${qs}`;
}

export default function MusicPlayer({ presets = [], onChangePresets }) {
  const [expanded, setExpanded] = useState(false);
  const [volume, setVolume] = useLocalStorage('deskboard_v1_music_volume', 60);
  const [shuffle, setShuffle] = useLocalStorage('deskboard_v1_music_shuffle_v2', true);
  const [radioLoop, setRadioLoop] = useLocalStorage('deskboard_v1_music_loop', true);
  const [autoRecommend, setAutoRecommend] = useLocalStorage('deskboard_v1_music_autoreco', true);

  const [urlInput, setUrlInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [notice, setNotice] = useState('');
  const [playing, setPlaying] = useState(false);
  const [title, setTitle] = useState('');
  const [trackInfo, setTrackInfo] = useState('');
  const [recoCount, setRecoCount] = useState(0);
  const [activePresetId, setActivePresetId] = useState(null);

  const hostRef = useRef(null);
  const playerRef = useRef(null);
  const volumeRef = useRef(volume);
  const shuffleRef = useRef(shuffle);
  const loopRef = useRef(radioLoop);
  const autoRecoRef = useRef(autoRecommend);
  const presetsRef = useRef(presets);
  const currentItemRef = useRef(null);
  const currentVideoIdRef = useRef('');
  const recoQueueRef = useRef([]);
  const playedIdsRef = useRef([]);
  const fetchingRecoRef = useRef(false);
  const wantPlayingRef = useRef(false);
  const lastAdvanceRef = useRef(0);
  const stuckTicksRef = useRef(0);
  const errorStreakRef = useRef(0);
  const playedIndicesRef = useRef(new Set());
  const mixCheckTimerRef = useRef(null);
  const migratedRef = useRef(false);

  presetsRef.current = presets;
  shuffleRef.current = shuffle;
  loopRef.current = radioLoop;
  autoRecoRef.current = autoRecommend;

  // Migrasi satu kali dari localStorage lama agar playlist lokal tidak hilang
  useEffect(() => {
    if (migratedRef.current || !onChangePresets) return;
    migratedRef.current = true;
    try {
      const legacyRaw = window.localStorage.getItem('deskboard_v1_music_presets');
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw);
        if (Array.isArray(legacy) && legacy.length > 0 && presets.length === 0) {
          onChangePresets(legacy);
        }
        window.localStorage.removeItem('deskboard_v1_music_presets');
      }
    } catch {
      // ignore
    }
  }, [presets.length, onChangePresets]);

  useEffect(() => {
    volumeRef.current = volume;
    if (playerRef.current?.setVolume) playerRef.current.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    if (playerRef.current?.setLoop) {
      try {
        playerRef.current.setLoop(radioLoop);
      } catch {
        // ignore
      }
    }
  }, [radioLoop]);

  const pickRandomIndex = (length, currentIdx) => {
    if (length <= 1) return 0;
    const played = playedIndicesRef.current;
    if (currentIdx >= 0) played.add(currentIdx);
    if (played.size >= length) {
      played.clear();
      if (currentIdx >= 0) played.add(currentIdx);
    }
    const candidates = [];
    for (let i = 0; i < length; i += 1) {
      if (!played.has(i)) candidates.push(i);
    }
    if (candidates.length === 0) return (currentIdx + 1) % length;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    played.add(picked);
    return picked;
  };

  const kickPlay = (player) => {
    setTimeout(() => {
      try {
        const st = player.getPlayerState?.();
        if (st !== 1 && st !== 3) player.playVideo?.();
      } catch {
        // ignore
      }
    }, 1200);
  };

  const fetchRecommendations = useCallback(async (videoId, videoTitle = '') => {
    if (!videoId || videoId.length !== 11 || fetchingRecoRef.current) return [];
    fetchingRecoRef.current = true;
    try {
      const exclude = playedIdsRef.current.slice(-30).join(',');
      const qs = new URLSearchParams({
        id: videoId,
        title: videoTitle || '',
        exclude,
      });
      const headers = {};
      try {
        const pin = window.localStorage.getItem('deskboard_v1_pin') || '';
        if (pin) {
          headers['X-Deskboard-Pin'] = pin;
          qs.set('pin', pin);
        }
      } catch {
        // ignore
      }
      const res = await fetch(`./api/recommend.php?${qs.toString()}`, { headers });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) return [];
      const data = await res.json();
      if (!data.ok || !Array.isArray(data.items)) {
        if (data.error) setNotice(`Radio: ${data.error}`);
        return [];
      }

      const existing = new Set([
        ...playedIdsRef.current,
        ...recoQueueRef.current.map((x) => x.id),
      ]);
      const fresh = data.items.filter((it) => it.id && !existing.has(it.id));
      if (fresh.length > 0) {
        recoQueueRef.current = [...recoQueueRef.current, ...fresh].slice(0, 25);
        setRecoCount(recoQueueRef.current.length);
      }
      return fresh;
    } catch {
      return [];
    } finally {
      fetchingRecoRef.current = false;
    }
  }, []);

  const loadItem = useCallback((player, item) => {
    currentItemRef.current = item;
    if (item.id && !item.isReco) setActivePresetId(item.id);
    errorStreakRef.current = 0;
    stuckTicksRef.current = 0;
    playedIndicesRef.current = new Set();
    wantPlayingRef.current = true;

    if (item.type === 'playlist') {
      player.loadPlaylist({ list: item.id, listType: 'playlist', index: 0 });
      try {
        player.setLoop(loopRef.current);
      } catch {
        // ignore
      }
    } else {
      player.loadVideoById(item.id);
    }
  }, []);

  const advanceRadio = useCallback(
    async (player, reason = 'ended') => {
      const item = currentItemRef.current;
      const list = presetsRef.current || [];

      // 1. Jika sedang memutar playlist biasa (bukan mode radio rekomendasi) dan masih ada lagu
      if (item?.type === 'playlist' && !autoRecoRef.current) {
        try {
          const playlist = player.getPlaylist?.();
          const idx = player.getPlaylistIndex?.() ?? -1;
          if (Array.isArray(playlist) && playlist.length > 1) {
            let targetIdx;
            if (shuffleRef.current) {
              targetIdx = pickRandomIndex(playlist.length, idx);
            } else if (idx >= 0 && idx < playlist.length - 1) {
              targetIdx = idx + 1;
            } else if (loopRef.current) {
              targetIdx = 0;
            } else {
              wantPlayingRef.current = false;
              return;
            }
            player.playVideoAt(targetIdx);
            kickPlay(player);
            return;
          }
          player.nextVideo?.();
          kickPlay(player);
          return;
        } catch {
          // lanjut fallback
        }
      }

      // 2. Mode Radio Rekomendasi Otomatis (cari lagu baru dari api/recommend.php!)
      if (autoRecoRef.current) {
        if (recoQueueRef.current.length === 0 && currentVideoIdRef.current) {
          setNotice('Mencari rekomendasi lagu baru...');
          await fetchRecommendations(currentVideoIdRef.current, player.getVideoData?.()?.title || '');
        }
        if (recoQueueRef.current.length > 0) {
          const pickIdx = shuffleRef.current
            ? Math.floor(Math.random() * Math.min(5, recoQueueRef.current.length))
            : 0;
          const [nextTrack] = recoQueueRef.current.splice(pickIdx, 1);
          setRecoCount(recoQueueRef.current.length);
          setNotice('');
          loadItem(player, { type: 'video', id: nextTrack.id, isReco: true });
          kickPlay(player);
          return;
        }
      }

      // 3. Fallback playlist jika rekomendasi kosong
      if (item?.type === 'playlist') {
        try {
          const playlist = player.getPlaylist?.();
          const idx = player.getPlaylistIndex?.() ?? -1;
          if (Array.isArray(playlist) && playlist.length > 1) {
            const targetIdx = shuffleRef.current
              ? pickRandomIndex(playlist.length, idx)
              : (idx + 1) % playlist.length;
            player.playVideoAt(targetIdx);
            kickPlay(player);
            return;
          }
        } catch {
          // lanjut fallback favorit
        }
      }

      // 4. Fallback ke daftar favorit
      if (list.length > 1 && loopRef.current) {
        const curIdx = list.findIndex((p) => p.id === item?.id);
        let nextIdx;
        if (shuffleRef.current) {
          do {
            nextIdx = Math.floor(Math.random() * list.length);
          } while (nextIdx === curIdx && list.length > 1);
        } else {
          nextIdx = curIdx >= 0 ? (curIdx + 1) % list.length : 0;
        }
        loadItem(player, list[nextIdx]);
        kickPlay(player);
        return;
      }

      // 5. Hanya satu lagu & loop aktif -> ulang
      if (reason !== 'error' && loopRef.current && item?.type === 'video') {
        player.seekTo(0, true);
        player.playVideo();
      }
    },
    [loadItem, fetchRecommendations]
  );

  const tryAdvance = useCallback(
    (reason) => {
      const p = playerRef.current;
      if (!p) return;
      const now = Date.now();
      if (now - lastAdvanceRef.current < 2500) return;
      lastAdvanceRef.current = now;
      advanceRadio(p, reason);
    },
    [advanceRadio]
  );

  // Cek Mix/Radio: kalau playlist RD tidak termuat, kembali ke video tunggal
  const scheduleMixCheck = useCallback((item) => {
    if (mixCheckTimerRef.current) clearTimeout(mixCheckTimerRef.current);
    if (!item.fallbackVideo) return;
    mixCheckTimerRef.current = setTimeout(() => {
      const p = playerRef.current;
      if (!p || currentItemRef.current !== item) return;
      let ok = false;
      try {
        const pl = p.getPlaylist?.();
        ok = Array.isArray(pl) && pl.length > 1;
      } catch {
        ok = false;
      }
      if (!ok) {
        setNotice('Mix/Radio YouTube tidak bisa dimuat di pemutar tertanam — memutar lagu ini saja. Simpan sebagai Playlist biasa agar lanjut otomatis.');
        loadItem(p, { type: 'video', id: item.fallbackVideo });
      } else {
        setNotice('Mode Radio Mix aktif — lagu berikutnya otomatis.');
      }
    }, 6000);
  }, [loadItem]);

  // Watchdog: pastikan lagu lanjut walau event ENDED terlewat / player macet
  useEffect(() => {
    const timer = setInterval(() => {
      const p = playerRef.current;
      if (!p || !wantPlayingRef.current) return;
      let st;
      try {
        st = p.getPlayerState?.();
      } catch {
        return;
      }
      if (st === 0) {
        tryAdvance('ended');
        return;
      }
      if (st === 1 || st === 3) {
        stuckTicksRef.current = 0;
        return;
      }
      if (st === 2) {
        try {
          const dur = p.getDuration?.() || 0;
          const cur = p.getCurrentTime?.() || 0;
          if (dur > 0 && cur >= dur - 1.2) {
            tryAdvance('stalled-end');
            return;
          }
        } catch {
          // ignore
        }
      }
      if (st === -1 || st === 5) {
        stuckTicksRef.current += 1;
        if (stuckTicksRef.current === 4) {
          try {
            p.playVideo?.();
          } catch {
            // ignore
          }
        } else if (stuckTicksRef.current >= 8) {
          stuckTicksRef.current = 0;
          tryAdvance('stuck');
        }
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [tryAdvance]);

  const ensurePlayer = useCallback(
    async (item) => {
      if (playerRef.current) return playerRef.current;
      const YT = await loadYtApi();
      return new Promise((resolve) => {
        const iframe = document.createElement('iframe');
        iframe.src = buildEmbedSrc(item);
        iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
        iframe.allowFullscreen = true;
        iframe.style.cssText = 'width:100%;height:100%;border:0;';
        hostRef.current.innerHTML = '';
        hostRef.current.appendChild(iframe);

        const player = new YT.Player(iframe, {
          events: {
            onReady: () => {
              playerRef.current = player;
              player.setVolume(volumeRef.current);
              try {
                player.setLoop(loopRef.current);
              } catch {
                // ignore
              }
              resolve(player);
            },
            onStateChange: (e) => {
              // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
              if (e.data === 1) {
                setPlaying(true);
                errorStreakRef.current = 0;
                stuckTicksRef.current = 0;
                try {
                  const vdata = player.getVideoData?.() || {};
                  let urlVid = '';
                  try {
                    const m = String(player.getVideoUrl?.() || '').match(/[?&]v=([A-Za-z0-9_-]{11})/);
                    if (m) urlVid = m[1];
                  } catch {
                    // ignore
                  }
                  const fallbackVid =
                    urlVid ||
                    (currentItemRef.current?.type === 'video' ? currentItemRef.current.id : '') ||
                    currentVideoIdRef.current;
                  const vid = vdata.video_id || fallbackVid || '';
                  const vtitle = vdata.title || '';
                  if (vtitle) setTitle(vtitle);
                  if (vid && vid.length === 11) {
                    currentVideoIdRef.current = vid;
                    if (!playedIdsRef.current.includes(vid)) {
                      playedIdsRef.current = [...playedIdsRef.current.slice(-39), vid];
                    }
                    // Pre-fetch rekomendasi lagu baru diam-diam di background
                    if (autoRecoRef.current && recoQueueRef.current.length < 4) {
                      fetchRecommendations(vid, vtitle);
                    }
                  }
                  const pl = player.getPlaylist?.();
                  const idx = player.getPlaylistIndex?.();
                  setTrackInfo(
                    autoRecoRef.current
                      ? `Radio`
                      : Array.isArray(pl) && pl.length > 1
                        ? `${idx + 1}/${pl.length}`
                        : ''
                  );
                } catch {
                  // ignore
                }
              } else if (e.data === 2) {
                setPlaying(false);
              } else if (e.data === 0) {
                setPlaying(false);
                tryAdvance('ended');
              }
            },
            onError: () => {
              errorStreakRef.current += 1;
              if (errorStreakRef.current <= 6) {
                setNotice('Lagu dibatasi pemilik, otomatis lanjut lagu berikutnya...');
                setTimeout(() => {
                  lastAdvanceRef.current = 0;
                  tryAdvance('error');
                }, 800);
              } else {
                setPlaying(false);
                setNotice('Beberapa lagu di playlist ini dibatasi embed oleh YouTube.');
              }
            },
          },
        });
      });
    },
    [tryAdvance]
  );

  const playItem = useCallback(
    async (rawItem) => {
      setNotice('');
      let item = rawItem;
      if (rawItem.wasRadioMix) {
        item = { ...rawItem, type: 'playlist', id: `RD${rawItem.id}`, fallbackVideo: rawItem.id };
        setNotice('Mencoba mode Radio Mix YouTube...');
      }
      wantPlayingRef.current = true;
      currentItemRef.current = item;
      setActivePresetId(rawItem.id || null);
      stuckTicksRef.current = 0;
      errorStreakRef.current = 0;
      playedIndicesRef.current = new Set();

      // Langsung pre-fetch rekomendasi dari video ID yang diputar tanpa menunggu getVideoData()
      const seedVid = rawItem.type === 'video' ? rawItem.id : item.fallbackVideo || '';
      if (seedVid && seedVid.length === 11) {
        currentVideoIdRef.current = seedVid;
        if (!playedIdsRef.current.includes(seedVid)) {
          playedIdsRef.current = [...playedIdsRef.current.slice(-39), seedVid];
        }
        if (autoRecoRef.current && recoQueueRef.current.length < 4) {
          fetchRecommendations(seedVid, rawItem.name || '');
        }
      }

      if (playerRef.current) {
        loadItem(playerRef.current, item);
      } else {
        await ensurePlayer(item);
      }
      scheduleMixCheck(item);
    },
    [ensurePlayer, loadItem, scheduleMixCheck]
  );

  const handlePlayUrl = (e) => {
    e.preventDefault();
    const item = parseYoutube(urlInput);
    if (!item) {
      setNotice('Link tidak valid. Tempel link YouTube / YouTube Music (ada v= atau list=).');
      return;
    }
    playItem(item);
  };

  const handleSavePreset = () => {
    const item = parseYoutube(urlInput);
    if (!item) {
      setNotice('Link tidak valid.');
      return;
    }
    const next = [
      ...presets,
      {
        name: nameInput.trim() || title || 'Playlist',
        type: item.type,
        id: item.id,
        ...(item.wasRadioMix ? { wasRadioMix: true } : {}),
      },
    ];
    onChangePresets?.(next);
    setNameInput('');
    setUrlInput('');
    setNotice('Tersimpan permanen & sinkron ke MySQL.');
  };

  const togglePlay = () => {
    const p = playerRef.current;
    if (!p) {
      if (presets.length > 0) {
        playItem(presets[0]);
      } else {
        setExpanded(true);
      }
      return;
    }
    if (playing) {
      wantPlayingRef.current = false;
      p.pauseVideo();
    } else {
      wantPlayingRef.current = true;
      p.playVideo();
    }
  };

  const handleNext = () => {
    const p = playerRef.current;
    if (!p) return;
    wantPlayingRef.current = true;
    lastAdvanceRef.current = 0;
    tryAdvance('manual');
  };

  const handlePrev = () => {
    const p = playerRef.current;
    if (!p) return;
    wantPlayingRef.current = true;
    if (currentItemRef.current?.type === 'playlist') {
      try {
        p.previousVideo();
        return;
      } catch {
        // fallback
      }
    }
    if (presets.length > 1) {
      const curIdx = presets.findIndex((x) => x.id === activePresetId);
      const prevIdx = curIdx > 0 ? curIdx - 1 : presets.length - 1;
      playItem(presets[prevIdx]);
    }
  };

  return (
    <div className="flex flex-col items-end gap-2">
      {/* Saat dikecilkan, panel tetap ukuran penuh di dalam layar (hampir transparan) supaya
          YouTube/Chrome tidak menghentikan atau men-throttle perpindahan lagu otomatis */}
      <div
        className="bento-card w-[min(24rem,calc(100vw-1.5rem))] p-3 flex flex-col gap-2.5"
        style={
          expanded
            ? { backgroundColor: 'var(--bg-card-elevated)' }
            : {
                backgroundColor: 'var(--bg-card-elevated)',
                position: 'fixed',
                right: 0,
                bottom: 0,
                opacity: 0.015,
                pointerEvents: 'none',
              }
        }
        aria-hidden={!expanded}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold inline-flex items-center gap-1.5">
            <Music2 className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            YouTube Music
            <span className="text-[10px] font-normal" style={{ color: 'var(--text-muted)' }}>
              {autoRecommend ? `· Radio Auto (${recoCount})` : '· Playlist'}
            </span>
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
            placeholder="Tempel link Playlist (PL...) / Video YT Music"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            className="bento-inset px-2.5 py-1.5 text-xs outline-none"
            required
          />
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              placeholder="Nama playlist (untuk simpan)"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="bento-inset flex-1 min-w-0 px-2.5 py-1.5 text-xs outline-none"
            />
            <button
              type="button"
              onClick={handleSavePreset}
              className="p-1.5 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
              title="Simpan permanen ke MySQL"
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

        {notice && (
          <p className="text-[11px]" style={{ color: 'var(--accent-primary)' }}>
            {notice}
          </p>
        )}

        {/* Video area (min 16:9, ≥200px tinggi sesuai syarat YouTube) */}
        <div className="w-full rounded-lg overflow-hidden bg-black" style={{ aspectRatio: '16 / 9' }}>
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
            {trackInfo ? `[${trackInfo}] ` : ''}
            {title || '—'}
          </p>
          <div className="flex items-center gap-0.5">
            {currentVideoIdRef.current && (
              <button
                type="button"
                onClick={() => {
                  const vid = currentVideoIdRef.current;
                  if (!vid || presets.some((p) => p.id === vid)) return;
                  onChangePresets?.([...presets, { name: title || 'Lagu Radio', type: 'video', id: vid }]);
                  setNotice('Lagu disimpan ke Favorit MySQL.');
                }}
                className="p-1.5 cursor-pointer opacity-75 hover:opacity-100"
                style={{ color: 'var(--accent-sawah)' }}
                title="Simpan lagu yang sedang diputar ke Favorit"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const nextVal = !autoRecommend;
                setAutoRecommend(nextVal);
                if (nextVal && currentVideoIdRef.current && recoQueueRef.current.length < 3) {
                  fetchRecommendations(currentVideoIdRef.current, title);
                }
              }}
              className="p-1.5 cursor-pointer"
              style={{ color: autoRecommend ? 'var(--accent-primary)' : 'var(--text-muted)' }}
              title={autoRecommend ? 'Radio Rekomendasi Otomatis AKTIF (cari lagu baru)' : 'Mode Playlist saja'}
            >
              <Radio className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShuffle((v) => !v)}
              className="p-1.5 cursor-pointer"
              style={{ color: shuffle ? 'var(--accent-primary)' : 'var(--text-muted)' }}
              title={shuffle ? 'Acak aktif (Radio)' : 'Urut biasa'}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setRadioLoop((v) => !v)}
              className="p-1.5 cursor-pointer"
              style={{ color: radioLoop ? 'var(--accent-primary)' : 'var(--text-muted)' }}
              title={radioLoop ? 'Auto-Next & Loop aktif' : 'Auto-Next mati'}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={handlePrev} className="p-1.5 cursor-pointer opacity-80 hover:opacity-100">
              <SkipBack className="w-4 h-4" />
            </button>
            <button type="button" onClick={togglePlay} className="p-1.5 cursor-pointer" style={{ color: 'var(--accent-primary)' }}>
              {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </button>
            <button type="button" onClick={handleNext} className="p-1.5 cursor-pointer opacity-80 hover:opacity-100">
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
            {presets.map((p) => {
              const isActive = activePresetId === p.id;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border"
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: isActive ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => playItem(p)}
                    className="text-xs truncate text-left flex-1 cursor-pointer"
                    style={{ color: isActive ? 'var(--accent-primary)' : 'var(--text-primary)' }}
                  >
                    {p.type === 'playlist' ? '▶ ' : p.wasRadioMix ? '📻 ' : '♪ '}
                    {p.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangePresets?.(presets.filter((x) => x.id !== p.id))}
                    className="opacity-45 hover:opacity-100 cursor-pointer"
                    style={{ color: 'var(--accent-danger)' }}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Collapsed pill */}
      {!expanded && (
        <div
          className="inline-flex items-center gap-1 pl-3 pr-1.5 py-1.5 rounded-full border"
          style={{ backgroundColor: 'var(--bg-card-elevated)', borderColor: 'var(--border-strong)' }}
        >
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex items-center gap-2 cursor-pointer max-w-[10rem]"
            title="Buka pemutar musik"
          >
            <Music2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
              {trackInfo ? `${trackInfo} · ` : ''}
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
          <button
            type="button"
            onClick={handleNext}
            className="p-1 cursor-pointer opacity-75 hover:opacity-100"
            title="Lagu berikutnya"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
