import { CATEGORIES, fanCount, fanTotalCents, formatPrice, radiatorOptions, type Category, type CoolSpecs, type CaseSpecs, type Part, type Problem } from '@pcbuilder/shared';
import { priceOf, priceText, specLine } from '../format';
import { caseOf, typed, type BuilderState } from '../store';

interface Props {
  state: BuilderState;
  problems: Problem[];
  onChoose: (c: Category) => void;
  onRemove: (c: Category) => void;
  onRadPos: (id: string) => void;
  onEditFans: () => void;
}

export function PartsTable({ state, problems, onChoose, onRemove, onRadPos, onEditFans }: Props) {
  const c = caseOf(state);
  const cool = typed<CoolSpecs>(state.parts.cool);
  const radOptions = radiatorOptions(c, cool);
  const fans = fanCount(state.fans);
  return (
    <table>
      <thead>
        <tr><th>Component</th><th>Selection</th><th>Price</th><th /></tr>
      </thead>
      <tbody>
        {CATEGORIES.map(({ key, label }) => {
          const p = state.parts[key];
          const mine = problems.filter((x) => x.categories.includes(key));
          return (
            <tr key={key}>
              <td className="cat">{label}</td>
              <td>
                {p ? (
                  <>
                    <b>{p.name}</b> {p.brand !== 'Generic' && <span className="hint">{p.brand}</span>}
                    <div className="hint">{specLine(p)}</div>
                    {mine.map((m) => <div key={m.message} className="chk bad">{m.message}</div>)}
                    {key === 'cool' && cool?.type === 'AIO' && c && radOptions.length > 0 && (
                      <>
                        <label htmlFor="rp">Radiator position</label>
                        <select id="rp" value={state.radPos ?? ''} onChange={(e) => onRadPos(e.target.value)}>
                          {radOptions.map((id) => (
                            <option key={id} value={id}>{(c as Part<CaseSpecs>).specs.zones.find((z) => z.id === id)!.label} · {cool.specs.r} mm</option>
                          ))}
                        </select>
                      </>
                    )}
                    {key === 'cool' && cool?.type === 'AIO' && !c && <div className="hint">Choose a case to pick a radiator position.</div>}
                  </>
                ) : (
                  <button className="pri" onClick={() => onChoose(key)}>+ Choose {label}</button>
                )}
              </td>
              <td className="pr">{p && priceText(p)}{p && !priceOf(p)?.live && <div className="hint">sample</div>}</td>
              <td className="ac">
                {p && (
                  <>
                    <button onClick={() => onChoose(key)}>Change</button>{' '}
                    <button onClick={() => onRemove(key)} title="Remove" aria-label={`Remove ${label}`}>✕</button>
                  </>
                )}
              </td>
            </tr>
          );
        })}
        <tr>
          <td className="cat">Case Fans</td>
          <td>
            {c ? (
              <>
                <b>{fans} fans installed</b>
                <div className="hint">{c.specs.zones.length} mounting positions · click a fan in the preview or use the editor below</div>
              </>
            ) : (
              <span className="hint">Choose a case to see its fan positions</span>
            )}
          </td>
          <td className="pr">{fans > 0 && formatPrice(fanTotalCents(state.fans))}</td>
          <td className="ac">{c && <button onClick={onEditFans}>Edit fans</button>}</td>
        </tr>
      </tbody>
    </table>
  );
}

