import { CATEGORIES, fanCount, fanTotalCents, formatPrice, type CaseSpecs, type CoolSpecs, type GpuSpecs, type MoboSpecs, type Part, type PsuSpecs, type RamSpecs, type StorSpecs, type FanPreset, type Problem } from '@pcbuilder/shared';
import { useMemo, useState, type MouseEvent } from 'react';
import { priceOf } from '../format';
import { renderScene } from '../lib/renderSvg';
import { caseOf, typed, type BuilderState } from '../store';

interface Props {
  state: BuilderState;
  problems: Problem[];
  onSelect: (id: string) => void;
  onPreset: (p: FanPreset) => void;
  onSpin: () => void;
}

export function Preview({ state, problems, onSelect, onPreset, onSpin }: Props) {
  const c = caseOf(state);
  const p = state.parts;
  const svg = useMemo(
    () =>
      renderScene({
        case: c,
        mobo: typed<MoboSpecs>(p.mobo),
        cpu: p.cpu ?? null,
        cool: typed<CoolSpecs>(p.cool),
        ram: typed<RamSpecs>(p.ram),
        gpu: typed<GpuSpecs>(p.gpu),
        stor: typed<StorSpecs>(p.stor),
        psu: typed<PsuSpecs>(p.psu),
        radPos: state.radPos,
        radTubes: state.radTubes,
        fans: state.fans,
        selected: state.sel,
        spin: state.spin,
      }),
    [c, p, state.radPos, state.radTubes, state.fans, state.sel, state.spin],
  );
  const [showPrompt, setShowPrompt] = useState(false);

  const click = (e: MouseEvent) => {
    const el = (e.target as Element).closest('[data-id]');
    if (el) onSelect(el.getAttribute('data-id')!);
  };

  const chosen = CATEGORIES.filter(({ key }) => p[key]);
  const all = [...chosen.map(({ key }) => p[key]!), ...state.extra];
  const total = all.reduce((t, part) => t + (priceOf(part)?.cents ?? 0), 0) + (p.fan ? 0 : fanTotalCents(state.fans));
  const live = all.filter((part) => part.best).length;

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

  const prompt = (() => {
    const fs: string[] = [];
    if (c) {
      for (const z of c.specs.zones) {
        const zs = state.fans[z.id];
        const l = zs?.slots.filter((f) => f.on) ?? [];
        if (!zs || !l.length) continue;
        const styles = [...new Set(l.map((f) => `${zs.size} mm ${f.color.toLowerCase()}${f.rgb === 'none' ? '' : ' ' + (f.rgb === 'rainbow' ? 'rainbow' : f.glow) + ' RGB'}`))].join('/');
        fs.push(`${l.length} ${z.label.replace(/ \(.*\)/, '').toLowerCase()} ${styles} ${zs.dir === 'in' ? 'intake' : 'exhaust'} fan${l.length > 1 ? 's' : ''}`);
      }
    }
    const names = (['mobo', 'cool', 'ram', 'gpu'] as const).map((k) => p[k]?.name).filter(Boolean);
    return `Photorealistic photo of a gaming PC in a ${c ? `${c.brand} ${c.name}` : 'mid tower'} case with a tempered glass side panel, viewed straight on from the glass side. Parts: ${names.join(', ') || 'none yet'}. Fans: ${fs.join('; ') || 'none'}. Keep the layout, part positions and fan counts exactly as in the reference image. Add realistic lighting, glass reflections and RGB glow. Do not add or remove any parts.`;
  })();

  return (
    <div className="card">
      <div className={`stage${state.spin ? '' : ' paused'}`}>
        <svg viewBox="0 0 580 580" aria-label="Schematic of the selected case, seen from the glass side panel" onClick={click} dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
      <p className="hint" style={{ margin: '8px 0 0' }}>Schematic drawn to scale (side panel view) from published specs, not a product photo. Click a fan slot to edit it.</p>
      <div className="between">
        <div>
          <div className="hint">Estimated parts total</div>
          <div className="tot">{formatPrice(Math.round(total / 100) * 100)}</div>
          <div className="hint small">{live} of {all.length} parts use the lowest retailer price (out-of-stock excluded); the rest use sample prices.</div>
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
      <button style={{ marginTop: 10, width: '100%' }} onClick={() => setShowPrompt((v) => !v)}>✨ Enhance with AI (preview prompt)</button>
      {showPrompt && <pre>{prompt}</pre>}
    </div>
  );
}
