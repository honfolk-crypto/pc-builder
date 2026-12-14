import { radiatorFit, type CaseSpecs, type Zone } from '@pcbuilder/shared';

const RAD_LENGTHS = [120, 140, 240, 280, 360, 420];

/** Radiator lengths for a position: the maker's list plus shorter ones that fit the same fan holes, marked *. */
const radList = (z: Zone) =>
  [...new Set([...z.rad, ...RAD_LENGTHS.filter((r) => radiatorFit(z, r) === 'inferred')])]
    .sort((a, b) => a - b)
    .map((r) => (z.rad.includes(r) ? String(r) : `${r}*`));

/** A case's fan and radiator positions, and where its specs came from. Shown on the case's part page. */
export function CaseFanPositions({ specs: s }: { specs: CaseSpecs }) {
  if (!s.zones?.length) return null;
  return (
    <>
      <div className="tw" tabIndex={0} role="region" aria-label="Fan and radiator positions"><table className="zt">
        <thead><tr><th>Position</th><th>Fan options</th><th>Radiators</th></tr></thead>
        <tbody>
          {s.zones.map((z) => (
            <tr key={z.id}>
              <td><b>{z.label}</b></td>
              <td>{Object.entries(z.opts).map(([size, n]) => `${n}×${size} mm`).join(' or ')}</td>
              <td>{z.rad.length ? `${radList(z).join(' / ')} mm` : <span className="hint">none</span>}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {s.zones.some((z) => radList(z).some((r) => r.endsWith('*'))) && (
        <div className="hint">* Not listed by the maker. A shorter radiator with the same fan size bolts to the same fan holes as the longer one listed.</div>
      )}
    </>
  );
}
