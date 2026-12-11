import { FORM_FACTOR_LABEL, radiatorFit, type CaseSpecs, type Part, type Zone } from '@pcbuilder/shared';
import { caseOf, type BuilderState } from '../store';

const RAD_LENGTHS = [120, 140, 240, 280, 360, 420];

/** Radiator lengths for a position: the maker's list plus shorter ones that fit the same fan holes, marked *. */
const radList = (z: Zone) =>
  [...new Set([...z.rad, ...RAD_LENGTHS.filter((r) => radiatorFit(z, r) === 'inferred')])]
    .sort((a, b) => a - b)
    .map((r) => (z.rad.includes(r) ? String(r) : `${r}*`));

export function CaseDetails({ state, onZone }: { state: BuilderState; onZone: (id: string) => void }) {
  const c = caseOf(state) as Part<CaseSpecs> | null;
  if (!c) {
    return <div className="card"><h2>Case details</h2><div className="hint">Choose a case to see its dimensions, supported board sizes, clearances, and where fans, radiators and the PSU can go.</div></div>;
  }
  const s = c.specs;
  return (
    <div className="card">
      <h2>{c.brand} {c.name} · case details</h2>
      {c.status && (
        <div className="chk bad">
          {c.status === 'rejected'
            ? 'This case was added from photos and did not pass review, so its figures may be wrong.'
            : 'Added from photos and not checked yet. The figures may be estimates, so confirm them with the maker before buying.'}
        </div>
      )}
      <dl className="kv">
        <dt>Size (D×W×H)</dt><dd>{s.D}×{s.W}×{s.H} mm</dd>
        <dt>Motherboards</dt><dd>{s.ff.map((f) => FORM_FACTOR_LABEL[f]).join(', ')}</dd>
        <dt>GPU length</dt><dd>up to {s.gp} mm{s.gpRad ? ' (less with some radiator positions)' : ''}</dd>
        <dt>CPU cooler height</dt><dd>up to {s.cc} mm</dd>
        <dt>Power supply</dt><dd>{s.psu.t.join(' / ')}, up to {s.psu.len} mm long · {s.psu.pos}{s.psu.sfx ? ' · SFX with an adapter bracket' : ''}</dd>
        <dt>Included fans</dt><dd>{s.inc}</dd>
      </dl>
      <div className="tw" tabIndex={0} role="region" aria-label="Fan and radiator positions"><table className="zt">
        <thead><tr><th>Position</th><th>Fan options</th><th>Radiators</th><th>Fans fitted</th></tr></thead>
        <tbody>
          {s.zones.map((z) => (
            <tr key={z.id} className="clk" onClick={() => onZone(z.id)}>
              <td><b>{z.label}</b></td>
              <td>{Object.entries(z.opts).map(([size, n]) => `${n}×${size} mm`).join(' or ')}</td>
              <td>{z.rad.length ? `${radList(z).join(' / ')} mm` : <span className="hint">none</span>}</td>
              <td>{state.fans[z.id]?.slots.filter((f) => f.on).length ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {s.zones.some((z) => radList(z).some((r) => r.endsWith('*'))) && (
        <div className="hint">* Not listed by the maker. A shorter radiator with the same fan size bolts to the same fan holes as the longer one listed.</div>
      )}
      <ul className="hint notes">{s.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      <div className="hint">
        Specs from: {s.src[1] ? <a href={s.src[1]} target="_blank" rel="noopener noreferrer">{s.src[0]}</a> : s.src[0]}. Check them against the maker's current page before buying.
      </div>
    </div>
  );
}
