import { FAN_COLORS, radBase, railSlack, setZoneSize, type CaseSpecs, type CoolSpecs, type FanColor, type FanRgb, type FanSlot, type FanState, type Part } from '@pcbuilder/shared';
import { caseOf, typed, type BuilderState } from '../store';
import { CAD_MODELS, cadFanForSize, cadFansOfSize } from '../lib/cadList';

interface Props {
  state: BuilderState;
  onFans: (f: FanState) => void;
  onSelect: (id: string) => void;
}

export function FanEditor({ state, onFans, onSelect }: Props) {
  const c = caseOf(state);
  if (!c || !state.sel) {
    return <div className="card" id="fan-editor"><h2>Fan editor</h2><div className="hint">Choose a case to unlock its fan positions.</div></div>;
  }
  const spec = c as Part<CaseSpecs>;
  const [zid, si] = state.sel.split(':') as [string, string];
  const idx = Number(si);
  const z = spec.specs.zones.find((q) => q.id === zid)!;
  const zs = state.fans[zid]!;
  const f = zs.slots[idx]!;
  const cool = typed<CoolSpecs>(state.parts.cool);
  const radHere = state.radPos === zid && cool?.type === 'AIO' && !!cool.specs.r;

  const setSlot = (patch: Partial<FanSlot>) =>
    onFans({ ...state.fans, [zid]: { ...zs, slots: zs.slots.map((s, i) => (i === idx ? { ...s, ...patch } : s)) } });
  const setAll = (fn: (s: FanSlot) => FanSlot) => onFans({ ...state.fans, [zid]: { ...zs, slots: zs.slots.map(fn) } });
  const copyStyle = (everywhere: boolean) => {
    const style = { color: f.color, rgb: f.rgb, glow: f.glow };
    const next: FanState = {};
    for (const [id, zone] of Object.entries(state.fans)) {
      next[id] = everywhere || id === zid ? { ...zone, slots: zone.slots.map((s) => (s.on ? { ...s, ...style } : s)) } : zone;
    }
    onFans(next);
  };

  // The model these fans show: the one chosen here, else the picked case fans when they come in this size.
  const picked = state.parts.fan?.slug;
  const autoSlug = picked && CAD_MODELS[picked]?.size === zs.size ? picked : null;
  const autoName = autoSlug ? CAD_MODELS[autoSlug]!.name : null;
  const modelHere = zs.model === 'none' ? null : (zs.model ?? autoSlug);
  const modelName = modelHere ? CAD_MODELS[modelHere]!.name : '';
  const missing = modelHere
    ? [...new Set(Object.values(state.fans).map((q) => q.size))].filter((n) => !cadFanForSize(modelHere, n))
    : [];
  const useEverywhere = () => {
    const next: FanState = {};
    for (const [id, zone] of Object.entries(state.fans)) {
      const m = cadFanForSize(modelHere, zone.size);
      next[id] = m ? { ...zone, model: m } : zone;
    }
    onFans(next);
  };

  return (
    <div className="card" id="fan-editor">
      <h2>Fan editor</h2>
      <div className="row">
        {spec.specs.zones.map((q) => (
          <button key={q.id} className={q.id === zid ? 'on' : ''} onClick={() => onSelect(`${q.id}:0`)}>{q.label.replace(/ \(.*\)/, '')}</button>
        ))}
      </div>
      <label>{z.label}: fan size{radHere ? ' (set by the radiator)' : ''}</label>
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
        <button className={zs.dir === 'in' ? 'on' : ''} onClick={() => onFans({ ...state.fans, [zid]: { ...zs, dir: 'in' } })}>Intake</button>
        <button className={zs.dir === 'out' ? 'on' : ''} onClick={() => onFans({ ...state.fans, [zid]: { ...zs, dir: 'out' } })}>Exhaust</button>
        <button onClick={() => setAll((s) => ({ ...s, on: true }))}>Fill position</button>
        <button onClick={() => setAll((s) => ({ ...s, on: false }))}>Clear position</button>
      </div>
      <label htmlFor="fan-model">Fan model shown in 3D ({z.label.replace(/ \(.*\)/, '').toLowerCase()}, {zs.size} mm)</label>
      <div className="row" style={{ alignItems: 'center' }}>
        <select
          id="fan-model"
          value={zs.model ?? ''}
          onChange={(e) => {
            const { model: _old, ...rest } = zs;
            onFans({ ...state.fans, [zid]: e.target.value ? { ...rest, model: e.target.value } : rest });
          }}
        >
          <option value="">{autoName ? `Same as Case Fans: ${autoName}` : 'Same as Case Fans (drawn fan)'}</option>
          <option value="none">Drawn fan (no detailed model)</option>
          {cadFansOfSize(zs.size).map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}
        </select>
        {modelHere && (
          <button onClick={useEverywhere} title="Also uses the matching 120 or 140 mm fan of the same line where the size differs">
            Use in every position
          </button>
        )}
      </div>
      {modelHere && missing.length > 0 && <div className="hint">No {modelName} model in {missing.join(', ')} mm, so those positions keep their own choice.</div>}
      {railSlack(z, zs.size, zs.slots.length) > 0 && (
        <>
          <label htmlFor="shift">Slide along the rail{radHere ? ' (moves the radiator too)' : ''}</label>
          <div className="row" style={{ alignItems: 'center' }}>
            <span className="hint">Rear</span>
            <input
              id="shift"
              type="range"
              min={0}
              max={100}
              value={Math.round((zs.shift ?? 0.5) * 100)}
              onChange={(e) => onFans({ ...state.fans, [zid]: { ...zs, shift: Number(e.target.value) / 100 } })}
            />
            <span className="hint">Front</span>
            <button onClick={() => onFans({ ...state.fans, [zid]: { ...zs, shift: 0.5 } })}>Centre</button>
          </div>
        </>
      )}
      <label>Fan slot</label>
      <div className="row">
        {zs.slots.map((s, i) => (
          <button key={i} className={i === idx ? 'on' : ''} style={{ opacity: s.on ? 1 : 0.65 }} onClick={() => onSelect(`${zid}:${i}`)}>
            {i + 1}{s.on ? '' : ' (empty)'}
          </button>
        ))}
      </div>
      <div style={{ marginTop: 10 }}>
        <button className={f.on ? 'on' : ''} onClick={() => setSlot({ on: !f.on })}>{f.on ? 'Installed' : 'Empty – click to add'}</button>
      </div>
      <div style={{ opacity: f.on ? 1 : 0.4, pointerEvents: f.on ? 'auto' : 'none' }}>
        {modelHere && <div className="hint" style={{ marginTop: 8 }}>The 3D view shows {modelName} in its real colours. Frame colour and lighting apply to the drawn fan and the flat plan.</div>}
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
    </div>
  );
}
