import type { PowerEstimate } from '@pcbuilder/shared';

/** A typical Australian household rate, in cents per kWh. Real plans vary a lot by state and retailer. */
const CENTS_PER_KWH = 35;

interface Props { power: PowerEstimate; psuWatts: number | null }

/** The build's estimated power use, part by part, against the chosen power supply. */
export function PowerUse({ power, psuWatts }: Props) {
  const { items, peak, gaming, recommendedPsu, gpuMakerPsu } = power;
  if (!items.length) {
    return (
      <div className="card">
        <h2>Power use</h2>
        <div className="hint">Add parts to see how much power the build uses and what size power supply it needs.</div>
      </div>
    );
  }
  const load = psuWatts ? peak / psuWatts : null;
  const tone = load == null ? '' : load > 1 ? 'bad' : load > 0.8 ? 'warn' : 'ok';
  const max = Math.max(...items.map((i) => i.watts));
  // Cost of an hour of gaming, in cents, rounded to a whole cent.
  const hourCents = Math.max(1, Math.round((gaming / 1000) * CENTS_PER_KWH));
  return (
    <div className="card power">
      <h2>Power use</h2>
      <div className="pw-head">
        <div>
          <div className="pw-big">{peak} W</div>
          <div className="hint small">at full load</div>
        </div>
        <div>
          <div className="pw-mid">about {gaming} W</div>
          <div className="hint small">while gaming</div>
        </div>
        <div>
          <div className="pw-mid">{recommendedPsu} W+</div>
          <div className="hint small">suggested power supply</div>
        </div>
      </div>
      {psuWatts != null && load != null && (
        <div className={`pw-load ${tone}`}>
          <div className="pw-bar" role="meter" aria-valuemin={0} aria-valuemax={psuWatts} aria-valuenow={peak} aria-label="Full-load power against the power supply">
            <span style={{ width: `${Math.min(100, load * 100)}%` }} />
          </div>
          <div className="hint small">
            {load > 1
              ? `More than your ${psuWatts} W power supply can give. Pick one of at least ${recommendedPsu} W.`
              : `Uses ${Math.round(load * 100)}% of your ${psuWatts} W power supply at full load${load > 0.8 ? ', which leaves little room for spikes' : ''}.`}
          </div>
        </div>
      )}
      <table className="pw-list">
        <tbody>
          {items.map((i) => (
            <tr key={i.key}>
              <th scope="row">{i.label}<span className="hint small"> · {i.note}</span></th>
              <td className="pw-cell"><span className="pw-mini" style={{ width: `${(i.watts / max) * 100}%` }} /></td>
              <td className="num">{i.watts} W</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint small" style={{ margin: '8px 0 0' }}>
        {gpuMakerPsu ? `The graphics card's maker suggests a ${gpuMakerPsu} W power supply. ` : ''}
        An hour of gaming costs about {hourCents}c at {CENTS_PER_KWH}c per kWh. Estimates from rated and typical figures; real use depends on what you run.
      </p>
    </div>
  );
}
