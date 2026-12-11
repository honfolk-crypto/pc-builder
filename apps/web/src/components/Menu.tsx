import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * A button that opens a small panel of actions. Closes on Escape, on a click outside,
 * and after any button inside it is pressed.
 */
export function Menu({ label, icon, children, className = '' }: { label: string; icon?: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => wrap.current && !wrap.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    // Move focus into the menu when it was opened from the keyboard.
    if (document.activeElement === trigger.current && trigger.current?.matches(':focus-visible')) {
      wrap.current?.querySelector<HTMLElement>('.menu button:not([disabled]),.menu input,.menu select')?.focus();
    }
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div className={`menuwrap ${className}`} ref={wrap}>
      <button ref={trigger} className={icon ? 'ghost icon' : ''} aria-haspopup="true" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen((o) => !o)}>
        {icon ?? <>{label} <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></>}
      </button>
      {open && (
        <div className="menu" onClick={(e) => (e.target as Element).closest('button') && setOpen(false)} onChange={(e) => (e.target as Element).tagName === 'SELECT' && setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}
