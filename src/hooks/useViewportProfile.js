import { useState, useEffect } from 'react';

function computeProfile() {
  const width = window.innerWidth || 1280;
  const height = window.innerHeight || 800;
  const isLandscape = width >= height;

  let mode = 'mobile';
  if (width >= 1180 && height >= 760) {
    mode = 'desktop-fit';
  } else if (width >= 900 && isLandscape) {
    mode = 'compact-landscape';
  } else if (width >= 640) {
    mode = 'tablet-portrait';
  }

  // Hanya kunci 1 layar penuh (tanpa scroll halaman) bila tinggi cukup lega
  const lockViewport =
    mode === 'desktop-fit' || (mode === 'compact-landscape' && height >= 690);
  const compact = true;

  return {
    width,
    height,
    isLandscape,
    mode,
    lockViewport,
    compact,
  };
}

export function useViewportProfile() {
  const [profile, setProfile] = useState(computeProfile);

  useEffect(() => {
    let rafId = null;
    const handleResize = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        setProfile((prev) => {
          const next = computeProfile();
          if (
            prev.mode === next.mode &&
            prev.lockViewport === next.lockViewport &&
            prev.compact === next.compact &&
            Math.abs(prev.width - next.width) < 20 &&
            Math.abs(prev.height - next.height) < 20
          ) {
            return prev;
          }
          return next;
        });
      });
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  return profile;
}
