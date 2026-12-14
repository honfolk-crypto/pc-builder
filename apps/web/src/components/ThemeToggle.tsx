import { useEffect, useState } from 'react';
import { Menu } from './Menu';

type Theme = 'auto' | 'light' | 'dark';
const KEY = 'pcb-theme';
const ORDER: Theme[] = ['light', 'dark', 'auto'];
const NAME: Record<Theme, string> = { light: 'Light', dark: 'Dark', auto: 'Same as my device' };
const HINT: Record<Theme, string> = {
  light: 'Always light',
  dark: 'Always dark',
  auto: "Follows your computer or phone's light or dark setting",
};

const read = (): Theme => {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'auto';
  } catch {
    return 'auto';
  }
};

/** Sets data-theme on <html> before React renders, so the page doesn't flash the wrong colours. */
export function applyStoredTheme() {
  const t = read();
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}

function ThemeIcon({ theme }: { theme: Theme }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
      {theme === 'light' ? (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      ) : theme === 'dark' ? (
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      ) : (
        <>
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <path d="M8 20h8M12 16v4" />
        </>
      )}
    </svg>
  );
}

function useTheme() {
  const [theme, setTheme] = useState<Theme>(read);
  useEffect(() => {
    if (theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    try {
      if (theme === 'auto') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, theme);
    } catch {
      /* private browsing: the choice lasts until the page closes */
    }
  }, [theme]);
  return [theme, setTheme] as const;
}

/**
 * Picks light, dark or "same as my device" (which follows the computer's or phone's own setting).
 * In the app bar it is a small menu that names each choice; with `inline` it is a row of three buttons,
 * for use inside another menu. The choice is kept in this browser only.
 */
export function ThemeToggle({ className = '', inline = false }: { className?: string; inline?: boolean }) {
  const [theme, setTheme] = useTheme();

  if (inline) {
    return (
      <div className={`theme-row ${className}`} role="group" aria-label="Colour theme">
        <span className="menu-label">Colours</span>
        <div className="theme-seg">
          {ORDER.map((t) => (
            <button
              key={t}
              type="button"
              className={theme === t ? 'on' : ''}
              aria-pressed={theme === t}
              title={HINT[t]}
              onClick={(e) => {
                e.stopPropagation(); // keep the surrounding menu open so the change is visible
                setTheme(t);
              }}
            >
              <ThemeIcon theme={t} />
              {t === 'auto' ? 'Device' : NAME[t]}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <Menu label={`Colours: ${NAME[theme].toLowerCase()}. Change`} className={`theme-menu ${className}`} icon={<ThemeIcon theme={theme} />}>
      <div className="menu-note">Colours</div>
      {ORDER.map((t) => (
        <button key={t} type="button" className={`theme-opt${theme === t ? ' on' : ''}`} aria-pressed={theme === t} onClick={() => setTheme(t)}>
          <ThemeIcon theme={t} />
          <span>
            {NAME[t]}
            <small>{HINT[t]}</small>
          </span>
          {theme === t && (
            <svg className="ico tick" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m5 12 5 5 9-10" />
            </svg>
          )}
        </button>
      ))}
    </Menu>
  );
}
