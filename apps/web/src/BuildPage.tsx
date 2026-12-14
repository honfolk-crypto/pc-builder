import { CATEGORIES, checkCompat, estimatePower, formatPrice, withCurrentParts, type PartDto } from '@pcbuilder/shared';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError, buildPhotoUrl, type SavedBuild, type User } from './api';
import { AuthDialog } from './components/AuthDialog';
import { PartImage } from './components/PartImage';
import { ShareDialog } from './components/ShareDialog';
import { SiteHeader } from './components/SiteHeader';
import { Toast } from './components/Toast';
import { brandInName, partName, priceOf, priceSource } from './format';
import { pricedFanBill, useFanCatalog } from './lib/fanCatalog';
import { loadBuildParts } from './lib/loadBuild';
import { buildTotal } from './lib/total';
import { initialState, reducer, toResolved, type BuilderState } from './store';

const dollars = (cents: number) => formatPrice(Math.round(cents / 100) * 100).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/**
 * A shared build's own page: the cover picture, who made it and why, every part with today's price, the total, whether
 * it all fits and the power it needs. Anyone can like it or open a copy in the builder.
 */
export function BuildPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const [build, setBuild] = useState<SavedBuild | null>(null);
  const [state, setState] = useState<BuilderState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [dialog, setDialog] = useState<null | 'auth' | 'share'>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const fanCat = useFanCatalog();

  useEffect(() => { api.me().then((r) => setUser(r.user), () => {}); }, []);

  useEffect(() => {
    let live = true;
    setError(null);
    (async () => {
      try {
        const got = await api.getBuild(slug);
        const data = withCurrentParts(got.data);
        const { parts, extra } = await loadBuildParts(data);
        if (!live) return;
        setBuild(got);
        setState(reducer(initialState, { type: 'load', parts, extra, radPos: data.radPos, radTubes: data.radTubes, gpuMount: data.gpuMount, fans: data.fans, lcd: data.lcd }));
      } catch (e) {
        if (live) setError(e instanceof ApiError && e.status === 404 ? 'This build has been deleted, or the link is not right.' : e instanceof Error ? e.message : 'Could not open that build');
      }
    })();
    return () => { live = false; };
  }, [slug, user?.id]);

  const resolved = useMemo(() => (state ? toResolved(state.parts, state.radPos, state.extra, state.gpuMount) : null), [state]);
  const problems = useMemo(() => (resolved ? checkCompat(resolved) : []), [resolved]);
  const power = useMemo(() => (resolved && state ? estimatePower(resolved, state.fans) : null), [resolved, state]);
  const total = useMemo(() => (state ? buildTotal(state, fanCat) : null), [state, fanCat]);
  const fanBill = useMemo(() => (state ? pricedFanBill(state, fanCat) : null), [state, fanCat]);

  useEffect(() => {
    if (build) document.title = `${build.name} · Pick Me Mate`;
    return () => { document.title = 'Pick Me Mate'; };
  }, [build]);

  const like = async () => {
    if (!build) return;
    if (!user) return setDialog('auth');
    try {
      const r = await api.likeBuild(build.slug, !build.share.liked);
      setBuild({ ...build, share: { ...build.share, liked: r.liked, likes: r.likes } });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Could not save your like', bad: true });
    }
  };

  const copyLink = async () => {
    const url = `${window.location.origin}/builds/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setMessage({ text: 'Link copied.' });
    } catch {
      setMessage({ text: `Couldn't copy automatically. Here is the link: ${url}`, bad: true });
    }
  };

  if (error) {
    return (
      <>
        <SiteHeader />
        <main className="page"><div className="card empty"><b>{error}</b><Link className="btn" to="/builds">Browse the gallery</Link></div></main>
      </>
    );
  }
  if (!build || !state || !total) {
    return (
      <>
        <SiteHeader />
        <main className="page"><div className="bp-hero card skeleton" style={{ height: 320 }} aria-busy="true" /></main>
      </>
    );
  }

  const s = build.share;
  const rows = CATEGORIES.flatMap(({ key, label }) => {
    const p = state.parts[key];
    const list: { label: string; part: PartDto; price?: string }[] = p ? [{ label, part: p }] : [];
    if (key === 'stor') state.extra.forEach((d) => list.push({ label: 'Storage', part: d }));
    return list;
  });
  const cover = s.hasPhoto ? buildPhotoUrl(build.slug, build.updatedAt) : null;

  return (
    <>
      <SiteHeader />
      {message && <Toast key={message.text} text={message.text} bad={message.bad} onClose={() => setMessage(null)} />}
      <main className="page buildpage">
        <p className="crumbs hint"><Link to="/builds">Gallery</Link> › {build.name}</p>
        <section className="bp-hero card">
          <div className="bp-cover">
            {cover ? <img src={cover} alt={`Picture of ${build.name}`} /> : state.parts.case ? <PartImage part={state.parts.case} size={260} /> : null}
          </div>
          <div className="bp-info">
            <h2 className="bp-title">{build.name}</h2>
            <p className="hint" style={{ margin: 0 }}>
              by <b>{s.author || 'Anonymous builder'}</b>
              {s.publishedAt && <> · shared {new Date(s.publishedAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })}</>}
              {!s.public && <> · <i>not listed in the gallery</i></>}
            </p>
            {s.description && <p className="bp-desc">{s.description}</p>}
            <div className="bp-total">
              <span className="hint">Parts total today</span>
              <b>{dollars(total.cents)}</b>
              <span className="hint small">
                {total.live ? `${total.live} of ${total.count} parts at live Australian prices, the rest at sample prices.` : 'Sample prices; live prices show once retailers report them.'}
                {total.unpriced > 0 && ` ${total.unpriced} part${total.unpriced > 1 ? 's have' : ' has'} no price yet and ${total.unpriced > 1 ? 'are' : 'is'} not counted.`}
              </span>
            </div>
            <ul className="bp-facts">
              <li className={problems.length ? 'bad' : 'ok'}>{problems.length ? `⚠ ${problems.length} fit problem${problems.length > 1 ? 's' : ''}` : '✓ Everything fits'}</li>
              {power && (resolved?.cpu || resolved?.gpu) && <li>⚡ About {power.peak} W at full load</li>}
              <li>♥ {s.likes} like{s.likes === 1 ? '' : 's'} · 👁 {s.views} view{s.views === 1 ? '' : 's'}</li>
            </ul>
            <div className="row" style={{ gap: 8 }}>
              <button className="pri" onClick={() => navigate(`/b/${build.slug}`)}>{build.owned ? 'Edit in the builder' : 'Open a copy in the builder'}</button>
              {s.public && <button className={s.liked ? 'on' : ''} aria-pressed={s.liked} onClick={like}>{s.liked ? '♥ Liked' : '♡ Like'}</button>}
              <button onClick={copyLink}>Copy link</button>
              {build.owned && <button onClick={() => (user ? setDialog('share') : setDialog('auth'))}>{s.public ? 'Edit listing' : 'Share in the gallery'}</button>}
            </div>
          </div>
        </section>
        <section className="card">
          <h2>Parts</h2>
          <table className="bp-parts">
            <tbody>
              {rows.map(({ label, part }, i) => {
                const fanPrice = part.category === 'fan' && fanBill ? fanBill.lines.find((l) => l.slug === part.slug) : null;
                const each = priceOf(part);
                const cents = fanPrice && each ? each.cents * fanPrice.packs : each?.cents;
                return (
                  <tr key={`${part.slug}-${i}`}>
                    <th scope="row">{label}</th>
                    <td className="bp-img"><PartImage part={part} size={44} /></td>
                    <td>
                      <Link to={`/b/${build.slug}?part=${part.slug}`}>{brandInName(part) ? partName(part) : `${part.brand} ${partName(part)}`}</Link>
                      {fanPrice && fanPrice.packs > 1 && <div className="hint small">{fanPrice.packs} boxes</div>}
                    </td>
                    <td className="num">{cents != null ? <>{each && !each.live ? '~' : ''}{dollars(cents)}{each?.retailer && <div className="hint small">{priceSource({ retailer: each.retailer })}</div>}</> : <span className="hint">No price</span>}</td>
                  </tr>
                );
              })}
              {fanBill && fanBill.plain.fans > 0 && (
                <tr>
                  <th scope="row">Other fans</th>
                  <td className="bp-img" />
                  <td>{fanBill.plain.fans} standard fan{fanBill.plain.fans > 1 ? 's' : ''}</td>
                  <td className="num">~{dollars(fanBill.plain.cents)}</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr><th scope="row" colSpan={3}>Total</th><td className="num"><b>{dollars(total.cents)}</b></td></tr>
            </tfoot>
          </table>
          {problems.length > 0 && (
            <div style={{ marginTop: 12 }}>
              {problems.map((p, i) => <div key={i} className="chk bad">{p.message}{p.fix && <div className="hint small">{p.fix}</div>}</div>)}
            </div>
          )}
        </section>
      </main>
      {dialog === 'auth' && <AuthDialog onDone={(u) => { setUser(u); setDialog(null); }} onClose={() => setDialog(null)} />}
      {dialog === 'share' && <ShareDialog build={build} onClose={() => setDialog(null)} onShared={(b) => setBuild(b)} />}
    </>
  );
}
