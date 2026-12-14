import { useSyncExternalStore } from 'react';

/**
 * The AI photo on show in the 3D view, kept here so the share dialog can offer it as the gallery cover.
 * It lives only for this visit; nothing is uploaded until the owner shares the build.
 */
let current: string | null = null;
const listeners = new Set<() => void>();

export function setCoverCandidate(image: string | null) {
  if (image === current) return;
  current = image;
  listeners.forEach((f) => f());
}

export function useCoverCandidate(): string | null {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => current,
  );
}

/** Shrink a picture (data URL or uploaded file) to a JPEG no wider or taller than `max` pixels, for upload. */
export async function shrinkPicture(src: string | Blob, max = 1200, quality = 0.85): Promise<string> {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(img.naturalWidth * scale));
    cv.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const g = cv.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', quality);
  } finally {
    if (typeof src !== 'string') URL.revokeObjectURL(url);
  }
}
