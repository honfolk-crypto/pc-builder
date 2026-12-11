import { useEffect, useState } from 'react';
import { Money } from './Money';

export interface NavItem { id: string; label: string; badge?: string; tone?: 'ok' | 'bad' }

/** Sticky jump links to each part of the page. The one in view is highlighted. */
export function SectionNav({ items, total }: { items: NavItem[]; total: number | null }) {
  const [active, setActive] = useState(items[0]?.id ?? '');
  const ids = items.map((i) => i.id).join(',');
  useEffect(() => {
    const els = ids.split(',').map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    if (!('IntersectionObserver' in window) || !els.length) return;
    const seen = new Map<string, number>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0);
        // The topmost section that is at least partly in the reading band wins.
        const first = window.scrollY < 40 ? els[0] : els.find((el) => (seen.get(el.id) ?? 0) > 0);
        if (first) setActive(first.id);
      },
      { rootMargin: '-120px 0px -45% 0px', threshold: [0, 0.01, 0.25] },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ids]);

  const go = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    setActive(id);
    el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <nav className="subnav" aria-label="Sections">
      <div className="subnav-in">
        <div className="chips">
          {items.map((i) => (
            <a
              key={i.id}
              href={`#${i.id}`}
              className={i.id === active ? 'chip on' : 'chip'}
              aria-current={i.id === active ? 'true' : undefined}
              onClick={(e) => { e.preventDefault(); go(i.id); }}
            >
              {i.label}
              {i.badge && <span className={`badge ${i.tone ?? ''}`}>{i.badge}</span>}
            </a>
          ))}
        </div>
        {total && <div className="subtotal" aria-label="Estimated total"><span className="hint">Total</span> <b><Money cents={total} /></b></div>}
      </div>
    </nav>
  );
}
