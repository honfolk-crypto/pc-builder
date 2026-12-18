import { CATEGORIES, fanCount, formatPrice, zoneFanSlug, zoneReverse, type FanSpecs, type FanState, type LcdChoice, type CaseSpecs, type CoolSpecs, type GpuSpecs, type MoboSpecs, type Part, type PsuSpecs, type RamSpecs, type StorSpecs, type Problem } from '@pcbuilder/shared';
import { lazy, Suspense, useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { buildTotal, totalNote } from '../lib/total';
import { asFan, useFanCatalog } from '../lib/fanCatalog';
import { Money } from './Money';
import { renderScene, type SceneInput } from '../lib/renderSvg';
import { caseOf, typed, type BuilderState } from '../store';
import { PumpScreenControls } from './PumpScreen';
import { pumpColours, pumpLookFor } from '../lib/pumpLookList';
import { coolerFlow } from '../lib/coolerFlow';

// three.js is large, so the 3D view loads only when it is first shown.
// It is fetched ahead, once a case is chosen and the page is idle, or as soon as the pointer nears the 3D tab, so the
// switch feels instant.
const load3d = () => import('./Viewer3D');
const Viewer3D = lazy(load3d);

type Mode = '3d' | 'flat';
const MODE_KEY = 'pcb-preview';
/** The flat plan shows first; a switch to 3D is remembered in this browser. */
const readMode = (): Mode => {
  try {
    return localStorage.getItem(MODE_KEY) === '3d' ? '3d' : 'flat';
  } catch {
    return 'flat';
  }
};

interface Props {
  state: BuilderState;
  problems: Problem[];
  onSelect: (id: string) => void;
  onLcd: (lcd: LcdChoice) => void;
  /** Opens the case picker from the empty preview. */
  onChooseCase?: () => void;
  /** The fan editor, shown right under the 2D / 3D view. */
  fanEditor?: ReactNode;
}

export function Preview({ state, problems, onSelect, onLcd, onChooseCase, fanEditor }: Props) {
  const c = caseOf(state);
  const p = state.parts;
  const fanCat = useFanCatalog();
  // Positions whose fans are reverse-blade, so both views turn them round (air still flows the way the position is set).
  const reverse = useMemo(() => {
    const out: Record<string, boolean> = {};
    for (const [id, zs] of Object.entries(state.fans)) if (zoneReverse(zs, asFan(p.fan), (slug) => asFan(fanCat.get(slug)) ?? undefined)) out[id] = true;
    return out;
  }, [state.fans, p.fan, fanCat]);
  // A position with a fan model picked takes its colour from that model: one of the colours it is sold in (the fan
  // editor's colour choice), else the one its name gives.
  const fans = useMemo(() => {
    const out: FanState = {};
    for (const [id, zs] of Object.entries(state.fans)) {
      const slug = zoneFanSlug(zs, asFan(p.fan));
      const part = slug ? (slug === p.fan?.slug ? p.fan : fanCat.get(slug)) : null;
      const sold = part ? (part.specs as unknown as FanSpecs).col : undefined;
      const named = part ? (/white/i.test(part.name) ? 'White' : 'Black') : null;
      out[id] = part ? { ...zs, slots: zs.slots.map((f) => ({ ...f, color: sold?.length ? (sold.includes(f.color) ? f.color : sold[0]!) : named! })) } : zs;
    }
    return out;
  }, [state.fans, p.fan, fanCat]);
  // Frame thickness of each position's fan model when it isn't 25 mm (TL and Air Fusion 28, Phanteks T30 and D30 30),
  // so the 3D view draws them at their real size.
  const thick = useMemo(() => {
    const out: Record<string, number> = {};
    for (const [id, zs] of Object.entries(state.fans)) {
      const slug = zoneFanSlug(zs, asFan(p.fan));
      const part = slug ? (slug === p.fan?.slug ? p.fan : fanCat.get(slug)) : null;
      const sp = part ? (part.specs as unknown as FanSpecs) : null;
      if (sp?.t && sp.size === zs.size) out[id] = sp.t;
    }
    return out;
  }, [state.fans, p.fan, fanCat]);
  const scene = useMemo<SceneInput>(
    () => ({
        case: c,
        mobo: typed<MoboSpecs>(p.mobo),
        cpu: p.cpu ?? null,
        cool: typed<CoolSpecs>(p.cool),
        ram: typed<RamSpecs>(p.ram),
        gpu: typed<GpuSpecs>(p.gpu),
        stor: typed<StorSpecs>(p.stor),
        psu: typed<PsuSpecs>(p.psu),
        fan: p.fan ?? null,
        radPos: state.radPos,
        radTubes: state.radTubes,
        gpuMount: state.gpuMount,
        fans,
        reverse,
        thick,
        lcd: state.lcd,
        selected: state.sel,
        spin: state.spin,
      }),
    [c, p, state.radPos, state.radTubes, state.gpuMount, fans, reverse, thick, state.lcd, state.sel, state.spin],
  );
  const svg = useMemo(() => renderScene(scene), [scene]);
  const flow = useMemo(() => coolerFlow(c, scene.cool, state.radPos, state.fans), [c, scene.cool, state.radPos, state.fans]);
  const [mode, setModeState] = useState<Mode>(readMode);
  const setMode = (m: Mode) => {
    setModeState(m);
    try { localStorage.setItem(MODE_KEY, m); } catch { /* private mode: just don't remember */ }
  };

  const hasCase = !!c;
  useEffect(() => {
    if (!hasCase) return;
    const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 1500));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const id = idle(() => void load3d().catch(() => {}));
    return () => cancel(id);
  }, [hasCase]);

  const click = (e: MouseEvent) => {
    const el = (e.target as Element).closest('[data-id]');
    if (el) onSelect(el.getAttribute('data-id')!);
  };

  const chosen = CATEGORIES.filter(({ key }) => p[key]);
  const totals = buildTotal(state, fanCat);
  const { cents: total, count } = totals;

  let intake = 0;
  let exhaust = 0;
  if (c) {
    for (const z of c.specs.zones) {
      const zs = state.fans[z.id];
      const on = zs?.slots.filter((f) => f.on).length ?? 0;
      if (zs?.dir === 'in') intake += on; else exhaust += on;
    }
  }


  return (
    <div className="card">
      <div className="seg" role="tablist" aria-label="Preview style" style={{ marginBottom: 10 }}>
        <button role="tab" aria-selected={mode === 'flat'} className={mode === 'flat' ? 'on' : ''} onClick={() => setMode('flat')}>2D view</button>
        <button role="tab" aria-selected={mode === '3d'} className={mode === '3d' ? 'on' : ''} onPointerEnter={() => void load3d().catch(() => {})} onFocus={() => void load3d().catch(() => {})} onClick={() => setMode('3d')}>3D view</button>
      </div>
      {!c ? (
          <div className="stage empty">
            <svg className="empty-art" viewBox="0 0 120 120" aria-hidden="true">
              <rect x="30" y="12" width="60" height="96" rx="6" />
              <rect x="38" y="22" width="44" height="54" rx="3" />
              <circle cx="60" cy="90" r="8" />
              <path d="M44 34h22M44 42h14" />
            </svg>
            <b>Your build appears here</b>
            <span className="hint">Pick a case to start. Every part you add shows up inside it, to scale, as a 2D plan or in 3D.</span>
            {onChooseCase && <button className="pri" onClick={onChooseCase}>Choose a case</button>}
          </div>
      ) : mode === '3d' ? (
          <Suspense fallback={<div className="stage three loading">Loading 3D view…</div>}>
            <Viewer3D scene={scene} below={fanEditor} />
          </Suspense>
      ) : (
        <>
          <div className={`stage${state.spin ? '' : ' paused'}`}>
            <svg viewBox="0 0 580 580" aria-label="Schematic of the selected case, seen from the glass side panel" onClick={click} dangerouslySetInnerHTML={{ __html: svg }} />
          </div>
          <p className="hint" style={{ margin: '8px 0 0' }}>Schematic drawn to scale (side panel view) from published specs, not a product photo. Click a fan to change it below. Arrows show which way the air goes.</p>
        </>
      )}
      {c && mode !== '3d' && fanEditor}
      {c && flow && (
        <p className={`cool-flow${flow.clash ? ' bad' : ''}`}>
          <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h11a3 3 0 1 0-3-3M3 16h15a3 3 0 1 1-3 3M3 12h7" /></svg>
          <span>{flow.text}</span>
        </p>
      )}
      {scene.cool?.type === 'AIO' && scene.cool.specs.lcd && <PumpScreenControls name={`${scene.cool.brand} ${scene.cool.name}`} screen={scene.cool.specs.lcd} est={!!scene.cool.specs.pump?.est} hinge={pumpLookFor(scene.cool.slug) === 'holo'} colours={pumpColours(scene.cool.slug)} lcd={state.lcd} onLcd={onLcd} />}
      {(count > 0 || c) && (
      <div className="between">
        <div>
          <div className="hint">Estimated parts total</div>
          <div className="tot"><Money cents={total} /></div>
          <div className="hint small">{totalNote(totals)} Each part's price is labelled in the parts list.</div>
        </div>
      </div>
      )}
      {count > 0 && <div className="hint" style={{ marginTop: 8 }}>
        {chosen.length} of {CATEGORIES.length} parts · {fanCount(state.fans)} fans{c ? ` · ${intake} intake / ${exhaust} exhaust` : ''}
        {problems.length > 0 && <> · <span className="chk bad inline">{problems.length} issue{problems.length > 1 ? 's' : ''}</span></>}
      </div>}
    </div>
  );
}
