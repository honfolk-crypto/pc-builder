import { useEffect, useRef, useState, type RefObject } from 'react';

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Open dialogs, newest last: only the top one answers Escape and Tab when one opens over another. */
const stack: object[] = [];

/**
 * Dialog behaviour shared by every pop-up: Escape closes it (unless `locked`), Tab stays inside it,
 * the page behind doesn't scroll, and focus goes back to where it was when the dialog closes.
 */
export function useDialog(box: RefObject<HTMLElement>, onClose: () => void, locked = false) {
  const close = useRef(onClose);
  close.current = onClose;
  const lock = useRef(locked);
  lock.current = locked;
  // Read during the first render, before any effect inside the dialog moves focus.
  const [before] = useState(() => (typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null)));

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Focus the first field, or the dialog itself, unless something inside already has focus.
    const el = box.current;
    if (el && !el.contains(document.activeElement)) {
      const first = el.querySelector<HTMLElement>('input:not([type=checkbox]):not([disabled]),select,textarea') ?? el;
      if (first === el && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
      first.focus({ preventScroll: true });
    }
    const me = {};
    stack.push(me);
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== me) return;
      if (e.key === 'Escape' && !lock.current) {
        e.stopPropagation();
        close.current();
      } else if (e.key === 'Tab' && box.current) {
        const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => n.offsetParent !== null);
        if (!items.length) return;
        const first = items[0]!;
        const last = items[items.length - 1]!;
        if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(me), 1);
      document.body.style.overflow = overflow;
      if (before && document.contains(before)) before.focus({ preventScroll: true });
    };
  }, [box, before]);
}
