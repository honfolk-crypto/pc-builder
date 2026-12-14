import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { PRODUCT_CATS, type ProductCat } from '../lib/productCats';
import { PartImage } from './PartImage';

/**
 * The Products item in the site header: a dropdown listing every category, so visitors can jump straight to one.
 * Opens on hover with a mouse, and on click or tap; closes on Escape, a click outside, or choosing a link.
 */
export function ProductsMenu({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const leave = useRef<ReturnType<typeof setTimeout>>();
  const { pathname } = useLocation();
  const active = pathname === '/products' || pathname.startsWith('/products/');

  // Close after moving to another page.
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => wrap.current && !wrap.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    if (trigger.current?.matches(':focus-visible')) wrap.current?.querySelector<HTMLElement>('.pmenu a')?.focus();
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  // Hover only for a real mouse; touch screens open it with a tap.
  const hover = (on: boolean) => (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(leave.current);
    if (on) setOpen(true);
    else leave.current = setTimeout(() => setOpen(false), 180);
  };

  const group = (g: ProductCat['group']) => PRODUCT_CATS.filter((c) => c.group === g);
  const item = (c: ProductCat) => (
    <Link key={c.key} to={`/products/${c.path}`} className="pmenu-item" onClick={() => setOpen(false)}>
      <PartImage part={{ category: c.key, name: c.label, image: null }} size={26} />
      <span>{c.label}</span>
    </Link>
  );

  return (
    <div className={`menuwrap pmenu-wrap ${className}`} ref={wrap} onPointerEnter={hover(true)} onPointerLeave={hover(false)}>
      <button
        ref={trigger}
        className={`navlink pmenu-btn${active ? ' active' : ''}`}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        Products <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <nav className="menu pmenu" aria-label="Product categories">
          <div className="pmenu-col">
            <div className="pmenu-head">Core components</div>
            {group('core').map(item)}
          </div>
          <div className="pmenu-col">
            <div className="pmenu-head">Fans, displays and software</div>
            {group('more').map(item)}
            <Link to="/price-history" className="pmenu-all" onClick={() => setOpen(false)}>Price history and deals →</Link>
            <Link to="/products" className="pmenu-all" onClick={() => setOpen(false)}>Browse all products →</Link>
          </div>
        </nav>
      )}
    </div>
  );
}
