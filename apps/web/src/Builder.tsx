import { buildNotes, CATEGORIES, checkCompat, estimatedWattage, PRESET_BUILDS, type Category, type PartDto, type PresetBuild } from '@pcbuilder/shared';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, type User } from './api';
import { buildMarkdown } from './format';
import { AddCaseDialog } from './components/AddCaseDialog';
import { AuthDialog } from './components/AuthDialog';
import { BuildsDialog } from './components/BuildsDialog';
import { CaseDetails } from './components/CaseDetails';
import { Compat } from './components/Compat';
import { FanEditor } from './components/FanEditor';
import { ThemeToggle } from './components/ThemeToggle';
import { PartsTable } from './components/PartsTable';
import { Picker } from './components/Picker';
import { PriceCompare } from './components/PriceCompare';
import { Preview } from './components/Preview';
import { getCategory, refreshCatalog } from './lib/catalog';
import { initialState, reducer, toBuildData, toResolved, type Parts } from './store';

type Dialog = null | { kind: 'pick'; cat: Category; extraDrive?: boolean } | { kind: 'auth'; then?: 'addCase' } | { kind: 'builds' } | { kind: 'addCase' };

/** A part that isn't in the lists, such as a case someone added from photos that hasn't been checked yet. */
const unlisted = (slug: string): Promise<PartDto | null> => api.part(slug).then((r) => ({ ...r.part, best: null, offerCount: 0 }), () => null);

export function Builder() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [state, dispatch] = useReducer(reducer, initialState);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [user, setUser] = useState<User | null>(null);
  const [name, setName] = useState('My build');
  const [saved, setSaved] = useState<{ slug: string; owned: boolean } | null>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const justSaved = useRef<string | null>(null);

  useEffect(() => { api.me().then((r) => setUser(r.user), () => {}); }, []);

  // Open a shared or saved build from /b/:slug.
  useEffect(() => {
    if (!slug) { setSaved(null); return; }
    if (justSaved.current === slug) { justSaved.current = null; return; }
    let alive = true;
    setLoading(true);
    setMessage(null);
    (async () => {
      try {
        const b = await api.getBuild(slug);
        const parts: Parts = {};
        await Promise.all(
          CATEGORIES.map(async ({ key }) => {
            const want = b.data.parts[key];
            parts[key] = want ? ((await getCategory(key)).find((p) => p.slug === want) ?? (await unlisted(want))) : null;
          }),
        );
        const drives = b.data.extraStor?.length ? await getCategory('stor') : [];
        const extra = (b.data.extraStor ?? []).map((s) => drives.find((p) => p.slug === s)).filter((p): p is PartDto => !!p);
        if (!alive) return;
        dispatch({ type: 'load', parts, extra, radPos: b.data.radPos, radTubes: b.data.radTubes, gpuMount: b.data.gpuMount, fans: b.data.fans, lcd: b.data.lcd });
        setName(b.name);
        setSaved({ slug: b.slug, owned: b.owned });
      } catch (e) {
        if (alive) setMessage({ text: e instanceof Error ? e.message : 'Could not open that build', bad: true });
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [slug, user?.id]);

  const resolved = useMemo(() => toResolved(state.parts, state.radPos, state.extra, state.gpuMount), [state.parts, state.radPos, state.extra, state.gpuMount]);
  const problems = useMemo(() => checkCompat(resolved), [resolved]);
  const notes = useMemo(() => buildNotes(resolved), [resolved]);
  const partCount = CATEGORIES.filter(({ key }) => state.parts[key]).length;

  const loadPreset = useCallback(async (preset: PresetBuild) => {
    const parts: Parts = {};
    let missing = 0;
    await Promise.all(
      CATEGORIES.map(async ({ key }) => {
        const want = preset.parts[key];
        if (!want) return;
        parts[key] = (await getCategory(key)).find((p) => p.slug === want) ?? null;
        if (!parts[key]) missing++;
      }),
    );
    dispatch({ type: 'load', parts, radPos: null });
    setSaved(null);
    setName(preset.name);
    navigate('/');
    setMessage({ text: missing ? `${preset.blurb} (${missing} part${missing > 1 ? 's are' : ' is'} no longer listed, so choose a replacement.)` : preset.blurb });
  }, [navigate]);

  const save = async () => {
    setMessage(null);
    try {
      const data = toBuildData(state);
      const res = saved?.owned ? await api.updateBuild(saved.slug, name, data) : await api.saveBuild(name, data);
      justSaved.current = res.slug;
      setSaved({ slug: res.slug, owned: res.owned });
      navigate(`/b/${res.slug}`, { replace: true });
      setMessage({ text: user ? 'Saved to your account.' : 'Saved. Anyone with the link can open it; log in to keep it listed under your account.' });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Could not save', bad: true });
    }
  };

  const copyLink = async () => {
    if (!saved) return;
    const url = `${window.location.origin}/b/${saved.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setMessage({ text: 'Link copied.' });
    } catch {
      setMessage({ text: url });
    }
  };

  const copyText = async () => {
    const text = buildMarkdown(name, state.parts, {
      extra: state.extra,
      watts: resolved.cpu || resolved.gpu ? estimatedWattage(resolved) : null,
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

  const pick = (p: PartDto) => {
    if (dialog?.kind === 'pick') dispatch(dialog.extraDrive ? { type: 'addDrive', part: p } : { type: 'setPart', cat: dialog.cat, part: p });
    setDialog(null);
  };

  return (
    <>
      <header className="top">
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); navigate('/'); }}>
          <span className="logo" aria-hidden="true">
            <svg viewBox="0 0 24 24"><rect x="5" y="2" width="14" height="20" rx="2" /><circle cx="12" cy="14" r="3.2" /><path d="M9 6h6" /></svg>
          </span>
          <span><h1>PC Part Builder</h1><small>Pick parts · check fit · compare prices</small></span>
        </a>
        <div className="actions">
          <input className="name" aria-label="Build name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          <button className="pri" onClick={save}>{saved?.owned ? 'Update build' : 'Save build'}</button>
          {saved && <button onClick={copyLink}>Copy link</button>}
          {partCount > 0 && <button onClick={copyText} title="Copy the parts list as a Markdown table">Copy as text</button>}
          <select
            aria-label="Start from a build guide"
            value=""
            onChange={(e) => {
              const p = PRESET_BUILDS.find((b) => b.id === e.target.value);
              if (p) loadPreset(p);
            }}
          >
            <option value="">Start from a build guide…</option>
            {PRESET_BUILDS.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <button onClick={() => { dispatch({ type: 'clear' }); setSaved(null); setName('My build'); navigate('/'); }}>Clear all</button>
          {user ? (
            <>
              <button onClick={() => setDialog({ kind: 'builds' })}>My builds</button>
              <button onClick={logout} title={user.email}>Log out</button>
            </>
          ) : (
            <button onClick={() => setDialog({ kind: 'auth' })}>Log in</button>
          )}
          <ThemeToggle />
        </div>
      </header>
      {(message || loading) && (
        <div className={`banner${message?.bad ? ' bad' : ''}`} role="status">{loading ? 'Loading build…' : message!.text}</div>
      )}
      <main>
        <div className="col">
          {partCount === 0 && !loading && !slug && (
            <div className="card">
              <h2>New here? Start from a build guide</h2>
              <div className="guides">
                {PRESET_BUILDS.map((b) => (
                  <button key={b.id} className="guide" onClick={() => loadPreset(b)}>
                    <b>{b.name}</b>
                    <span className="hint">{b.blurb}</span>
                  </button>
                ))}
              </div>
              <p className="hint" style={{ marginBottom: 0 }}>Or choose parts one at a time below. Every part is checked against the others as you go.</p>
            </div>
          )}
          <div className="card" style={{ overflowX: 'auto' }}>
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
            />
          </div>
          <Compat problems={problems} notes={notes} partCount={partCount} watts={resolved.cpu || resolved.gpu ? estimatedWattage(resolved) : null} psuWatts={resolved.psu?.specs.w ?? null} />
          <PriceCompare parts={state.parts} />
          <CaseDetails state={state} onZone={(id) => { dispatch({ type: 'select', id: `${id}:0` }); document.getElementById('fan-editor')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }} />
          <FanEditor state={state} onFans={(fans) => dispatch({ type: 'setFans', fans })} onSelect={(id) => dispatch({ type: 'select', id })} />
        </div>
        <div className="col side">
          <Preview
            state={state}
            problems={problems}
            onSelect={(id) => dispatch({ type: 'select', id })}
            onPreset={(preset) => dispatch({ type: 'preset', preset })}
            onSpin={() => dispatch({ type: 'spin' })}
            onLcd={(lcd) => dispatch({ type: 'setLcd', lcd })}
          />
        </div>
      </main>
      <footer><p>Prices are indicative, in AUD, and come from retailer feeds where configured. Case diagrams are schematics from published specs, not product photos. Product pictures from the makers via <a href="https://icecat.biz" target="_blank" rel="noopener noreferrer">Open Icecat</a> where available.</p></footer>
      {dialog?.kind === 'pick' && (
        <Picker
          cat={dialog.cat} parts={state.parts} extra={state.extra} extraDrive={!!dialog.extraDrive} radPos={state.radPos} gpuMount={state.gpuMount} onPick={pick} onClose={() => setDialog(null)}
          onAddCase={dialog.cat === 'case' && !dialog.extraDrive ? () => setDialog(user ? { kind: 'addCase' } : { kind: 'auth', then: 'addCase' }) : undefined}
        />
      )}
      {dialog?.kind === 'auth' && (
        <>
          {dialog.then === 'addCase' && <div className="banner modal-note" role="status">Log in or create an account to add a case. Your added cases are kept under your account.</div>}
          <AuthDialog onDone={(u) => { setUser(u); refreshCatalog(); setDialog(dialog.then === 'addCase' ? { kind: 'addCase' } : null); }} onClose={() => setDialog(null)} />
        </>
      )}
      {dialog?.kind === 'addCase' && (
        <AddCaseDialog
          onClose={() => setDialog(null)}
          onAdded={(p) => {
            refreshCatalog();
            dispatch({ type: 'setPart', cat: 'case', part: p });
            setDialog(null);
            setMessage({ text: `Added ${p.brand} ${p.name} to your build. It is marked "not checked" and only you see it in the list until it has been reviewed. Check the case details below.` });
          }}
        />
      )}
      {dialog?.kind === 'builds' && <BuildsDialog onClose={() => setDialog(null)} />}
    </>
  );
}
