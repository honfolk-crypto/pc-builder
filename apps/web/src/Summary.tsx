import { buildNotes, buildWarnings, CATEGORIES, checkCompat, estimatePower, fanCount, withCurrentParts, type PartDto } from '@pcbuilder/shared';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BuildParts, dollars } from './components/BuildParts';
import { Compat } from './components/Compat';
import { PowerUse } from './components/PowerUse';
import { Preview } from './components/Preview';
import { PriceKey, StorePrices } from './components/PriceCompare';
import { SiteHeader } from './components/SiteHeader';
import { Toast } from './components/Toast';
import { brandInName, buildMarkdown, partName } from './format';
import { builderPath, currentDraft, readStored } from './lib/draft';
import { pricedFanBill, useFanCatalog } from './lib/fanCatalog';
import { loadBuildParts } from './lib/loadBuild';
import { buildTotal } from './lib/total';
import { caseOf, initialState, reducer, toResolved, type BuilderState } from './store';

/**
 * The build summary, opened with the Build button: everything about the build on screen in one place. Its parts and
 * today's prices, the total, whether it all fits, the power it needs, where to buy each part, and the 2D / 3D view.
 */
export function Summary() {
  const navigate = useNavigate();
  const [build, setBuild] = useState<{ state: BuilderState; name: string; slug: string | null } | null>(() => {
    const d = currentDraft();
    return d ? { state: d.state, name: d.name, slug: d.saved?.slug ?? null } : null;
  });
  const [loading, setLoading] = useState(!build);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const fanCat = useFanCatalog();

  // Opened straight from an address or a new tab: use the build kept in this browser.
  useEffect(() => {
    if (build) return;
    const stored = readStored();
    if (!stored) { setLoading(false); return; }
    let live = true;
    (async () => {
      try {
        const data = withCurrentParts(stored.data);
        const { parts, extra } = await loadBuildParts(data);
        if (!live) return;
        const state = reducer(initialState, { type: 'load', parts, extra, radPos: data.radPos, radTubes: data.radTubes, gpuMount: data.gpuMount, fans: data.fans, lcd: data.lcd });
        setBuild({ state, name: stored.name, slug: stored.saved?.slug ?? null });
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.title = build ? `${build.name} summary · Pick Me Mate` : 'Build summary · Pick Me Mate';
    return () => { document.title = 'Pick Me Mate'; };
  }, [build]);

  const state = build?.state ?? null;
  const resolved = useMemo(() => (state ? toResolved(state.parts, state.radPos, state.extra, state.gpuMount) : null), [state]);
  const problems = useMemo(() => (resolved ? checkCompat(resolved) : []), [resolved]);
  const warnings = useMemo(() => (resolved ? buildWarnings(resolved) : []), [resolved]);
  const notes = useMemo(() => (resolved ? buildNotes(resolved) : []), [resolved]);
  const power = useMemo(() => (resolved && state ? estimatePower(resolved, state.fans) : null), [resolved, state]);
  const total = useMemo(() => (state ? buildTotal(state, fanCat) : null), [state, fanCat]);
  const fanBill = useMemo(() => (state ? pricedFanBill(state, fanCat) : null), [state, fanCat]);

  const back = builderPath();
  const partCount = state ? CATEGORIES.filter(({ key }) => state.parts[key]).length : 0;
  const missing = state ? CATEGORIES.filter(({ key }) => !state.parts[key] && key !== 'fan') : [];
  const chosenParts = state ? [...CATEGORIES.map(({ key }) => state.parts[key]).filter((x): x is PartDto => !!x), ...state.extra] : [];
  const watts = resolved && power && (resolved.cpu || resolved.gpu) ? power.peak : null;

  if (loading) {
    return (
      <>
        <SiteHeader />
        <main className="page"><div className="bp-hero card skeleton" style={{ height: 320 }} aria-busy="true" /></main>
      </>
    );
  }
  if (!state || !total || !partCount) {
    return (
      <>
        <SiteHeader />
        <main className="page">
          <div className="card empty">
            <b>There's nothing in your build yet.</b>
            <span className="hint">Pick some parts in the builder, then press Build to see the summary here.</span>
            <Link className="btn pri" to={back}>Go to the builder</Link>
          </div>
        </main>
      </>
    );
  }

  let intake = 0;
  let exhaust = 0;
  const c = caseOf(state);
  if (c) {
    for (const z of c.specs.zones) {
      const on = state.fans[z.id]?.slots.filter((f) => f.on).length ?? 0;
      if (state.fans[z.id]?.dir === 'in') intake += on; else exhaust += on;
    }
  }

  const copyText = async () => {
    const text = buildMarkdown(build!.name, state.parts, { extra: state.extra, watts, link: build!.slug ? `${window.location.origin}/b/${build!.slug}` : null });
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ text: 'Parts list copied as a Markdown table, ready to paste into a forum or chat.' });
    } catch {
      setMessage({ text: 'Could not reach the clipboard. Allow clipboard access and try again.', bad: true });
    }
  };

  const noop = () => {};
  return (
    <>
      <SiteHeader />
      {message && <Toast key={message.text} text={message.text} bad={message.bad} onClose={() => setMessage(null)} />}
      <main className="page buildpage summary">
        <p className="crumbs hint"><Link to={back}>Builder</Link> › Build summary</p>
        <section className="sum-hero">
          <div className="sum-view"><Preview state={{ ...state, sel: null }} problems={problems} onSelect={noop} onLcd={noop} /></div>
          <div className="card bp-info sum-info">
            <p className="hero-tag" style={{ margin: 0 }}>BUILD SUMMARY</p>
            <h2 className="bp-title">{build!.name}</h2>
            <div className="bp-total">
              <span className="hint">Parts total today</span>
              <b>{dollars(total.cents)}</b>
              <span className="hint small">
                {total.live ? `${total.live} of ${total.count} parts at live Australian prices, the rest at sample prices.` : 'Sample prices; live prices show once retailers report them.'}
                {total.unpriced > 0 && ` ${total.unpriced} part${total.unpriced > 1 ? 's have' : ' has'} no price yet and ${total.unpriced > 1 ? 'are' : 'is'} not counted.`}
              </span>
            </div>
            <ul className="bp-facts sum-facts">
              <li className={problems.length ? 'bad' : 'ok'}>{partCount < 2 ? 'Add more parts to check the fit' : problems.length ? `⚠ ${problems.length} fit problem${problems.length > 1 ? 's' : ''}` : '✓ Everything fits'}</li>
              {warnings.length > 0 && <li className="warn">{warnings.length} thing{warnings.length > 1 ? 's' : ''} to check</li>}
              {watts && <li>⚡ About {watts} W at full load{resolved?.psu ? ` on a ${resolved.psu.specs.w} W power supply` : ''}</li>}
              <li>🧩 {partCount} of {CATEGORIES.length} parts chosen</li>
              {c && <li>🌀 {fanCount(state.fans)} fans · {intake} in, {exhaust} out</li>}
            </ul>
            {missing.length > 0 && <p className="hint small" style={{ margin: 0 }}>Still to choose: {missing.map((m) => m.label).join(', ')}.</p>}
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="pri" onClick={() => navigate(back)}>Back to the builder</button>
              <button onClick={copyText}>Copy parts list</button>
              <button onClick={() => window.print()}>Print</button>
            </div>
            <p className="hint small" style={{ margin: 0 }}>Your build is kept in this browser, so you can close the page and pick up where you left off. Save it in the builder to keep it under your account.</p>
          </div>
        </section>
        <section className="card">
          <h2>Parts</h2>
          <BuildParts state={state} fanBill={fanBill} totalCents={total.cents} partLink={(p) => `${back}?part=${p.slug}`} />
        </section>
        <div className="sum-grid">
          <Compat problems={problems} warnings={warnings} notes={notes} partCount={partCount} watts={null} psuWatts={null} />
          {power && <PowerUse power={power} psuWatts={resolved?.psu?.specs.w ?? null} />}
        </div>
        <section className="card sum-buy">
          <h2>Where to buy</h2>
          {chosenParts.filter((p) => p.offerCount > 0).map((p, i) => (
            <div key={`${p.slug}-${i}`} className="sum-buy-part">
              <h3>{brandInName(p) ? partName(p) : `${p.brand} ${partName(p)}`}</h3>
              <StorePrices part={p} />
            </div>
          ))}
          {!chosenParts.some((p) => p.offerCount > 0) && <p className="hint">No store prices yet for these parts.</p>}
          <PriceKey parts={chosenParts} />
        </section>
      </main>
    </>
  );
}
