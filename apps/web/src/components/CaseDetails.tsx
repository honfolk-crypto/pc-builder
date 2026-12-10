import { FORM_FACTOR_LABEL, type CaseSpecs, type Part } from '@pcbuilder/shared';
import { caseOf, type BuilderState } from '../store';

export function CaseDetails({ state, onZone }: { state: BuilderState; onZone: (id: string) => void }) {
  const c = caseOf(state) as Part<CaseSpecs> | null;
  if (!c) {
    return <div className="card"><h2>Case details</h2><div className="hint">Choose a case to see its dimensions, supported board sizes, clearances, and where fans, radiators and the PSU can go.</div></div>;
  }
  const s = c.specs;
  return (
    <div className="card">
      <h2>{c.brand} {c.name} · case details</h2>
      <dl className="kv">
        <dt>Size (D×W×H)</dt><dd>{s.D}×{s.W}×{s.H} mm</dd>
        <dt>Motherboards</dt><dd>{s.ff.map((f) => FORM_FACTOR_LABEL[f]).join(', ')}</dd>
        <dt>GPU length</dt><dd>up to {s.gp} mm{s.gpRad ? ' (less with some radiator positions)' : ''}</dd>
        <dt>CPU cooler height</dt><dd>up to {s.cc} mm</dd>
        <dt>Power supply</dt><dd>{s.psu.t.join(' / ')}, up to {s.psu.len} mm long · {s.psu.pos}{s.psu.sfx ? ' · SFX with an adapter bracket' : ''}</dd>
        <dt>Included fans</dt><dd>{s.inc}</dd>
      </dl>
      <table className="zt">
        <thead><tr><th>Position</th><th>Fan options</th><th>Radiators</th><th /></tr></thead>
        <tbody>
          {s.zones.map((z) => (
            <tr key={z.id} className="clk" onClick={() => onZone(z.id)}>
              <td><b>{z.label}</b></td>
              <td>{Object.entries(z.opts).map(([size, n]) => `${n}×${size} mm`).join(' or ')}</td>
              <td>{z.rad.length ? `${z.rad.join(' / ')} mm` : <span className="hint">none</span>}</td>
              <td>{state.fans[z.id]?.slots.filter((f) => f.on).length ?? 0} on</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="hint notes">{s.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      <div className="hint">
        Specs from: <a href={s.src[1]} target="_blank" rel="noopener noreferrer">{s.src[0]}</a>. Check them against the maker's current page before buying.
      </div>
    </div>
  );
}
