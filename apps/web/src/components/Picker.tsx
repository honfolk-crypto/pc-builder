import { CATEGORIES, boardSizeClash, checkCompat, type CaseSpecs, type MoboSpecs, type Category, type GpuMountKind, type PartDto } from '@pcbuilder/shared';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useDialog } from '../lib/useDialog';
import { FACETS, SORTS, compareBySpec, facetOrder, priceOf, priceSource, priceText, specLine, partName, brandInName } from '../format';
import { getCategory } from '../lib/catalog';
import { IN_3D, hasCadModel } from '../lib/cadList';
import { hasFanLook } from '../lib/fanLookList';
import { hasPumpLook } from '../lib/pumpLookList';
import { gpuLookFor } from '../lib/gpuLookList';

/** Other versions (colour, lighting, factory overclock) that this one listing stands for. */
const alsoSoldAs = (p: PartDto): string | undefined => ((p.specs as { notes?: string[] }).notes ?? []).find((n) => n.startsWith('Also sold as '));
import { CompareTable } from './CompareTable';
import { PartImage } from './PartImage';
import { FanTags } from './FanTags';
import { toResolved, typed, type Parts } from '../store';

const MAX_COMPARE = 4;

/** 'spec:N' sorts by SORTS[cat][N]. */
type Sort = 'price' | 'priceDesc' | 'name' | `spec:${number}`;

interface Props {
  cat: Category;
  parts: Parts;
  /** Extra drives already in the build. */
  extra: PartDto[];
  /** Picking an additional drive rather than replacing the main part. */
  extraDrive?: boolean;
  radPos: string | null;
  gpuMount?: GpuMountKind | null;
  onPick: (p: PartDto) => void;
  onClose: () => void;
  /** Cases only: open the add-a-case-from-photos dialog. */
  onAddCase?: () => void;
  /** Open a part's details page. */
  onDetails?: (p: PartDto) => void;
}

/** Modal list of every part in a category, with search, filters and a compatible-only switch. */
export function Picker({ cat, parts, extra, extraDrive, radPos, gpuMount = null, onPick, onClose, onAddCase, onDetails }: Props) {
  const label = CATEGORIES.find((c) => c.key === cat)!.label;
  const [items, setItems] = useState<PartDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [brand, setBrand] = useState('');
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<Sort | null>(null);
  const [okOnly, setOkOnly] = useState(true);
  const [model, setModel] = useState<'' | 'yes' | 'no'>('');
  const in3d = IN_3D.has(cat);
  const [cmp, setCmp] = useState<string[]>([]);
  const search = useRef<HTMLInputElement>(null);
  const [showFilters, setShowFilters] = useState(false);
  const activeFilters = (brand ? 1 : 0) + Object.values(picked).filter(Boolean).length + (model ? 1 : 0) + (okOnly ? 0 : 1);

  const anyPriced = useMemo(() => (items ?? []).some((p) => priceOf(p)), [items]);
  // Until the user picks, sort by price when prices exist, otherwise by name.
  const sortBy: Sort = sort ?? (cat !== 'case' && anyPriced ? 'price' : 'name');
  const specSort = sortBy.startsWith('spec:') ? SORTS[cat][Number(sortBy.slice(5))] : null;

  useEffect(() => {
    getCategory(cat).then(setItems, (e) => setError(e instanceof Error ? e.message : 'Could not load parts'));
    search.current?.focus();
  }, [cat]);
  const boxRef = useRef<HTMLDivElement>(null);
  useDialog(boxRef, onClose);

  const brands = useMemo(() => [...new Set((items ?? []).map((p) => p.brand))].sort(), [items]);
  const facets = useMemo(
    () =>
      FACETS[cat]
        .map((f) => ({ ...f, values: [...new Set((items ?? []).map(f.get).filter(Boolean) as string[])].sort(facetOrder) }))
        .filter((f) => f.values.length > 1),
    [items, cat],
  );

  const toggleCmp = (slug: string) =>
    setCmp((c) => (c.includes(slug) ? c.filter((s) => s !== slug) : c.length >= MAX_COMPARE ? c : [...c, slug]));
  const cmpParts = cmp.map((s) => items?.find((p) => p.slug === s)).filter((p): p is PartDto => !!p);

  // Would each part clash with what is already chosen? Only problems that involve this slot count. This is the slow
  // part (a full check per part), so it runs once per list, not on every key typed in the search box.
  const checked = useMemo(
    () =>
      (items ?? []).map((p) => {
        const build = extraDrive ? toResolved(parts, radPos, [...extra, p], gpuMount) : toResolved({ ...parts, [cat]: p }, radPos, extra, gpuMount);
        const problem = checkCompat(build).find((x) => x.categories.includes(cat));
        // A board the case can't take is never offered, even with "Compatible only" off.
        const hidden = cat === 'mobo' && !!boardSizeClash(typed<CaseSpecs>(parts.case), typed<MoboSpecs>(p));
        return { p, problem: problem?.message ?? null, hidden, text: `${p.name} ${p.brand} ${specLine(p)}`.toLowerCase() };
      }),
    [items, parts, extra, extraDrive, radPos, gpuMount, cat],
  );
  // Typing stays instant on slow phones: the list catches up a moment later instead of holding up each key.
  const dq = useDeferredValue(q);

  const rows = useMemo(() => {
    const needle = dq.trim().toLowerCase();
    const out = checked.filter(
      ({ p, problem, hidden, text }) =>
        !hidden &&
        (!needle || needle.split(/\s+/).every((w) => text.includes(w))) &&
        (!brand || p.brand === brand) &&
        FACETS[cat].every((f) => !picked[f.label] || f.get(p) === picked[f.label]) &&
        (!okOnly || !problem) &&
        (!model || (hasCadModel(p.slug) || hasFanLook(p.slug) || hasPumpLook(p.slug) || (p.category === 'gpu' && !!gpuLookFor(p))) === (model === 'yes')),
    );
    const price = (p: PartDto, none: number) => priceOf(p)?.cents ?? none;
    out.sort((a, b) =>
      specSort ? compareBySpec(specSort, a.p, b.p) : sortBy === 'name' ? `${a.p.brand}${a.p.name}`.localeCompare(`${b.p.brand}${b.p.name}`) : sortBy === 'priceDesc' ? price(b.p, 0) - price(a.p, 0) : price(a.p, 1e12) - price(b.p, 1e12),
    );
    return out;
  }, [checked, dq, brand, picked, sortBy, specSort, okOnly, model, cat]);

  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={boxRef} className="box sheet" role="dialog" aria-modal="true" aria-label={`Choose ${label}`}>
        <div className="mh">
          <h2 style={{ margin: 0 }}>{extraDrive ? 'Add another drive' : `Choose ${label}`}</h2>
          <div className="row">
            {onAddCase && <button onClick={onAddCase} title="Upload photos of your case and the AI fills in its details"><span className="hide-sm">Case not listed?&nbsp;</span>Add from photos</button>}
            <button className="ghost icon" onClick={onClose} aria-label="Close" title="Close (Esc)"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg></button>
          </div>
        </div>
        <div className="filters">
          <input ref={search} type="search" placeholder={`Search ${label.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} />
          <button className={`show-sm${showFilters ? ' on' : ''}`} aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}>
            Filters{activeFilters ? ` (${activeFilters})` : ''}
          </button>
          <div className={`more${showFilters ? ' open' : ''}`}>
          {brands.length > 1 && (
            <select value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="Brand">
              <option value="">All brands</option>
              {brands.map((b) => <option key={b}>{b}</option>)}
            </select>
          )}
          {facets.map((f) => (
            <select key={f.label} value={picked[f.label] ?? ''} onChange={(e) => setPicked({ ...picked, [f.label]: e.target.value })} aria-label={f.label}>
              <option value="">{f.label}: any</option>
              {f.values.map((v) => <option key={v}>{v}</option>)}
            </select>
          ))}
          <select value={sortBy} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
            <option value="name">Name</option>
            {anyPriced && <option value="price">Price: low to high</option>}
            {anyPriced && <option value="priceDesc">Price: high to low</option>}
            {SORTS[cat].map((s, i) => <option key={s.label} value={`spec:${i}`}>{s.label}</option>)}
          </select>
          {in3d && (
            <select value={model} onChange={(e) => setModel(e.target.value as typeof model)} aria-label="3D model">
              <option value="">3D model: any</option>
              <option value="yes">Has its own 3D model</option>
              <option value="no">No model yet</option>
            </select>
          )}
          <label><input type="checkbox" checked={okOnly} onChange={(e) => setOkOnly(e.target.checked)} /> Compatible only</label>
          </div>
          {items && <span className="hint count">{rows.length === items.length ? `${items.length} parts` : `${rows.length} of ${items.length} parts`}</span>}
        </div>
        {cmpParts.length > 0 && (
          <div className="hint" style={{ marginBottom: 6 }}>
            {cmpParts.length < 2 ? `Tick another part to compare (up to ${MAX_COMPARE}).` : `Comparing ${cmpParts.length} parts. Bold rows differ.`}{' '}
            <button onClick={() => setCmp([])}>Clear comparison</button>
          </div>
        )}
        {cmpParts.length >= 2 && <CompareTable cat={cat} parts={cmpParts} onRemove={toggleCmp} onPick={onPick} />}
        <div className="tw">
          {error ? (
            <div className="chk bad">{error}</div>
          ) : !items ? (
            <div className="hint">Loading…</div>
          ) : (
            <table className="plist">
              <tbody>
                {rows.map(({ p, problem }) => (
                  <tr key={p.slug}>
                    <td className="ck">
                      <input
                        type="checkbox"
                        aria-label={`Compare ${p.name}`}
                        title="Compare"
                        checked={cmp.includes(p.slug)}
                        disabled={!cmp.includes(p.slug) && cmp.length >= MAX_COMPARE}
                        onChange={() => toggleCmp(p.slug)}
                      />
                    </td>
                    <td className="im">{onDetails ? <button className="pic-btn" onClick={() => onDetails(p)} aria-label={`Details for ${p.name}`} title="See details"><PartImage part={p} size={44} /></button> : <PartImage part={p} size={44} />}</td>
                    <td className="info">
                      {onDetails ? <button className="name-btn" onClick={() => onDetails(p)} title="See picture, specs and prices">{partName(p)}</button> : <b>{partName(p)}</b>} {!brandInName(p) && <span className="hint">{p.brand}</span>}
                      {p.status === 'pending' && <span className="tag" title="You added this case. Only you see it until it has been checked.">Added by you · not checked</span>}
                      <FanTags part={p} />
                      {in3d && hasCadModel(p.slug) && (
                        <span className="tag model" title="The 3D view shows the maker's own detailed model of this part">3D model</span>
                      )}
                      {in3d && !hasCadModel(p.slug) && hasFanLook(p.slug) && (
                        <span className="tag model" title="The 3D view draws this fan's own frame, blades, hub and lighting, from the maker's photos">3D look</span>
                      )}
                      {in3d && hasPumpLook(p.slug) && (
                        <span className="tag model" title="The 3D view draws this cooler's own pump head, screen and lighting, from the maker's specs and photos">3D look</span>
                      )}
                      {in3d && p.category === 'gpu' && gpuLookFor(p) && (
                        <span className="tag model" title="The 3D view draws this card in its own line's look: shroud trim, fans, lights, backplate and power plugs, from reviews and the maker's specs">3D look</span>
                      )}
                      <div className="hint">{specLine(p)}</div>
                      {alsoSoldAs(p) && <div className="hint">{alsoSoldAs(p)}</div>}
                    </td>
                    <td className="st">{problem ? <span className="chk bad">{problem}</span> : <span className="chk ok">Compatible</span>}</td>
                    <td className="pr">
                      {priceText(p)}
                      {p.best && <div className="hint">{priceSource(p.best)}</div>}
                    </td>
                    <td className="ac">{!extraDrive && parts[cat]?.slug === p.slug ? <button className="on" onClick={() => onPick(p)}>✓ Selected</button> : <button className="pri" onClick={() => onPick(p)}>Add</button>}</td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td className="hint">No parts match. Try clearing a filter or unticking "Compatible only".{onAddCase && <> Can't find your case? <button onClick={onAddCase}>Add it from photos</button></>}</td></tr>}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
