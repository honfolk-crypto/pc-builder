import { CATEGORIES, fanCount, fanTotalCents, formatPrice, type LcdChoice, type CaseSpecs, type CoolSpecs, type GpuSpecs, type MoboSpecs, type Part, type PsuSpecs, type RamSpecs, type StorSpecs, type FanPreset, type Problem } from '@pcbuilder/shared';
import { lazy, Suspense, useMemo, useState, type MouseEvent } from 'react';
import { priceOf } from '../format';
import { renderScene, type SceneInput } from '../lib/renderSvg';
import { caseOf, typed, type BuilderState } from '../store';
import { PumpScreenControls } from './PumpScreen';

// three.js is large, so the 3D view loads only when it is first shown.
const Viewer3D = lazy(() => import('./Viewer3D'));

interface Props {
  state: BuilderState;
  problems: Problem[];
  onSelect: (id: string) => void;
  onPreset: (p: FanPreset) => void;
  onSpin: () => void;
  onLcd: (lcd: LcdChoice) => void;
}

export function Preview({ state, problems, onSelect, onPreset, onSpin, onLcd }: Props) {
  const c = caseOf(state);
  const p = state.parts;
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
        fans: state.fans,
        lcd: state.lcd,
        selected: state.sel,
        spin: state.spin,
      }),
    [c, p, state.radPos, state.radTubes, state.gpuMount, state.fans, state.lcd, state.sel, state.spin],
  );
  const svg = useMemo(() => renderScene(scene), [scene]);
  const [mode, setMode] = useState<'3d' | 'flat'>('3d');

  const click = (e: MouseEvent) => {
    const el = (e.target as Element).closest('[data-id]');
    if (el) onSelect(el.getAttribute('data-id')!);
  };

  const chosen = CATEGORIES.filter(({ key }) => p[key]);
  const all = [...chosen.map(({ key }) => p[key]!), ...state.extra];
  const total = all.reduce((t, part) => t + (priceOf(part)?.cents ?? 0), 0) + (p.fan ? 0 : fanTotalCents(state.fans, c?.specs, typed<CoolSpecs>(p.cool), state.radPos));
  const live = all.filter((part) => part.best).length;
  const unpriced = all.filter((part) => !priceOf(part)).length;

  let intake = 0;
  let exhaust = 0;
  const lines: string[] = [];
  if (c) {
    for (const z of c.specs.zones) {
      const zs = state.fans[z.id];
      const on = zs?.slots.filter((f) => f.on).length ?? 0;
      if (!zs || !on) continue;
      if (zs.dir === 'in') intake += on; else exhaust += on;
      lines.push(`${z.label.replace(/ \(.*\)/, '')}: ${on}×${zs.size} mm (${zs.dir === 'in' ? 'intake' : 'exhaust'})`);
    }
  }


  return (
    <div className="card">
      <div className="row" role="tablist" aria-label="Preview style" style={{ marginBottom: 8 }}>
        <button role="tab" aria-selected={mode === '3d'} className={mode === '3d' ? 'on' : ''} onClick={() => setMode('3d')}>3D view</button>
        <button role="tab" aria-selected={mode === 'flat'} className={mode === 'flat' ? 'on' : ''} onClick={() => setMode('flat')}>Flat plan</button>
      </div>
      {mode === '3d' ? (
        c ? (
          <Suspense fallback={<div className="stage three loading">Loading 3D view…</div>}>
            <Viewer3D scene={scene} />
          </Suspense>
        ) : (
          <p className="hint">Choose a case to see your build in 3D.</p>
        )
      ) : (
        <>
          <div className={`stage${state.spin ? '' : ' paused'}`}>
            <svg viewBox="0 0 580 580" aria-label="Schematic of the selected case, seen from the glass side panel" onClick={click} dangerouslySetInnerHTML={{ __html: svg }} />
          </div>
          <p className="hint" style={{ margin: '8px 0 0' }}>Schematic drawn to scale (side panel view) from published specs, not a product photo. Click a fan slot to edit it.</p>
        </>
      )}
      {scene.cool?.type === 'AIO' && scene.cool.specs.lcd && <PumpScreenControls name={`${scene.cool.brand} ${scene.cool.name}`} screen={scene.cool.specs.lcd} lcd={state.lcd} onLcd={onLcd} />}
      <div className="between">
        <div>
          <div className="hint">Estimated parts total</div>
          <div className="tot">{formatPrice(Math.round(total / 100) * 100)}</div>
          <div className="hint small">{live} of {all.length} parts use the lowest retailer price (out-of-stock excluded); the rest use sample prices.{unpriced > 0 && ` ${unpriced} ${unpriced === 1 ? 'part has' : 'parts have'} no price yet and ${unpriced === 1 ? "isn't" : "aren't"} counted.`}</div>
        </div>
        <div className="row">
          <button onClick={() => onPreset('starter')}>{c && c.specs.sv ? 'Included fans' : 'Typical layout'}</button>
          <button onClick={() => onPreset('silent')}>Silent</button>
          <button onClick={() => onPreset('airflow')}>Airflow</button>
          <button onClick={() => onPreset('show')}>Showcase</button>
          <button className={state.spin ? 'on' : ''} onClick={onSpin}>Spin: {state.spin ? 'on' : 'off'}</button>
        </div>
      </div>
      <div className="hint" style={{ marginTop: 8 }}>
        {chosen.length} of {CATEGORIES.length} parts · {fanCount(state.fans)} fans{c ? ` · ${intake} intake / ${exhaust} exhaust` : ''}
        {problems.length > 0 && <> · <span className="chk bad inline">{problems.length} issue{problems.length > 1 ? 's' : ''}</span></>}
        {lines.map((l) => <div key={l}>{l}</div>)}
      </div>
    </div>
  );
}
