import type { Category, Part } from '@pcbuilder/shared';
import { useState } from 'react';

/** Simple line drawings shown when a part has no picture (or it fails to load). 48×48 viewBox. */
const ICONS: Record<Category, JSX.Element> = {
  case: (
    <>
      <rect x="12" y="4" width="24" height="40" rx="2" />
      <circle cx="24" cy="16" r="5" />
      <circle cx="24" cy="31" r="5" />
    </>
  ),
  mobo: (
    <>
      <rect x="6" y="6" width="36" height="36" rx="2" />
      <rect x="18" y="12" width="12" height="12" />
      <path d="M34 10v20M38 10v20M10 32h20M10 37h20" />
    </>
  ),
  cpu: (
    <>
      <rect x="12" y="12" width="24" height="24" rx="2" />
      <rect x="18" y="18" width="12" height="12" />
      <path d="M17 6v6M24 6v6M31 6v6M17 36v6M24 36v6M31 36v6M6 17h6M6 24h6M6 31h6M36 17h6M36 24h6M36 31h6" />
    </>
  ),
  cool: (
    <>
      <circle cx="24" cy="24" r="17" />
      <circle cx="24" cy="24" r="3" />
      <path d="M24 21c-2-6 1-10 6-11M27 24c6-2 10 1 11 6M24 27c2 6-1 10-6 11M21 24c-6 2-10-1-11-6" />
    </>
  ),
  ram: (
    <>
      <rect x="4" y="16" width="40" height="14" rx="1" />
      <path d="M9 20h6v6H9zM18 20h6v6h-6zM27 20h6v6h-6zM36 20h4v6h-4zM8 30v4M14 30v4M20 30v4M28 30v4M34 30v4M40 30v4" />
    </>
  ),
  fan: (
    <>
      <rect x="6" y="6" width="36" height="36" rx="4" />
      <circle cx="24" cy="24" r="14" />
      <circle cx="24" cy="24" r="3" />
      <path d="M24 21c-1-5 1-8 5-9M27 24c5-1 8 1 9 5M24 27c1 5-1 8-5 9M21 24c-5 1-8-1-9-5" />
    </>
  ),
  os: (
    <>
      <rect x="6" y="6" width="36" height="36" rx="4" />
      <path d="M12 12h11v11H12zM25 12h11v11H25zM12 25h11v11H12zM25 25h11v11H25z" />
    </>
  ),
  mon: (
    <>
      <rect x="4" y="8" width="40" height="26" rx="2" />
      <path d="M24 34v6M16 42h16" />
    </>
  ),
  gpu: (
    <>
      <rect x="4" y="12" width="40" height="22" rx="2" />
      <circle cx="16" cy="23" r="7" />
      <circle cx="32" cy="23" r="7" />
      <path d="M8 34v4h16v-4" />
    </>
  ),
  stor: (
    <>
      <rect x="4" y="17" width="40" height="14" rx="1" />
      <rect x="10" y="20" width="9" height="8" />
      <rect x="22" y="20" width="9" height="8" />
      <path d="M40 21v6" />
    </>
  ),
  psu: (
    <>
      <rect x="6" y="10" width="36" height="28" rx="2" />
      <circle cx="20" cy="24" r="9" />
      <path d="M20 15v18M11 24h18M34 16v4M34 26v6" />
    </>
  ),
};

/** Only show pictures we host (/parts/...) or from an https address. */
const safeSrc = (src: string | null | undefined) => (src && (/^\/parts\/(?:[a-z]+\/)?[\w.-]+$/.test(src) || /^https:\/\//.test(src)) ? src : null);

export function PartImage({ part, size = 56 }: { part: Pick<Part, 'category' | 'name' | 'image'>; size?: number }) {
  const [broken, setBroken] = useState(false);
  const src = broken ? null : safeSrc(part.image);
  return (
    <span className="pimg" style={{ width: size, height: size }}>
      {src ? (
        <img src={src} alt={part.name} loading="lazy" onError={() => setBroken(true)} />
      ) : (
        <svg viewBox="0 0 48 48" role="img" aria-label="No picture yet">
          {ICONS[part.category]}
        </svg>
      )}
    </span>
  );
}
