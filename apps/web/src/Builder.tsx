import { AMAZON_AU_TAG, AMAZON_DISCLOSURE, buildNotes, buildWarnings, CATEGORIES, fanCount, checkCompat, estimatePower, PRESET_BUILDS, currentSlug, withCurrentParts, type Category, type PartDto, type PresetBuild } from '@pcbuilder/shared';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, type SavedBuild, type User } from './api';
import { buildMarkdown } from './format';
import { AddCaseDialog } from './components/AddCaseDialog';
import { AuthDialog } from './components/AuthDialog';
import { VerifyEmailNotice } from './components/AuthForms';
import { BuildsDialog } from './components/BuildsDialog';
import { ShareDialog } from './components/ShareDialog';
import { Compat } from './components/Compat';
import { FanEditor } from './components/FanEditor';
import { ThemeToggle } from './components/ThemeToggle';
import { Menu } from './components/Menu';
import { ProductsMenu } from './components/ProductsMenu';
import { Toast } from './components/Toast';
import { SectionNav, type NavItem } from './components/SectionNav';
import { buildTotal } from './lib/total';
import { useFanCatalog } from './lib/fanCatalog';
import { PartsTable } from './components/PartsTable';
import { PartDetails } from './components/PartDetails';
import { Picker } from './components/Picker';
import { PriceKey } from './components/PriceCompare';
import { PowerUse } from './components/PowerUse';
import { Preview } from './components/Preview';
import { getCategory, refreshCatalog } from './lib/catalog';
import { loadBuildParts } from './lib/loadBuild';
import { draftFor, keepDraft, readStored } from './lib/draft';
import { boardEffect, initialState, reducer, toBuildData, toResolved, type Parts } from './store';

/** A cog, for the Account settings link. */
const GEAR_ICON = 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z';

/** The build behind "Try a sample build" on the welcome card. */
const SAMPLE_BUILD = PRESET_BUILDS.find((b) => /1440p/.test(b.name)) ?? PRESET_BUILDS[0]!;

type Dialog = null | { kind: 'pick'; cat: Category; extraDrive?: boolean } | { kind: 'auth'; then?: 'addCase' | 'share' } | { kind: 'builds' } | { kind: 'addCase' } | { kind: 'share'; build: SavedBuild };

export function Builder() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Coming back from the Products or Gallery pages: carry on with the build that was on screen.
  const [kept] = useState(() => draftFor(pathname));
  // Coming back another day: the build left in this browser, put back even if it was never saved.
  const [stored] = useState(() => (kept ? null : readStored()));
  const [restoring, setRestoring] = useState(() => !slug && !!stored);
  const [state, dispatch] = useReducer(reducer, kept?.state ?? initialState);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [user, setUser] = useState<User | null>(null);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [name, setName] = useState(kept?.name ?? 'My build');
  const [saved, setSaved] = useState<{ slug: string; owned: boolean } | null>(kept?.saved ?? null);
  /** The saved build as the server has it, with its gallery listing. */
  const [savedBuild, setSavedBuild] = useState<SavedBuild | null>(kept?.savedBuild ?? null);
  /** A saved build put back from the kept copy, so it isn't fetched again (that would drop unsaved changes). */
  const restored = useRef<string | null>(kept && slug ? slug : null);
  /** The saved build that has finished loading, so a part added from the Products page lands after it, not under it. */
  const [loadedSlug, setLoadedSlug] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const justSaved = useRef<string | null>(null);
  const sideRef = useStickySide();
  const [search, setSearch] = useSearchParams();

  useEffect(() => { api.me().then((r) => { setUser(r.user); setEmailEnabled(!!r.emailEnabled); }, () => {}); }, []);

  // Open a shared or saved build from /b/:slug.
  useEffect(() => {
    if (restored.current && restored.current !== slug) restored.current = null;
    if (restored.current) return;
    if (!slug) { setSaved(null); setSavedBuild(null); return; }
    if (justSaved.current === slug) { justSaved.current = null; return; }
    let alive = true;
    setLoading(true);
    setMessage(null);
    (async () => {
      try {
        const got = await api.getBuild(slug);
        // Changes made here after the last save, and kept in this browser, win over the saved copy.
        const local = stored && stored.path === `/b/${slug}` && stored.at > Date.parse(got.updatedAt) ? stored : null;
        const b = { ...got, name: local?.name ?? got.name, data: withCurrentParts(local?.data ?? got.data) };
        const { parts, extra } = await loadBuildParts(b.data);
        if (!alive) return;
        dispatch({ type: 'load', parts, extra, radPos: b.data.radPos, radTubes: b.data.radTubes, gpuMount: b.data.gpuMount, fans: b.data.fans, lcd: b.data.lcd });
        setName(b.name);
        if (local) setMessage({ text: 'Welcome back. Your changes since the last save are still here.' });
        setSaved({ slug: b.slug, owned: b.owned });
        setSavedBuild(got);
      } catch (e) {
        if (alive) setMessage({ text: e instanceof Error ? e.message : 'Could not open that build', bad: true });
      } finally {
        if (alive) { setLoading(false); setLoadedSlug(slug); }
      }
    })();
    return () => { alive = false; };
  }, [slug, user?.id]);

  // Put back the build left in this browser last time, if the builder opens at / with nothing else to show.
  useEffect(() => {
    if (!restoring || !stored) return;
    let alive = true;
    setLoading(true);
    (async () => {
      try {
        const data = withCurrentParts(stored.data);
        const { parts, extra } = await loadBuildParts(data);
        if (!alive) return;
        dispatch({ type: 'load', parts, extra, radPos: data.radPos, radTubes: data.radTubes, gpuMount: data.gpuMount, fans: data.fans, lcd: data.lcd });
        setName(stored.name || 'My build');
        const savedSlug = stored.saved && /^\/b\/[\w-]+$/.test(stored.path) ? stored.saved.slug : null;
        if (savedSlug) {
          // It was a saved build: carry on with it there, without fetching the saved copy over these changes.
          restored.current = savedSlug;
          setSaved(stored.saved);
          navigate({ pathname: `/b/${savedSlug}`, search: window.location.search }, { replace: true });
          api.getBuild(savedSlug).then((b) => { if (alive) { setSavedBuild(b); setSaved({ slug: b.slug, owned: b.owned }); } }, () => {});
        }
        setMessage({ text: 'Welcome back. Here are the parts you picked last time.' });
      } catch {
        /* Couldn't look the parts up: start with an empty builder. */
      } finally {
        if (alive) { setLoading(false); setRestoring(false); }
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep what is on screen, so a trip to the Products or Gallery page and back doesn't lose it.
  useEffect(() => { if (!restoring) keepDraft({ path: pathname, state, name, saved, savedBuild }); }, [pathname, state, name, saved, savedBuild, restoring]);

  // "Add to build" on the Products pages comes here as ?add=<slug>.
  const addSlug = /^[a-z0-9-]{1,120}$/.test(search.get('add') ?? '') ? search.get('add') : null;
  const buildReady = !restoring && (!slug || restored.current === slug || loadedSlug === slug || saved?.slug === slug);
  useEffect(() => {
    if (!addSlug || !buildReady) return;
    let alive = true;
    (async () => {
      try {
        const { part } = await api.part(addSlug);
        const p = (await getCategory(part.category)).find((x) => x.slug === addSlug);
        if (!alive) return;
        if (!p) throw new Error('That part is no longer listed.');
        const had = state.parts[p.category];
        if (had?.slug !== p.slug && setPart(p.category, p)) return;
        const label = CATEGORIES.find((c) => c.key === p.category)!.label.toLowerCase();
        setMessage({ text: had?.slug === p.slug ? `${p.name} is already in your build.` : had ? `Swapped your ${label} for ${p.name}.` : `Added ${p.name} to your build.` });
      } catch (e) {
        if (alive) setMessage({ text: e instanceof Error ? e.message : 'Could not add that part', bad: true });
      } finally {
        if (alive) setSearch((s) => { const n = new URLSearchParams(s); n.delete('add'); return n; }, { replace: true });
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addSlug, buildReady]);

  const resolved = useMemo(() => toResolved(state.parts, state.radPos, state.extra, state.gpuMount), [state.parts, state.radPos, state.extra, state.gpuMount]);
  const problems = useMemo(() => checkCompat(resolved), [resolved]);
  const warnings = useMemo(() => buildWarnings(resolved), [resolved]);
  const notes = useMemo(() => buildNotes(resolved), [resolved]);
  const power = useMemo(() => estimatePower(resolved, state.fans), [resolved, state.fans]);
  const watts = resolved.cpu || resolved.gpu ? power.peak : null;
  const partCount = CATEGORIES.filter(({ key }) => state.parts[key]).length;

  const loadPreset = useCallback(async (preset: PresetBuild) => {
    const parts: Parts = {};
    let missing = 0;
    await Promise.all(
      CATEGORIES.map(async ({ key }) => {
        const want = preset.parts[key] && currentSlug(preset.parts[key]);
        if (!want) return;
        parts[key] = (await getCategory(key)).find((p) => p.slug === want) ?? null;
        if (!parts[key]) missing++;
      }),
    );
    dispatch({ type: 'load', parts, radPos: null });
    setSaved(null);
    setSavedBuild(null);
    setName(preset.name);
    navigate('/');
    setMessage({ text: missing ? `Loaded “${preset.name}”. ${missing} part${missing > 1 ? 's are' : ' is'} no longer listed, so choose a replacement.` : `Loaded “${preset.name}”: ${preset.blurb}`, bad: missing > 0 });
  }, [navigate]);

  /** Save (or update) the build and return it as the server has it, or null if saving failed. */
  const save = async (quiet = false): Promise<SavedBuild | null> => {
    setMessage(null);
    try {
      const data = toBuildData(state);
      const res = saved?.owned ? await api.updateBuild(saved.slug, name, data) : await api.saveBuild(name, data);
      justSaved.current = res.slug;
      const full = res.share ? res : await api.getBuild(res.slug);
      setSaved({ slug: full.slug, owned: full.owned });
      setSavedBuild(full);
      navigate(`/b/${res.slug}`, { replace: true });
      if (!quiet) setMessage({ text: user ? (full.share.public ? 'Saved. Its gallery page shows the new parts too.' : 'Saved to your account.') : 'Saved. Anyone with the link can open it; log in to keep it listed under your account.' });
      return full;
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Could not save', bad: true });
      return null;
    }
  };

  /** Put the build in the gallery: log in first if needed, then save it so the gallery shows what is on screen. */
  const shareToGallery = async (who: User | null = user) => {
    if (!who) return setDialog({ kind: 'auth', then: 'share' });
    if (partCount === 0) return setMessage({ text: 'Add some parts before sharing your build.', bad: true });
    const b = await save(true);
    if (b) setDialog({ kind: 'share', build: b });
  };

  const copyLink = async () => {
    if (!saved) return;
    const url = `${window.location.origin}/b/${saved.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setMessage({ text: 'Link copied.' });
    } catch {
      setMessage({ text: `Couldn't copy automatically. Here is the link: ${url}`, bad: true });
    }
  };

  const copyText = async () => {
    const text = buildMarkdown(name, state.parts, {
      extra: state.extra,
      watts,
      link: saved ? `${window.location.origin}/b/${saved.slug}` : null,
    });
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ text: 'Parts list copied as a Markdown table, ready to paste into a forum or chat.' });
    } catch {
      setMessage({ text: 'Could not reach the clipboard. Allow clipboard access and try again.', bad: true });
    }
  };

  const logout = async () => {
    await api.logout().catch(() => {});
    refreshCatalog();
    setUser(null);
    setSaved((s) => (s ? { ...s, owned: false } : s));
  };

  const dismiss = useCallback(() => setMessage(null), []);
  // A good-news note (such as "Loaded the sample build") would otherwise sit over a list or part page just opened.
  const overlayOpen = !!dialog || !!search.get('part');
  useEffect(() => {
    if (overlayOpen) setMessage((m) => (m && !m.bad ? null : m));
  }, [overlayOpen]);
  const clearAll = () => { dispatch({ type: 'clear' }); setSaved(null); setSavedBuild(null); setName('My build'); navigate('/'); };

  const fanCat = useFanCatalog();
  const total = useMemo(() => buildTotal(state, fanCat), [state, fanCat]);
  const navItems: NavItem[] = [
    { id: 'parts', label: 'Parts', badge: partCount ? `${partCount}/${CATEGORIES.length}` : undefined },
    { id: 'preview', label: 'Preview' },
    { id: 'fan-editor', label: 'Fans', badge: state.parts.case ? String(fanCount(state.fans)) : undefined },
    { id: 'checks', label: 'Checks', badge: partCount < 2 ? undefined : problems.length ? String(problems.length) : '✓', tone: problems.length ? 'bad' : 'ok' },
    { id: 'power', label: 'Power', badge: watts ? `${watts} W` : undefined },
  ];

  /** Put a part in the build, saying so when the case and board sizes don't go together. */
  const setPart = (cat: Category, p: PartDto) => {
    const effect = boardEffect(state.parts, cat, p);
    dispatch({ type: 'setPart', cat, part: p });
    if (effect?.kind === 'refused') setMessage({ text: `${effect.reason}. Pick a board that fits, or change the case first.`, bad: true });
    if (effect?.kind === 'dropped') setMessage({ text: `${effect.reason}, so your ${state.parts.mobo!.name} was taken out. Pick a board that fits.`, bad: true });
    return effect;
  };

  // A part's details page opens over the build as ?part=<slug>, so it can be linked to and Back closes it.
  const detailSlug = /^[a-z0-9-]{1,120}$/.test(search.get('part') ?? '') ? search.get('part') : null;
  const openDetails = (p: PartDto) => setSearch((s) => { const n = new URLSearchParams(s); n.set('part', p.slug); return n; });
  const closeDetails = () => setSearch((s) => { const n = new URLSearchParams(s); n.delete('part'); return n; }, { replace: true });
  const pickFromDetails = (p: PartDto) => {
    if (dialog?.kind === 'pick' && (dialog.cat === p.category)) pick(p);
    else setPart(p.category, p);
    closeDetails();
  };

  const pick = (p: PartDto) => {
    if (dialog?.kind === 'pick') {
      if (dialog.extraDrive) dispatch({ type: 'addDrive', part: p });
      else setPart(dialog.cat, p);
    }
    setDialog(null);
  };

  return (
    <>
      <header className="top">
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); navigate('/'); }}>
          <span className="logo" aria-hidden="true">
            <svg viewBox="0 0 32 32"><path className="bubble" d="M9 3h14a7 7 0 0 1 7 7v8a7 7 0 0 1-7 7H14.5l-6 5.2a.8.8 0 0 1-1.3-.7l.6-4.6A7 7 0 0 1 2 18v-8a7 7 0 0 1 7-7z" /><path className="tick" d="M9.5 14.5l4.3 4.3 8.7-9" /></svg>
          </span>
          <span><h1>pick me mate</h1><small>See your dream PC before you buy a thing</small></span>
        </a>
        <nav className="sitenav hide-sm" aria-label="Site">
          <NavLink to="/" className={() => 'navlink active'} aria-current="page">Builder</NavLink>
          <ProductsMenu />
          <NavLink to="/builds" end className="navlink">Gallery</NavLink>
          <NavLink to="/price-history" end className="navlink">Price history</NavLink>
        </nav>
        <div className="actions">
          <input className="name hide-md" aria-label="Build name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          <button className="build-btn" onClick={() => navigate('/summary')} disabled={partCount === 0} title="See a summary of the whole build: parts, total price, fit checks and power"><span>Build</span><Icon d="M5 12h14M13 6l6 6-6 6" /></button>
          <button className="pri" onClick={() => save()}><span>{saved?.owned ? 'Update' : 'Save'}<span className="hide-md"> build</span></span></button>
          <Menu label="Build options" className="hide-md">
<button onClick={() => shareToGallery()} disabled={partCount === 0} title="List this build in the gallery with its own page"><Icon d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v14" />{savedBuild?.share.public ? 'Gallery listing' : 'Share in the gallery'}</button>
            {saved && <button onClick={copyLink}><Icon d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />Copy link</button>}
            <button onClick={copyText} disabled={partCount === 0} title="Copy the parts list as a Markdown table"><Icon d="M9 9h10v12H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />Copy parts list</button>
            <GuideSelect onPick={loadPreset} />
            <hr />
            <button className="danger" onClick={clearAll}><Icon d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />Clear all parts</button>
          </Menu>
          {user ? (
            <Menu label="Account" className="hide-md" icon={<Icon d="M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10z" />}>
              <div className="menu-note">Signed in as<br /><b>{user.username ?? user.email}</b></div>
              <button onClick={() => setDialog({ kind: 'builds' })}><Icon d="M4 4h16v16H4zM4 9h16M9 4v16" />My builds</button>
              <Link className="btn menu-link" to="/account"><Icon d={GEAR_ICON} />Account settings</Link>
              <button onClick={logout}><Icon d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />Log out</button>
            </Menu>
          ) : (
            <Link className="btn hide-md" to="/login">Log in</Link>
          )}
          <ThemeToggle className="hide-xs" />
          <Menu label="Menu" className="show-md" icon={<Icon d="M4 6h16M4 12h16M4 18h16" />}>
            <label htmlFor="bn-sm" className="menu-label">Build name</label>
            <input id="bn-sm" aria-label="Build name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} onClick={(e) => e.stopPropagation()} />
<button onClick={() => shareToGallery()} disabled={partCount === 0} title="List this build in the gallery with its own page"><Icon d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v14" />{savedBuild?.share.public ? 'Gallery listing' : 'Share in the gallery'}</button>
            {saved && <button onClick={copyLink}><Icon d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />Copy link</button>}
            <button onClick={copyText} disabled={partCount === 0}><Icon d="M9 9h10v12H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />Copy parts list</button>
            <GuideSelect onPick={loadPreset} />
            <hr />
            {user ? (
              <>
                <div className="menu-note">Signed in as <b>{user.username ?? user.email}</b></div>
                <button onClick={() => setDialog({ kind: 'builds' })}><Icon d="M4 4h16v16H4zM4 9h16M9 4v16" />My builds</button>
                <Link className="btn menu-link" to="/account"><Icon d={GEAR_ICON} />Account settings</Link>
                <button onClick={logout}><Icon d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />Log out</button>
              </>
            ) : (
              <>
                <Link className="btn menu-link" to="/login"><Icon d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />Log in</Link>
                <Link className="btn menu-link" to="/register"><Icon d="M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10z" />Register</Link>
              </>
            )}
            <Link className="btn menu-link show-sm" to="/products"><Icon d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />Products</Link>
            <Link className="btn menu-link show-sm" to="/builds"><Icon d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />Build gallery</Link>
            <Link className="btn menu-link show-sm" to="/price-history"><Icon d="M3 3v18h18M7 15l4-4 3 3 6-7" />Price history</Link>
            <ThemeToggle className="show-xs" inline />
            <hr />
            <button className="danger" onClick={clearAll}><Icon d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />Clear all parts</button>
          </Menu>
        </div>
      </header>
      <SectionNav items={navItems} total={partCount ? total.cents : null} />
      <VerifyEmailNotice user={user} emailEnabled={emailEnabled} />
      {(message || loading) && (
        <Toast key={loading ? 'loading' : message!.text} text={loading ? 'Loading build…' : message!.text} bad={!loading && message?.bad} busy={loading} onClose={dismiss} />
      )}
      <main>
        <div className="col">
          {partCount === 0 && !loading && !slug && (
            <section className="card hero">
              <p className="hero-tag">FREE PC VISUALISER · MADE IN AUSTRALIA</p>
              <h2 className="hero-title">See your <span className="glow">dream PC</span> before you buy a thing.</h2>
              <p className="hero-sub">Pick parts, or snap photos of your own case, and watch your build come together in 3D, to scale. Swap fans, play with the lighting and check it all fits. We don't sell anything: we just help you picture it.</p>
              <div className="hero-cta">
                <button className="go" onClick={() => setDialog({ kind: 'pick', cat: 'case' })}>Start imagining</button>
                <button className="alt" onClick={() => loadPreset(SAMPLE_BUILD)}>Try a sample build</button>
                <Link className="btn alt" to="/builds">See other people's builds</Link>
              </div>
              <ol className="steps">
                <li><b>1. Pick your bits</b>Choose parts from the list, or add the case you already own from photos.</li>
                <li><b>2. See it in 3D</b>Spin it around and look inside. Everything is drawn to scale.</li>
                <li><b>3. Make it yours</b>Move fans, change their colour and direction, and watch the airflow.</li>
                <li className="buy"><b>Ready to buy?</b>Only if you want to: we'll show where Aussie stores have each part.</li>
              </ol>
            </section>
          )}
          <section className="card" id="parts">
            <h2>Your build</h2>
            <PartsTable
              state={state}
              problems={problems}
              onChoose={(cat) => setDialog({ kind: 'pick', cat })}
              onRemove={(cat) => dispatch({ type: 'setPart', cat, part: null })}
              onAddDrive={() => setDialog({ kind: 'pick', cat: 'stor', extraDrive: true })}
              onRemoveDrive={(index) => dispatch({ type: 'removeDrive', index })}
              onRadPos={(id) => dispatch({ type: 'setRadPos', id })}
              onRadTubes={(end) => dispatch({ type: 'setRadTubes', end })}
              onGpuMount={(mount) => dispatch({ type: 'setGpuMount', mount })}
              onEditFans={() => document.getElementById('fan-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              onDetails={openDetails}
            />
            <PriceKey parts={[...CATEGORIES.map(({ key }) => state.parts[key]).filter((x): x is PartDto => !!x), ...state.extra]} />
            {partCount > 0 && (
              <div className="build-next">
                <span className="hint">Done picking? See everything about this build on one page.</span>
                <button className="pri" onClick={() => navigate('/summary')}>Build<Icon d="M5 12h14M13 6l6 6-6 6" /></button>
              </div>
            )}
          </section>
          <section id="checks"><Compat problems={problems} warnings={warnings} notes={notes} partCount={partCount} watts={watts} psuWatts={resolved.psu?.specs.w ?? null} chosen={state.parts} onChoose={(cat) => setDialog({ kind: 'pick', cat })} /></section>
          <section id="power"><PowerUse power={power} psuWatts={resolved.psu?.specs.w ?? null} /></section>
        </div>
        <div className="col side" id="preview" ref={sideRef}>
          <Preview
            state={state}
            problems={problems}
            onSelect={(id) => {
              dispatch({ type: 'select', id });
              // The fan editor sits right under the view; bring it into view if it is off screen.
              document.getElementById('fan-editor')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }}
            onLcd={(lcd) => dispatch({ type: 'setLcd', lcd })}
            onChooseCase={() => setDialog({ kind: 'pick', cat: 'case' })}
            fanEditor={
              <FanEditor
                state={state}
                onFans={(fans) => dispatch({ type: 'setFans', fans })}
                onSelect={(id) => dispatch({ type: 'select', id })}
                onPreset={(preset) => dispatch({ type: 'preset', preset })}
                onSpin={() => dispatch({ type: 'spin' })}
              />
            }
          />
        </div>
      </main>
      <footer><p>Prices are indicative, in AUD, and come from retailer feeds where configured. Case diagrams are schematics from published specs, not product photos. Product pictures come from the makers, via <a href="https://icecat.biz" target="_blank" rel="noopener noreferrer">Open Icecat</a> or the makers' own product pages, and belong to them. CPU photos are free-licence photos from Wikimedia Commons, credited on each part page.{AMAZON_AU_TAG && ` ${AMAZON_DISCLOSURE}`}</p><nav className="legal-links" aria-label="Site rules"><Link to="/terms">Terms of Service</Link><Link to="/conduct">Code of Conduct</Link><Link to="/privacy">Privacy Policy</Link></nav></footer>
      {dialog?.kind === 'pick' && (
        <Picker
          cat={dialog.cat} parts={state.parts} extra={state.extra} extraDrive={!!dialog.extraDrive} radPos={state.radPos} gpuMount={state.gpuMount} onPick={pick} onClose={() => setDialog(null)} onDetails={openDetails}
          onAddCase={dialog.cat === 'case' && !dialog.extraDrive ? () => setDialog(user ? { kind: 'addCase' } : { kind: 'auth', then: 'addCase' }) : undefined}
        />
      )}
      {detailSlug && (
        <PartDetails
          key={detailSlug}
          slug={detailSlug}
          build={{ parts: state.parts, extra: state.extra, radPos: state.radPos, gpuMount: state.gpuMount }}
          onPick={pickFromDetails}
          onClose={closeDetails}
        />
      )}
      {dialog?.kind === 'auth' && (
        <>
          {dialog.then === 'addCase' && <div className="banner modal-note" role="status">Log in or create an account to add a case. Your added cases are kept under your account.</div>}
          {dialog.then === 'share' && <div className="banner modal-note" role="status">Log in or create an account to share your build in the gallery. You can change or remove it later.</div>}
          <AuthDialog onDone={(u) => { setUser(u); refreshCatalog(); if (dialog.then === 'share') void shareToGallery(u); else setDialog(dialog.then === 'addCase' ? { kind: 'addCase' } : null); }} onClose={() => setDialog(null)} />
        </>
      )}
      {dialog?.kind === 'addCase' && (
        <AddCaseDialog
          onClose={() => setDialog(null)}
          onAdded={(p) => {
            refreshCatalog();
            dispatch({ type: 'setPart', cat: 'case', part: p });
            setDialog(null);
            setMessage({ text: `Added ${p.brand} ${p.name} to your build. It is marked "not checked" and only you see it in the list until it has been reviewed. Click its name in the parts list to check its details.` });
          }}
        />
      )}
      {dialog?.kind === 'builds' && <BuildsDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'share' && <ShareDialog build={dialog.build} onClose={() => setDialog(null)} onShared={(b) => setSavedBuild(b)} />}
    </>
  );
}

/** A small line icon from one SVG path. */
function Icon({ d }: { d: string }) {
  return <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
}

/** The build guides as a drop-down, for use inside a menu. */
function GuideSelect({ onPick }: { onPick: (p: PresetBuild) => void }) {
  return (
    <>
      <label className="menu-label" htmlFor="guide-sel">Start from a build guide</label>
      <select
        id="guide-sel"
        value=""
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const p = PRESET_BUILDS.find((b) => b.id === e.target.value);
          if (p) onPick(p);
        }}
      >
        <option value="">Choose a guide…</option>
        {PRESET_BUILDS.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
    </>
  );
}

/**
 * Keeps the preview column in view while the page scrolls. When the column (preview plus fan editor) is taller than
 * the window, it scrolls with the page until its bottom shows, then sticks there, so nothing in it is out of reach.
 */
function useStickySide() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const fit = () => {
      const css = getComputedStyle(document.documentElement);
      const head = (parseFloat(css.getPropertyValue('--header-h')) || 0) + (parseFloat(css.getPropertyValue('--subnav-h')) || 0) + 16;
      const room = window.innerHeight - el.offsetHeight - 16;
      el.style.top = `${Math.min(head, room)}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener('resize', fit);
    return () => { ro.disconnect(); window.removeEventListener('resize', fit); };
  }, []);
  return ref;
}
