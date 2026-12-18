import { useMemo } from 'react';
import { FAN_COLORS, fanBill, fillPack, radBase, railSlack, setZoneSize, zoneFanSlug, type CaseSpecs, type CoolSpecs, type FanPreset, type FanRgb, type FanSlot, type FanSpecs, type FanState, type PartDto, type Part } from '@pcbuilder/shared';
import { caseOf, typed, type BuilderState } from '../store';
import { CAD_MODELS, cadFanForSize, hasCadModel } from '../lib/cadList';
import { LOOK_INFO, fanLookFor, hasFanLook } from '../lib/fanLookList';
import { asFan, useFanCatalog } from '../lib/fanCatalog';
import { FanTags } from './FanTags';

interface Props {
  state: BuilderState;
  onFans: (f: FanState) => void;
  onSelect: (id: string) => void;
  onPreset: (p: FanPreset) => void;
  onSpin: () => void;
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

export function FanEditor({ state, onFans, onSelect, onPreset, onSpin }: Props) {
  const fanCat = useFanCatalog();
  const c = caseOf(state);
  const caseFan = state.parts.fan ?? null;
  const cool = typed<CoolSpecs>(state.parts.cool);
  const ctx = { c: c?.specs, cooler: cool, radPos: state.radPos, caseFan: asFan(caseFan), lookup: (slug: string) => asFan(fanCat.get(slug)) ?? undefined };
  const bill = useMemo(() => fanBill(state.fans, ctx), [state.fans, state.parts, state.radPos, fanCat]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!c) return null;
  const spec = c as Part<CaseSpecs>;
  const zones = spec.specs.zones.filter((q) => state.fans[q.id]);
  if (!zones.length) return null;
  // The position picked in the editor or by clicking a fan in the preview; the first one until then.
  const sel = state.sel && state.fans[state.sel.split(':')[0]!] ? state.sel : `${zones[0]!.id}:0`;
  const [zid, si] = sel.split(':') as [string, string];
  const z = spec.specs.zones.find((q) => q.id === zid)!;
  const zs = state.fans[zid]!;
  const idx = Math.min(Number(si) || 0, zs.slots.length - 1);
  const f = zs.slots[idx]!;
  const radHere = state.radPos === zid && cool?.type === 'AIO' && !!cool.specs.r;

  const setZone = (patch: Partial<typeof zs>) => onFans({ ...state.fans, [zid]: { ...zs, ...patch } });
  const setAll = (patch: Partial<FanSlot>) => setZone({ slots: zs.slots.map((s) => ({ ...s, ...patch })) });
  const lightsEverywhere = () => {
    const style = { rgb: f.rgb, glow: f.glow };
    const next: FanState = {};
    for (const [id, zone] of Object.entries(state.fans)) next[id] = { ...zone, slots: zone.slots.map((s) => ({ ...s, ...style })) };
    onFans(next);
  };
  const toggleFan = (i: number) => {
    setZone({ slots: zs.slots.map((s, j) => (j === i ? { ...s, on: !s.on } : s)) });
    onSelect(`${zid}:${i}`);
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
  // The fan's own look, drawn from the maker's photos, when it has no maker model.
  const lookShown = !cadShown && zs.model !== 'none' ? fanLookFor(zs.model ?? caseFan?.slug, zs.size) : null;
  const ownModel = (p: PartDto) => hasCadModel(p.slug) || hasFanLook(p.slug);
  const withModel = ofSize.filter(ownModel);
  const others = ofSize.filter((p) => !ownModel(p));
  const optionText = (p: PartDto) => {
    const s = fanSpecs(p);
    return [fullName(p), s.rev ? 'reverse blade' : null, s.uni ? `one ${s.uni * s.size} mm frame` : s.n > 1 ? `${s.n} pack` : null, uniMisfit(p) ? `needs a row of ${s.uni}` : null].filter(Boolean).join(' · ');
  };
  // A one-piece frame only fits a position that takes exactly its fans in a row, so it can't be picked anywhere else.
  const uniMisfit = (p: PartDto) => {
    const u = fanSpecs(p).uni;
    return !!u && u !== zs.slots.length;
  };

  // Frame colours the fan here is sold in (from the catalogue), for the colour choice.
  const colours = (partHere ? fanSpecs(partHere).col : undefined) ?? [];
  const shownColour = colours.includes(f.color) ? f.color : colours[0];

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

  const onCount = (id: string) => state.fans[id]!.slots.filter((s) => s.on).length;
  const rev = !!(partHere && fanSpecs(partHere).rev);
  const sizes = Object.keys(z.opts).map(Number);
  const hasSlide = railSlack(z, zs.size, zs.slots.length) > 0;
  const lights: { m: FanRgb; label: string }[] = [{ m: 'none', label: 'Off' }, { m: 'static', label: 'One colour' }, { m: 'rainbow', label: 'Rainbow' }];

  return (
    <section className="fan-editor" id="fan-editor" aria-label="Fans">
      <div className="fe-head">
        <h3>Fans</h3>
        <button className={state.spin ? 'on' : ''} aria-pressed={state.spin} onClick={onSpin} title="Animate the fans">{state.spin ? 'Spinning' : 'Still'}</button>
      </div>
      <div className="fe-quick">
        <span className="hint">Quick setup</span>
        <div className="row">
          <button onClick={() => onPreset('starter')}>{spec.specs.sv ? 'Included fans' : 'Typical'}</button>
          <button onClick={() => onPreset('silent')}>Quiet</button>
          <button onClick={() => onPreset('airflow')}>Max airflow</button>
          <button onClick={() => onPreset('show')}>Showcase</button>
        </div>
      </div>

      <div className="fe-tabs" role="tablist" aria-label="Fan positions">
        {zones.map((q) => (
          <button key={q.id} role="tab" aria-selected={q.id === zid} className={q.id === zid ? 'on' : ''} onClick={() => onSelect(`${q.id}:0`)}>
            <b>{short(q.label)}</b>
            <span className="hint">{onCount(q.id)} {state.fans[q.id]!.dir === 'in' ? '↓ in' : '↑ out'}</span>
          </button>
        ))}
      </div>

      <div className="fe-body">
        <div className="fe-line">
          <span className="fe-lab">Fans</span>
          <div className="fe-dots" role="group" aria-label={`${short(z.label)} fans`}>
            {zs.slots.map((s, i) => (
              <button key={i} className={`fe-dot${s.on ? ' on' : ''}${i === idx ? ' sel' : ''}`} aria-pressed={s.on} title={s.on ? 'Remove this fan' : 'Add a fan here'} aria-label={`Fan ${i + 1}: ${s.on ? 'fitted, click to remove' : 'empty, click to add'}`} onClick={() => toggleFan(i)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 12c0-4 2-6 5-6M12 12c4 0 6 2 6 5M12 12c0 4-2 6-5 6M12 12c-4 0-6-2-6-5" /></svg>
              </button>
            ))}
          </div>
          <span className="hint">Tap a fan to add or remove it</span>
        </div>

        <div className="fe-line">
          <span className="fe-lab">Air</span>
          <div className="seg">
            <button className={zs.dir === 'in' ? 'on' : ''} aria-pressed={zs.dir === 'in'} onClick={() => setZone({ dir: 'in' })}>Blows in</button>
            <button className={zs.dir === 'out' ? 'on' : ''} aria-pressed={zs.dir === 'out'} onClick={() => setZone({ dir: 'out' })}>Blows out</button>
          </div>
        </div>

        {sizes.length > 1 && (
          <div className="fe-line">
            <span className="fe-lab">Size</span>
            <div className="row">
              {sizes.map((n) => (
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
                  {z.opts[String(n)]} × {n} mm
                </button>
              ))}
            </div>
            {radHere && <span className="hint">Set by the radiator</span>}
          </div>
        )}

        {colours.length > 1 && (
          <div className="fe-line">
            <span className="fe-lab">Colour</span>
            <div className="row">
              {colours.map((c) => (
                <button key={c} className={shownColour === c ? 'on' : ''} aria-pressed={shownColour === c} onClick={() => setAll({ color: c })}>
                  <span className="fe-swatch" style={{ background: FAN_COLORS[c] }} aria-hidden="true" />
                  {c}
                </button>
              ))}
            </div>
            <button className="link" onClick={() => onFans(Object.fromEntries(Object.entries(state.fans).map(([id, q]) => [id, { ...q, slots: q.slots.map((x) => ({ ...x, color: shownColour! })) }])))}>
              Use this colour on every fan
            </button>
          </div>
        )}

        <div className="fe-line">
          <span className="fe-lab">Lights</span>
          <div className="row">
            {lights.map(({ m, label }) => (
              <button key={m} className={f.rgb === m ? 'on' : ''} aria-pressed={f.rgb === m} onClick={() => setAll({ rgb: m })}>{label}</button>
            ))}
            {f.rgb === 'static' && <input type="color" value={f.glow} title="Light colour" aria-label="Light colour" onChange={(e) => setAll({ glow: e.target.value })} />}
          </div>
          <button className="link" onClick={lightsEverywhere}>Use these lights on every fan</button>
        </div>

        <details className="fe-more">
          <summary>More options{partHere ? `: ${fullName(partHere)}` : ''}</summary>
          <label htmlFor="fan-model">Fan model ({zs.size} mm)</label>
          <select id="fan-model" value={zs.model ?? ''} onChange={(e) => pickModel(e.target.value)}>
            <option value="">{caseFanFits ? `Same as Case Fans: ${fullName(caseFan!)}` : 'Same as Case Fans (none in this size)'}</option>
            <option value="none">Plain fan (no model picked, sample price)</option>
            {withModel.length > 0 && <optgroup label="With its own 3D model">{withModel.map((p) => <option key={p.slug} value={p.slug} disabled={uniMisfit(p) && p.slug !== zs.model}>{optionText(p)}</option>)}</optgroup>}
            {others.length > 0 && <optgroup label="Other fans">{others.map((p) => <option key={p.slug} value={p.slug} disabled={uniMisfit(p) && p.slug !== zs.model}>{optionText(p)}</option>)}</optgroup>}
          </select>
          {partHere && (
            <div className="fe-model">
              <div><FanTags part={partHere} />{cadShown ? <span className="tag model">3D model</span> : lookShown ? <span className="tag model" title="Frame, blades, hub and lighting drawn from the maker's photos">3D look</span> : <span className="tag nomodel">Drawn fan</span>}</div>
              {lineHere && (
                <div className="hint">
                  {lineHere.fans} in the build
                  {lineHere.perPack > 1 ? ` · ${lineHere.packs} pack${lineHere.packs === 1 ? '' : 's'} of ${lineHere.perPack}` : ''}
                  {lineHere.spare > 0 ? ` · ${lineHere.spare} spare` : ''}
                </div>
              )}
              <button onClick={useEverywhere} title="Also uses the same fan line in the other size where a position differs">Use this fan everywhere</button>
              {missing.length > 0 && <div className="hint">No {partHere.name} in {missing.join(', ')} mm, so those positions keep their own fan.</div>}
              {lookShown && LOOK_INFO[lookShown].uni && (
                <div className="hint">
                  One frame holding {LOOK_INFO[lookShown].uni} × {zs.size} mm fans.{' '}
                  {zs.slots.length === LOOK_INFO[lookShown].uni && zs.slots.every((q) => q.on)
                    ? 'The 3D view draws it as one piece across this row.'
                    : `It only fits a row of exactly ${LOOK_INFO[lookShown].uni}, so the 3D view shows plain fans here.`}
                </div>
              )}
              {rev && <div className="hint">Reverse-blade fan: it is turned round so the blades show from inside the case. Air still {zs.dir === 'in' ? 'blows in' : 'blows out'}.</div>}
            </div>
          )}
          {!partHere && cadShown && <div className="hint">The 3D view shows {CAD_MODELS[cadShown]!.name} here.</div>}
          {hasSlide && (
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
        </details>
      </div>
    </section>
  );
}
