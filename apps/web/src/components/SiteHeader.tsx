import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { api } from '../api';
import { ProductsMenu } from './ProductsMenu';
import { ThemeToggle } from './ThemeToggle';

/** The app bar for pages other than the builder: the logo and the Builder, Products, Gallery and Price history links on the left, the colour theme menu on the right. */
export function SiteHeader({ children, hideLogin = false }: { children?: ReactNode; hideLogin?: boolean }) {
  // A "Log in" link for visitors who aren't logged in, and an "Account" link once they are.
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (hideLogin) return;
    let live = true;
    api.me().then((r) => live && setLoggedIn(!!r.user), () => {});
    return () => { live = false; };
  }, [hideLogin]);
  const next = encodeURIComponent(pathname + search);
  return (
    <header className="top">
      <Link className="brand" to="/">
        <span className="logo" aria-hidden="true">
          <svg viewBox="0 0 32 32"><path className="bubble" d="M9 3h14a7 7 0 0 1 7 7v8a7 7 0 0 1-7 7H14.5l-6 5.2a.8.8 0 0 1-1.3-.7l.6-4.6A7 7 0 0 1 2 18v-8a7 7 0 0 1 7-7z" /><path className="tick" d="M9.5 14.5l4.3 4.3 8.7-9" /></svg>
        </span>
        <span><h1>pick me mate</h1><small>See your dream PC before you buy a thing</small></span>
      </Link>
      <nav className="sitenav" aria-label="Site">
        <NavLink to="/" end className="navlink">Builder</NavLink>
        <ProductsMenu />
        <NavLink to="/builds" end className="navlink">Gallery</NavLink>
        <NavLink to="/price-history" end className={({ isActive }) => `navlink hide-sm${isActive ? ' active' : ''}`}>Price history</NavLink>
      </nav>
      <div className="actions">
        {children}
        {loggedIn === false && <Link className="btn" to={`/login?next=${next}`}>Log in</Link>}
        {loggedIn && pathname !== '/account' && <Link className="btn" to="/account">Account</Link>}
        <ThemeToggle />
      </div>
    </header>
  );
}
