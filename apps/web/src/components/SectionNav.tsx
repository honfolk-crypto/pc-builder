import { useEffect, useState } from 'react';
import { Money } from './Money';
import { totalNote, totalSourceShort, totalSourceTiny, type BuildTotal } from '../lib/total';

export interface NavItem { id: string; label: string; badge?: string; tone?: 'ok' | 'bad' }

/** Sticky jump links to each part of the page. The one in view is highlighted. */
export function SectionNav({ items, total }: { items: NavItem[]; total: BuildTotal | null }) {
  const [active, setActive] = useState(items[0]?.id ?? '');
  const ids = items.map((i) => i.id).join(',');
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const els = ids.split(',').map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
      // A pinned column (the preview on wide screens) is always on screen, so it only wins when reached by tapping.
      const flow = els
        .filter((el) => getComputedStyle(el).position !== 'sticky')
        .map((el) => ({ el, top: el.getBoundingClientRect().top }))
        .sort((a, b) => a.top - b.top);
      if (!flow.length) return;
      const doc = document.documentElement;
      if (window.scrollY < 40) return setActive(flow[0]!.el.id);
      if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) return setActive(flow[flow.length - 1]!.el.id);
      const line = 140;
      let current = flow[0]!.el;
      for (const f of flow) if (f.top <= line) current = f.el;
      setActive(current.id);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(raf);
    };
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
        {total && total.cents > 0 && (
          <div className="subtotal" aria-label="Estimated total" title={totalNote(total)}>
            <span className="hint">Total</span> <b><Money cents={total.cents} /></b>
            <span className="subtotal-src hint small hide-sm-src">{totalSourceShort(total.sources)}</span>
            <span className="subtotal-src hint small show-sm-src">{totalSourceTiny(total.sources)}</span>
          </div>
        )}
      </div>
    </nav>
  );
}
