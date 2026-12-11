import { useEffect, useState } from 'react';

/**
 * A short message that slides up at the bottom of the screen. Good news fades out by itself;
 * problems stay until closed so they aren't missed.
 */
export function Toast({ text, bad, busy, onClose }: { text: string; bad?: boolean; busy?: boolean; onClose: () => void }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (bad || busy || paused) return;
    // Longer messages stay up longer: about 4 s plus a little per word.
    const ms = Math.min(12000, 4000 + text.split(/\s+/).length * 180);
    const t = setTimeout(onClose, ms);
    return () => clearTimeout(t);
  }, [text, bad, busy, paused, onClose]);
  return (
    <div className="toasts" aria-live={bad ? 'assertive' : 'polite'}>
      <div
        className={`toast${bad ? ' bad' : ''}`}
        role={bad ? 'alert' : 'status'}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        {busy ? <span className="spinner" aria-hidden="true" /> : <span className="toast-dot" aria-hidden="true">{bad ? '!' : '✓'}</span>}
        <span className="toast-text">{text}</span>
        {!busy && (
          <button className="ghost icon" onClick={onClose} aria-label="Dismiss message" title="Dismiss">
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        )}
      </div>
    </div>
  );
}
