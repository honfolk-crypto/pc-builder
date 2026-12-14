import { CATEGORIES, type Category, type Problem } from '@pcbuilder/shared';

interface Props {
  problems: Problem[];
  /** Things that work but need doing, or cost speed. */
  warnings?: Problem[];
  notes: string[];
  partCount: number;
  watts: number | null;
  psuWatts: number | null;
  /** Parts already chosen, so the buttons say Change or Add. */
  chosen?: Partial<Record<Category, unknown>>;
  /** Open the picker for a part. */
  onChoose?: (c: Category) => void;
}

/** "CPU Cooler" -> "CPU cooler": lower case except acronyms, to sit mid-sentence. */
const label = (c: Category) =>
  (CATEGORIES.find((x) => x.key === c)?.label ?? c).split(' ').map((w) => (w === w.toUpperCase() ? w : w.toLowerCase())).join(' ');

function Item({ p, tone, chosen, onChoose }: { p: Problem; tone: 'bad' | 'warn'; chosen?: Props['chosen']; onChoose?: Props['onChoose'] }) {
  return (
    <div className={`chk ${tone} issue`}>
      <div>{p.message}</div>
      {p.fix && <div className="fix"><b>How to fix:</b> {p.fix}</div>}
      {onChoose && (
        <div className="acts">
          {p.categories.map((c) => (
            <button key={c} className="link" onClick={() => onChoose(c)}>
              {chosen?.[c] ? 'Change' : 'Add'} {label(c)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Compat({ problems, warnings = [], notes, partCount, watts, psuWatts, chosen, onChoose }: Props) {
  return (
    <div className="card">
      <h2>Compatibility</h2>
      {problems.length > 0 ? (
        <>
          <div className="chk-head bad">{problems.length === 1 ? '1 problem: these parts won’t work together' : `${problems.length} problems: these parts won’t work together`}</div>
          {problems.map((p) => <Item key={p.message} p={p} tone="bad" chosen={chosen} onChoose={onChoose} />)}
        </>
      ) : partCount >= 2 ? (
        <div className="chk ok">No compatibility issues found</div>
      ) : (
        <div className="hint">Add a few parts and they will be checked against each other.</div>
      )}
      {warnings.length > 0 && (
        <>
          <div className="chk-head warn">Works, but check this</div>
          {warnings.map((p) => <Item key={p.message} p={p} tone="warn" chosen={chosen} onChoose={onChoose} />)}
        </>
      )}
      {notes.map((n) => <div key={n} className="chk note">{n}</div>)}
      {watts != null && (
        <div className="hint" style={{ marginTop: 6 }}>
          Estimated power draw: about {watts} W{psuWatts ? ` (power supply: ${psuWatts} W)` : ''}
        </div>
      )}
    </div>
  );
}
