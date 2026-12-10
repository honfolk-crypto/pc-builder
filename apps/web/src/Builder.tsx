import { buildNotes, CATEGORIES, checkCompat, estimatedWattage, type Category, type PartDto } from '@pcbuilder/shared';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, type User } from './api';
import { buildMarkdown } from './format';
import { AuthDialog } from './components/AuthDialog';
import { BuildsDialog } from './components/BuildsDialog';
import { CaseDetails } from './components/CaseDetails';
import { Compat } from './components/Compat';
import { FanEditor } from './components/FanEditor';
import { PartsTable } from './components/PartsTable';
import { Picker } from './components/Picker';
import { PriceCompare } from './components/PriceCompare';
import { Preview } from './components/Preview';
import { getCategory } from './lib/catalog';
import { initialState, reducer, toBuildData, toResolved, type Parts } from './store';

type Dialog = null | { kind: 'pick'; cat: Category } | { kind: 'auth' } | { kind: 'builds' };

/** Parts used by "Load sample build": a typical mid-range gaming PC. */
const SAMPLE_BUILD: Partial<Record<Category, string>> = {
  mobo: 'mobo-msi-mag-b650-tomahawk-wifi',
  cpu: 'cpu-amd-ryzen-7-7800x3d',
  cool: 'cool-arctic-liquid-freezer-iii-360',
  ram: 'ram-corsair-vengeance-32gb-2-16gb-ddr5-6000-cl30',
  gpu: 'gpu-sapphire-pulse-radeon-rx-9070-xt',
  stor: 'stor-samsung-990-pro-2tb',
  psu: 'psu-corsair-rm850e',
};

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
            parts[key] = want ? ((await getCategory(key)).find((p) => p.slug === want) ?? null) : null;
          }),
        );
        if (!alive) return;
        dispatch({ type: 'load', parts, radPos: b.data.radPos, fans: b.data.fans });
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

  const resolved = useMemo(() => toResolved(state.parts, state.radPos), [state.parts, state.radPos]);
  const problems = useMemo(() => checkCompat(resolved), [resolved]);
  const notes = useMemo(() => buildNotes(resolved), [resolved]);
  const partCount = CATEGORIES.filter(({ key }) => state.parts[key]).length;

  const sample = useCallback(async () => {
    const parts: Parts = {};
    const want = await getCategory('case');
    parts.case = want.find((p) => p.slug === 'case-lian-li-lancool-216') ?? want[0] ?? null;
    for (const cat of ['mobo', 'cpu', 'cool', 'ram', 'gpu', 'stor', 'psu'] as Category[]) {
      const all = await getCategory(cat);
      const fits = (p: PartDto) => !checkCompat(toResolved({ ...parts, [cat]: p }, null)).some((x) => x.categories.includes(cat));
      // Prefer a typical mid-range pick; fall back to the first part that fits if it is missing.
      const preferred = all.find((p) => p.slug === SAMPLE_BUILD[cat]);
      parts[cat] = (preferred && fits(preferred) ? preferred : all.find(fits)) ?? null;
    }
    dispatch({ type: 'load', parts, radPos: null });
    setSaved(null);
    navigate('/');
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
    setUser(null);
    setSaved((s) => (s ? { ...s, owned: false } : s));
  };

  const pick = (p: PartDto) => {
    if (dialog?.kind === 'pick') dispatch({ type: 'setPart', cat: dialog.cat, part: p });
    setDialog(null);
  };

  return (
    <>
      <header>
        <h1>PC Part Builder</h1>
        <div className="row">
          <input className="name" aria-label="Build name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          <button className="pri" onClick={save}>{saved?.owned ? 'Update build' : 'Save build'}</button>
          {saved && <button onClick={copyLink}>Copy link</button>}
          {partCount > 0 && <button onClick={copyText} title="Copy the parts list as a Markdown table">Copy as text</button>}
          <button onClick={sample}>Load sample build</button>
          <button onClick={() => { dispatch({ type: 'clear' }); setSaved(null); setName('My build'); navigate('/'); }}>Clear all</button>
          {user ? (
            <>
              <button onClick={() => setDialog({ kind: 'builds' })}>My builds</button>
              <button onClick={logout} title={user.email}>Log out</button>
            </>
          ) : (
            <button onClick={() => setDialog({ kind: 'auth' })}>Log in</button>
          )}
        </div>
      </header>
      {(message || loading) && (
        <div className={`banner${message?.bad ? ' bad' : ''}`} role="status">{loading ? 'Loading build…' : message!.text}</div>
      )}
      <main>
        <div className="col">
          <div className="card" style={{ overflowX: 'auto' }}>
            <h2>Your build</h2>
            <PartsTable
              state={state}
              problems={problems}
              onChoose={(cat) => setDialog({ kind: 'pick', cat })}
              onRemove={(cat) => dispatch({ type: 'setPart', cat, part: null })}
              onRadPos={(id) => dispatch({ type: 'setRadPos', id })}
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
          />
        </div>
      </main>
      <footer>Prices are indicative, in AUD, and come from retailer feeds where configured. Case diagrams are schematics from published specs, not product photos. Product pictures from the makers via <a href="https://icecat.biz" target="_blank" rel="noopener noreferrer">Open Icecat</a> where available.</footer>
      {dialog?.kind === 'pick' && <Picker cat={dialog.cat} parts={state.parts} radPos={state.radPos} onPick={pick} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'auth' && <AuthDialog onDone={(u) => { setUser(u); setDialog(null); }} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'builds' && <BuildsDialog onClose={() => setDialog(null)} />}
    </>
  );
}
