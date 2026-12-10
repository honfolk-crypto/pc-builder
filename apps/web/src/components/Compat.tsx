import type { Problem } from '@pcbuilder/shared';

interface Props { problems: Problem[]; notes: string[]; partCount: number; watts: number | null; psuWatts: number | null }

export function Compat({ problems, notes, partCount, watts, psuWatts }: Props) {
  return (
    <div className="card">
      <h2>Compatibility</h2>
      {problems.length > 0 ? (
        problems.map((p) => <div key={p.message} className="chk bad">{p.message}</div>)
      ) : partCount >= 2 ? (
        <div className="chk ok">No compatibility issues found</div>
      ) : (
        <div className="hint">Add a few parts and they will be checked against each other.</div>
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
