import { useMemo, type KeyboardEvent } from 'react';
import { FAN_COLORS, fanBill, fillPack, radBase, railSlack, setZoneSize, zoneFanSlug, type CaseSpecs, type CoolSpecs, type FanColor, type FanRgb, type FanSlot, type FanSpecs, type FanState, type PartDto, type Part } from '@pcbuilder/shared';
import { caseOf, typed, type BuilderState } from '../store';
import { CAD_MODELS, cadFanForSize, hasCadModel } from '../lib/cadList';
import { asFan, useFanCatalog } from '../lib/fanCatalog';
import { FanTags } from './FanTags';

interface Props {
  state: BuilderState;
  onFans: (f: FanState) => void;
  onSelect: (id: string) => void;
}

const short = (label: string) => label.replace(/ \(.*\)/, '');
const fanSpecs = (p: PartDto) => p.specs as unknown as FanSpecs;
const fullName = (p: PartDto) => `${p.brand} ${p.name}`;

/**
 * The same fan line in another size, for "use in every position": the maker's matching 120/140 mm model, else a fan
 * of the same brand, blades and pack size whose name only differs by its size (UNI FAN TL 120 and TL 140).
 */
function sameLine(p: PartDto, size: number, catalog: Map<string, PartDto>): string | null {
  if (fanSpecs(p).size === size) return p.slug;
  const pair = cadFanForSize(p.slug, size);
  if (pair) return pair;
  const key = (q: PartDto) => q.name.replace(/1[24]0?/g, '#');
  const f = fanSpecs(p);
  for (const q of catalog.values()) {
    const g = fanSpecs(q);
    if (q.brand === p.brand && g.size === size && g.n === f.n && !!g.rev === !!f.rev && key(q) === key(p)) return q.slug;
  }
  return null;
}

export function FanEditor({ state, onFans, onSelect }: Props) {
  const fanCat = useFanCatalog();
  const c = caseOf(state);
  const caseFan = state.parts.fan ?? null;
  const cool = typed<CoolSpecs>(state.parts.cool);
  const ctx = { c: c?.specs, cooler: cool, radPos: state.radPos, caseFan: asFan(caseFan), lookup: (slug: string) => asFan(fanCat.get(slug)) ?? undefined };
  const bill = useMemo(() => fanBill(state.fans, ctx), [state.fans, state.parts, state.radPos, fanCat]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!c || !state.sel) {
    return <div className="card" id="fan-editor"><h2>Fan editor</h2><div className="hint">Choose a case to unlock its fan positions.</div></div>;
  }
  const spec = c as Part<CaseSpecs>;
  const zones = spec.specs.zones.filter((q) => state.fans[q.id]);
  const [zid, si] = state.sel.split(':') as [string, string];
  const idx = Number(si);
  const z = spec.specs.zones.find((q) => q.id === zid)!;
  const zs = state.fans[zid]!;
  const f = zs.slots[idx]!;
  const radHere = state.radPos === zid && cool?.type === 'AIO' && !!cool.specs.r;

  // Every fan spot in case order, for previous / next.
  const spots = zones.flatMap((q) => state.fans[q.id]!.slots.map((_, i) => `${q.id}:${i}`));
  const at = spots.indexOf(state.sel);
  const step = (d: number) => onSelect(spots[(at + d + spots.length) % spots.length]!);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    }
  };

  const setZone = (patch: Partial<typeof zs>) => onFans({ ...state.fans, [zid]: { ...zs, ...patch } });
  const setSlot = (patch: Partial<FanSlot>) => setZone({ slots: zs.slots.map((s, i) => (i === idx ? { ...s, ...patch } : s)) });
  const setAll = (fn: (s: FanSlot) => FanSlot) => setZone({ slots: zs.slots.map(fn) });
  const copyStyle = (everywhere: boolean) => {
    const style = { color: f.color, rgb: f.rgb, glow: f.glow };
    const next: FanState = {};
    for (const [id, zone] of Object.entries(state.fans)) {
      next[id] = everywhere || id === zid ? { ...zone, slots: zone.slots.map((s) => (s.on ? { ...s, ...style } : s)) } : zone;
    }
    onFans(next);
  };

  // The fan this position uses: its own pick, else the Case Fans pick when it is this size.
  const slugHere = zoneFanSlug(zs, asFan(caseFan));
  const partHere = slugHere ? (slugHere === caseFan?.slug ? caseFan : fanCat.get(slugHere)) ?? null : null;
  const lineHere = slugHere ? bill.lines.find((l) => l.slug === slugHere) : undefined;
  const caseFanFits = !!caseFan && fanSpecs(caseFan).size === zs.size;
  // 3D model shown: the fan's own, else (for a Case Fans pick of the other size) its matching line, as before.
  const cadHere = zs.model === 'none' ? null : (zs.model ?? cadFanForSize(caseFan?.slug, zs.size));
  const cadShown = cadHere && CAD_MODELS[cadHere]?.size === zs.size ? cadHere : null;
  const ofSize = [...fanCat.values()].filter((p) => fanSpecs(p).size === zs.size).sort((a, b) => fullName(a).localeCompare(fullName(b)));
  const withModel = ofSize.filter((p) => hasCadModel(p.slug));
  const others = ofSize.filter((p) => !hasCadModel(p.slug));
  const optionText = (p: PartDto) => {
    const s = fanSpecs(p);
    return [fullName(p), s.rev ? 'reverse blade' : null, s.n > 1 ? `${s.n} pack` : null].filter(Boolean).join(' · ');
  };

  const pickModel = (v: string) => {
    const { model: _old, ...rest } = zs;
    let next: FanState = { ...state.fans, [zid]: v ? { ...rest, model: v } : rest };
    // A pack fills as many fans as it holds, starting here.
    const p = v === '' ? (caseFanFits ? caseFan : null) : v === 'none' ? null : fanCat.get(v) ?? null;
    if (p && fanSpecs(p).n > 1) {
      const n = fanSpecs(p).n;
      const used = fanBill(next, ctx).lines.find((l) => l.slug === p.slug)?.fans ?? 0;
      next = fillPack(next, p.slug, Math.ceil(Math.max(used, 1) / n) * n, ctx, [zid]);
    }
    onFans(next);
  };

  const missing: number[] = [];
  const useEverywhere = () => {
    if (!partHere) return;
    const next: FanState = {};
    for (const [id, zone] of Object.entries(state.fans)) {
      const m = sameLine(partHere, zone.size, fanCat);
      next[id] = m ? { ...zone, model: m } : zone;
    }
    onFans(next);
  };
  if (partHere) for (const n of new Set(Object.values(state.fans).map((q) => q.size))) if (!sameLine(partHere, n, fanCat)) missing.push(n);

  const zoneSummary = (id: string) => {
    const q = state.fans[id]!;
    const on = q.slots.filter((s) => s.on).length;
    return `${on}/${q.slots.length} · ${q.dir === 'in' ? 'intake' : 'exhaust'}`;
  };
  const rev = !!(partHere && fanSpecs(partHere).rev);

  return (
    <div className="card fan-editor" id="fan-editor">
      <h2>Fan editor</h2>
      <div className="fe-tabs" role="tablist" aria-label="Fan positions">
        {zones.map((q) => (
          <button key={q.id} role="tab" aria-selected={q.id === zid} className={q.id === zid ? 'on' : ''} onClick={() => onSelect(`${q.id}:0`)}>
            <b>{short(q.label)}</b>
            <span className="hint">{zoneSummary(q.id)}</span>
          </button>
        ))}
      </div>

      <div className="fe-nav" onKeyDown={onKey}>
        <button onClick={() => step(-1)} aria-label="Previous fan">‹ Prev</button>
        <span className="fe-where">
          <b>{short(z.label)}</b> · fan {idx + 1} of {zs.slots.length}
          <span className="hint"> · {at + 1}/{spots.length} spots</span>
        </span>
        <button onClick={() => step(1)} aria-label="Next fan">Next ›</button>
      </div>

      <section className="fe-sec" aria-label={`${short(z.label)} position`}>
        <h3>{short(z.label)} position</h3>
        <label htmlFor="fan-model">Fan model ({zs.size} mm)</label>
        <select id="fan-model" value={zs.model ?? ''} onChange={(e) => pickModel(e.target.value)}>
          <option value="">{caseFanFits ? `Same as Case Fans: ${fullName(caseFan!)}` : 'Same as Case Fans (none in this size)'}</option>
          <option value="none">Plain fan (no model picked, sample price)</option>
          {withModel.length > 0 && <optgroup label="With a detailed 3D model">{withModel.map((p) => <option key={p.slug} value={p.slug}>{optionText(p)}</option>)}</optgroup>}
          {others.length > 0 && <optgroup label="Other fans">{others.map((p) => <option key={p.slug} value={p.slug}>{optionText(p)}</option>)}</optgroup>}
        </select>
        {partHere && (
          <div className="fe-model">
            <div><FanTags part={partHere} />{cadShown ? <span className="tag model">3D model</span> : <span className="tag nomodel">Drawn fan</span>}</div>
            {lineHere && (
              <div className="hint">
                {lineHere.fans} {fullName(partHere)} fan{lineHere.fans === 1 ? '' : 's'} in the build
                {lineHere.perPack > 1 ? ` · ${lineHere.packs} pack${lineHere.packs === 1 ? '' : 's'} of ${lineHere.perPack}` : ''}
                {lineHere.spare > 0 ? ` · ${lineHere.spare} spare: pick this fan for another position to use ${lineHere.spare === 1 ? 'it' : 'them'}` : ''}
              </div>
            )}
            <button onClick={useEverywhere} title="Also uses the same fan line in the other size where a position differs">Use in every position</button>
            {missing.length > 0 && <div className="hint">No {partHere.name} in {missing.join(', ')} mm, so those positions keep their own choice.</div>}
          </div>
        )}
        {!partHere && cadShown && <div className="hint">The 3D view shows {CAD_MODELS[cadShown]!.name} here.</div>}

        <label>Fan size{radHere ? ' (set by the radiator)' : ''}</label>
        <div className="row">
          {Object.keys(z.opts).map(Number).map((n) => (
            <button
              key={n}
              disabled={radHere && n !== radBase(cool!.specs.r!)}
              className={zs.size === n ? 'on' : ''}
              onClick={() => {
                const next = setZoneSize(spec.specs, state.fans, zid, n);
                onFans(next);
                if (idx >= next[zid]!.slots.length) onSelect(`${zid}:0`);
              }}
            >
              {z.opts[String(n)]}×{n} mm
            </button>
          ))}
        </div>
        <label>Airflow</label>
        <div className="row">
          <button className={zs.dir === 'in' ? 'on' : ''} onClick={() => setZone({ dir: 'in' })}>Intake</button>
          <button className={zs.dir === 'out' ? 'on' : ''} onClick={() => setZone({ dir: 'out' })}>Exhaust</button>
          <button onClick={() => setAll((s) => ({ ...s, on: true }))}>Fill position</button>
          <button onClick={() => setAll((s) => ({ ...s, on: false }))}>Clear position</button>
        </div>
        <div className="hint">
          {rev
            ? `Reverse-blade fans: the open blade side faces ${zs.dir === 'in' ? 'into the case' : 'out of the case'} and the struts face ${zs.dir === 'in' ? 'out' : 'in'}, the opposite of a standard fan. Air still goes ${zs.dir === 'in' ? 'in' : 'out'}.`
            : `Standard fans: the open blade side faces ${zs.dir === 'in' ? 'out of the case' : 'into the case'} and the struts face ${zs.dir === 'in' ? 'in' : 'out'}.`}
        </div>
        {railSlack(z, zs.size, zs.slots.length) > 0 && (
          <>
            <label htmlFor="shift">Slide along the rail{radHere ? ' (moves the radiator too)' : ''}</label>
            <div className="row" style={{ alignItems: 'center' }}>
              <span className="hint">Rear</span>
              <input id="shift" type="range" min={0} max={100} value={Math.round((zs.shift ?? 0.5) * 100)} onChange={(e) => setZone({ shift: Number(e.target.value) / 100 })} />
              <span className="hint">Front</span>
              <button onClick={() => setZone({ shift: 0.5 })}>Centre</button>
            </div>
          </>
        )}
      </section>

      <section className="fe-sec" aria-label="This fan">
        <h3>Fan {idx + 1}</h3>
        <div className="row" onKeyDown={onKey}>
          {zs.slots.map((s, i) => (
            <button key={i} className={i === idx ? 'on' : ''} style={{ opacity: s.on ? 1 : 0.65 }} aria-pressed={i === idx} onClick={() => onSelect(`${zid}:${i}`)}>
              {i + 1}{s.on ? '' : ' (empty)'}
            </button>
          ))}
        </div>
        <div style={{ marginTop: 10 }}>
          <button className={f.on ? 'on' : ''} onClick={() => setSlot({ on: !f.on })}>{f.on ? 'Installed' : 'Empty – click to add'}</button>
        </div>
        <div style={{ opacity: f.on ? 1 : 0.4, pointerEvents: f.on ? 'auto' : 'none' }}>
          {cadShown && <div className="hint" style={{ marginTop: 8 }}>The 3D view shows {CAD_MODELS[cadShown]!.name} in its real colours. Frame colour and lighting apply to the drawn fan and the flat plan.</div>}
          <label>Frame colour</label>
          <div className="row">
            {(Object.keys(FAN_COLORS) as FanColor[]).map((col) => (
              <button
                key={col}
                className="sw"
                title={col}
                aria-label={col}
                style={{ background: FAN_COLORS[col], outline: f.color === col ? '3px solid var(--accent)' : '1px solid var(--line)' }}
                onClick={() => setSlot({ color: col })}
              />
            ))}
          </div>
          <label>RGB lighting</label>
          <div className="row">
            {(['none', 'static', 'rainbow'] as FanRgb[]).map((m) => (
              <button key={m} className={f.rgb === m ? 'on' : ''} onClick={() => setSlot({ rgb: m })}>{m[0]!.toUpperCase() + m.slice(1)}</button>
            ))}
            <input type="color" value={f.glow} disabled={f.rgb !== 'static'} title="Glow colour" aria-label="Glow colour" onChange={(e) => setSlot({ glow: e.target.value })} />
          </div>
          <label>Bulk</label>
          <div className="row">
            <button onClick={() => copyStyle(false)}>Copy style to this position</button>
            <button onClick={() => copyStyle(true)}>Copy style to all fans</button>
          </div>
        </div>
      </section>
    </div>
  );
}
