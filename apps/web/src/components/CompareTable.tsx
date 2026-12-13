import type { Category, PartDto } from '@pcbuilder/shared';
import { COMPARE, brandInName, partName, priceText } from '../format';

interface Props {
  cat: Category;
  parts: PartDto[];
  onRemove: (slug: string) => void;
  onPick: (p: PartDto) => void;
}

/** Side-by-side specs for the parts ticked in the picker. */
export function CompareTable({ cat, parts, onRemove, onPick }: Props) {
  const show = (v: unknown) => (v == null || v === '' ? '-' : String(v));
  return (
    <div className="cmp" tabIndex={0} role="region" aria-label="Comparison">
      <table>
        <thead>
          <tr>
            <th><span className="sr-only">Spec</span></th>
            {parts.map((p) => (
              <th key={p.slug}>
                {partName(p)} {!brandInName(p) && <span className="hint">{p.brand}</span>}
                <div className="row">
                  <button className="pri" onClick={() => onPick(p)}>Add</button>
                  <button onClick={() => onRemove(p.slug)} aria-label={`Stop comparing ${p.name}`}>Remove</button>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {COMPARE[cat].map((r) => {
            const vals = parts.map((p) => show(r.get(p)));
            const differ = new Set(vals).size > 1;
            return (
              <tr key={r.label} className={differ ? 'diff' : undefined}>
                <th scope="row">{r.label}</th>
                {vals.map((v, i) => <td key={parts[i].slug}>{v}</td>)}
              </tr>
            );
          })}
          <tr>
            <th scope="row">Price</th>
            {parts.map((p) => <td key={p.slug}>{priceText(p) || 'no price yet'}</td>)}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
