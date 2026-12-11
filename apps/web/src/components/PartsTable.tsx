import { Fragment } from 'react';
import { CATEGORIES, GPU_MOUNT_LABEL, radiatorTooThick, effectiveGpuMount, gpuMountSpec, gpuMounts, fanCount, fanTotalCents, freeFans, formatPrice, radiatorFit, radiatorOptions, tubeEnds, effectiveTubeEnd, type TubeEnd, type GpuMountKind, type Category, type CoolSpecs, type CaseSpecs, type Part, type PartDto, type Problem } from '@pcbuilder/shared';
import { priceOf, priceText, specLine } from '../format';
import { PartImage } from './PartImage';
import { hasCadModel } from '../lib/cadList';
import { caseOf, typed, type BuilderState } from '../store';

interface Props {
  state: BuilderState;
  problems: Problem[];
  onChoose: (c: Category) => void;
  onRemove: (c: Category) => void;
  onAddDrive: () => void;
  onRemoveDrive: (index: number) => void;
  onRadPos: (id: string) => void;
  onRadTubes: (end: TubeEnd) => void;
  onGpuMount: (mount: GpuMountKind) => void;
  onEditFans: () => void;
}

export function PartsTable({ state, problems, onChoose, onRemove, onAddDrive, onRemoveDrive, onRadPos, onRadTubes, onGpuMount, onEditFans }: Props) {
  const c = caseOf(state);
  const cool = typed<CoolSpecs>(state.parts.cool);
  const radOptions = radiatorOptions(c, cool);
  const radZone = c && state.radPos ? c.specs.zones.find((z) => z.id === state.radPos) ?? null : null;
  const tubes = radZone ? effectiveTubeEnd(radZone, state.radTubes) : null;
  const fans = fanCount(state.fans);
  const free = freeFans(state.fans, c?.specs, cool, state.radPos);
  const freeCount = Object.entries(state.fans).reduce((t, [id, z]) => t + Math.min(free[id] ?? 0, z.slots.filter((f) => f.on).length), 0);
  const mounts = gpuMounts(c);
  const mount = effectiveGpuMount(c, state.gpuMount);
  return (
    <table className="parts">
      <thead>
        <tr><th>Component</th><th>Selection</th><th>Price</th><th><span className="sr-only">Actions</span></th></tr>
      </thead>
      <tbody>
        {CATEGORIES.map(({ key, label }) => {
          const p = state.parts[key];
          const mine = problems.filter((x) => x.categories.includes(key));
          return (
            <Fragment key={key}>
            <tr>
              <td className="cat">{label}</td>
              <td className="sel">
                {p ? (
                  <div className="psel fresh" key={p.slug}>
                  <PartImage key={p.slug} part={p} />
                  <div>
                    <b>{p.name}</b> {p.brand !== 'Generic' && <span className="hint">{p.brand}</span>}
                    {key !== 'os' && key !== 'mon' && (hasCadModel(p.slug) ? <span className="tag model" title="The 3D view shows the maker's own detailed model of this part">3D model</span> : <span className="tag nomodel" title="The 3D view draws this part from simple shapes. No detailed model yet.">No model</span>)}
                    <div className="hint">{specLine(p)}</div>
                    <PartLinks part={p} />
                    {mine.map((m) => <div key={m.message} className="chk bad">{m.message}</div>)}
                    {key === 'cool' && cool?.type === 'AIO' && c && radOptions.length > 0 && (
                      <>
                        <label htmlFor="rp">Radiator position</label>
                        <select id="rp" value={state.radPos ?? ''} onChange={(e) => onRadPos(e.target.value)}>
                          {radOptions.map((id) => (
                            <option key={id} value={id}>
                              {(c as Part<CaseSpecs>).specs.zones.find((z) => z.id === id)!.label} · {cool.specs.r} mm
                              {radiatorFit((c as Part<CaseSpecs>).specs.zones.find((z) => z.id === id)!, cool.specs.r!) === 'inferred' ? ' (not listed by the maker)' : ''}
                              {radiatorTooThick((c as Part<CaseSpecs>).specs.zones.find((z) => z.id === id)!, cool) ? ' (too thick to fit)' : ''}
                            </option>
                          ))}
                        </select>
                        {radZone && tubes && (
                          <>
                            <label htmlFor="rt">Tubes at the</label>
                            <select id="rt" value={tubes} onChange={(e) => onRadTubes(e.target.value as TubeEnd)}>
                              {tubeEnds(radZone).map((t, i) => (
                                <option key={t} value={t}>{t}{i === 0 ? ' (recommended)' : ''}</option>
                              ))}
                            </select>
                            {tubes === 'top' && <div className="hint">Fine as long as the radiator's top is above the pump. Air collects at the highest point of the loop, so the pump mustn't be there.</div>}
                          </>
                        )}
                      </>
                    )}
                    {key === 'gpu' && c && mounts.length > 1 && (
                      <>
                        <label htmlFor="gm">Mounting</label>
                        <select id="gm" value={mount} onChange={(e) => onGpuMount(e.target.value as GpuMountKind)}>
                          {mounts.map((m) => {
                            const spec = gpuMountSpec(c, m);
                            return (
                              <option key={m} value={m}>
                                {GPU_MOUNT_LABEL[m]}{spec ? (spec.riser ? ' · riser included' : ' · riser kit sold separately') : ''}
                              </option>
                            );
                          })}
                        </select>
                      </>
                    )}
                    {key === 'gpu' && c && mounts.length === 1 && mount !== 'flat' && <div className="hint">{GPU_MOUNT_LABEL[mount]}, the only way this case takes a card{gpuMountSpec(c, mount)?.riser ? ' (riser included)' : ''}</div>}
                    {key === 'cool' && cool?.type === 'AIO' && !c && <div className="hint">Choose a case to pick a radiator position.</div>}
                  </div>
                  </div>
                ) : (
                  <button className="choose" onClick={() => onChoose(key)}><span aria-hidden="true">+</span> Choose {label}</button>
                )}
              </td>
              <td className="pr">{p && priceText(p)}{p && (() => { const x = priceOf(p); return !x ? <div className="hint">no price yet</div> : !x.live && x.cents > 0 && <div className="hint">sample</div>; })()}</td>
              <td className="ac">
                {p && (
                  <>
                    <button onClick={() => onChoose(key)}>Change</button>{' '}
                    <button onClick={() => onRemove(key)} title="Remove" aria-label={`Remove ${label}`}>✕</button>
                  </>
                )}
              </td>
            </tr>
            {key === 'stor' && state.extra.map((d, i) => (
              <tr key={`${d.slug}-${i}`}>
                <td className="cat hint">Extra drive</td>
                <td className="sel">
                  <div className="psel">
                    <PartImage part={d} />
                    <div>
                      <b>{d.name}</b> <span className="hint">{d.brand}</span>
                      <div className="hint">{specLine(d)}</div>
                      <PartLinks part={d} />
                    </div>
                  </div>
                </td>
                <td className="pr">{priceText(d) || <div className="hint">no price yet</div>}</td>
                <td className="ac"><button onClick={() => onRemoveDrive(i)} title="Remove" aria-label={`Remove extra drive ${d.name}`}>✕</button></td>
              </tr>
            ))}
            {key === 'stor' && p && state.extra.length < 7 && (
              <tr>
                <td className="blank" />
                <td className="sel" colSpan={3}><button onClick={onAddDrive}>+ Add another drive</button></td>
              </tr>
            )}
            </Fragment>
          );
        })}
        <tr>
          <td className="cat">Fan layout</td>
          <td className="sel">
            {c ? (
              <>
                <b>{fans} fans installed</b>
                <div className="hint">{c.specs.zones.length} mounting positions · click a fan in the preview or use the editor below</div>
              </>
            ) : (
              <span className="hint">Choose a case to see its fan positions</span>
            )}
          </td>
          <td className="pr">{fans > 0 && !state.parts.fan && formatPrice(fanTotalCents(state.fans, c?.specs, cool, state.radPos))}{fans > 0 && !state.parts.fan && freeCount > 0 && <div className="hint">{freeCount} in the box, not charged</div>}{fans > 0 && state.parts.fan && <div className="hint">priced under Case Fans</div>}</td>
          <td className="ac">{c && <button onClick={onEditFans}>Edit fans</button>}</td>
        </tr>
      </tbody>
    </table>
  );
}


/** "Buy at <store>" for the cheapest offer that has a link, and the maker's page. */
function PartLinks({ part }: { part: PartDto }) {
  const store = part.best?.url && /^https:\/\//.test(part.best.url) ? part.best : null;
  const maker = part.makerUrl && /^https:\/\//.test(part.makerUrl) ? part.makerUrl : null;
  if (!store && !maker) return null;
  return (
    <div className="plinks">
      {store && (
        <a className="buy" href={store.url!} target="_blank" rel="noopener noreferrer sponsored">
          Buy at {store.retailer} ↗
        </a>
      )}
      {maker && (
        <a href={maker} target="_blank" rel="noopener noreferrer">
          Maker's page ↗
        </a>
      )}
    </div>
  );
}
