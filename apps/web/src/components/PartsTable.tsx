import { Fragment, useState } from 'react';
import { amazonUrl, CATEGORIES, GPU_MOUNT_LABEL, radiatorTooThick, effectiveGpuMount, gpuMountSpec, gpuMounts, fanCount, formatPrice, radiatorFit, radiatorOptions, tubeEnds, effectiveTubeEnd, type TubeEnd, type GpuMountKind, type Category, type CoolSpecs, type CaseSpecs, type Part, type PartDto, type Problem } from '@pcbuilder/shared';
import { isPgrid, priceOf, specLine, partName, brandInName } from '../format';
import { PartImage } from './PartImage';
import { hasCadModel } from '../lib/cadList';
import { pricedFanBill, useFanCatalog } from '../lib/fanCatalog';
import { FanTags } from './FanTags';
import { PriceCell, StorePrices } from './PriceCompare';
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
  /** Open a part's details page. */
  onDetails?: (p: PartDto) => void;
}

export function PartsTable({ state, problems, onChoose, onRemove, onAddDrive, onRemoveDrive, onRadPos, onRadTubes, onGpuMount, onEditFans, onDetails }: Props) {
  const c = caseOf(state);
  const cool = typed<CoolSpecs>(state.parts.cool);
  const radOptions = radiatorOptions(c, cool, state.gpuMount);
  const radZone = c && state.radPos ? c.specs.zones.find((z) => z.id === state.radPos) ?? null : null;
  const tubes = radZone ? effectiveTubeEnd(radZone, state.radTubes) : null;
  const fans = fanCount(state.fans);
  const fanCat = useFanCatalog();
  const bill = pricedFanBill(state, fanCat);
  const freeCount = bill.free;
  const caseFanLine = state.parts.fan ? bill.lines.find((l) => l.slug === state.parts.fan!.slug) : undefined;
  // Fan products picked for single positions in the fan editor, priced on the fan layout row.
  const otherLines = bill.lines.filter((l) => l !== caseFanLine);
  const zoneName = (id: string) => c?.specs.zones.find((z) => z.id === id)?.label.replace(/ \(.*\)/, '').toLowerCase() ?? id;
  const fanName = (slug: string) => { const p = fanCat.get(slug); return p ? `${p.brand} ${p.name}` : slug; };
  const layoutCents = bill.cents - (caseFanLine && state.parts.fan && priceOf(state.parts.fan) ? priceOf(state.parts.fan)!.cents * caseFanLine.packs : 0);
  const [openPrices, setOpenPrices] = useState<Record<string, boolean>>({});
  const togglePrices = (slug: string) => setOpenPrices((o) => ({ ...o, [slug]: !o[slug] }));
  const pricesRow = (part: PartDto, key: string) => openPrices[part.slug] && (
    <tr key={`prices-${key}`} className="prices-row">
      <td className="blank" />
      <td className="sel" colSpan={3}><StorePrices part={part} /></td>
    </tr>
  );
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
                  {onDetails ? <button className="pic-btn" onClick={() => onDetails(p)} aria-label={`Details for ${p.name}`} title="See details"><PartImage key={p.slug} part={p} /></button> : <PartImage key={p.slug} part={p} />}
                  <div>
                    {onDetails ? <button className="name-btn" onClick={() => onDetails(p)} title="See picture, specs and prices">{partName(p)}</button> : <b>{partName(p)}</b>} {!brandInName(p) && <span className="hint">{p.brand}</span>}
                    {key === 'fan' && <FanTags part={p} />}
                    {key !== 'os' && key !== 'mon' && hasCadModel(p.slug) && <span className="tag model" title="The 3D view shows the maker's own detailed model of this part">3D model</span>}
                    <div className="hint">{specLine(p)}</div>
                    <PartLinks part={p} />
                    {key === 'fan' && caseFanLine && <PackNote line={caseFanLine} />}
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
              <td className="pr">{p && <PriceCell part={p} prefix={key === 'fan' && caseFanLine && caseFanLine.packs > 1 ? `${caseFanLine.packs} × ` : undefined} open={!!openPrices[p.slug]} onToggle={() => togglePrices(p.slug)} />}</td>
              <td className="ac">
                {p && (
                  <>
                    <button onClick={() => onChoose(key)}>Change</button>{' '}
                    <button onClick={() => onRemove(key)} title="Remove" aria-label={`Remove ${label}`}>✕</button>
                  </>
                )}
              </td>
            </tr>
            {p && pricesRow(p, key)}
            {key === 'stor' && state.extra.map((d, i) => (
              <Fragment key={`${d.slug}-${i}`}>
              <tr>
                <td className="cat hint">Extra drive</td>
                <td className="sel">
                  <div className="psel">
                    {onDetails ? <button className="pic-btn" onClick={() => onDetails(d)} aria-label={`Details for ${d.name}`} title="See details"><PartImage part={d} /></button> : <PartImage part={d} />}
                    <div>
                      {onDetails ? <button className="name-btn" onClick={() => onDetails(d)} title="See picture, specs and prices">{partName(d)}</button> : <b>{partName(d)}</b>} {!brandInName(d) && <span className="hint">{d.brand}</span>}
                      <div className="hint">{specLine(d)}</div>
                      <PartLinks part={d} />
                    </div>
                  </div>
                </td>
                <td className="pr"><PriceCell part={d} open={!!openPrices[d.slug]} onToggle={() => togglePrices(d.slug)} /></td>
                <td className="ac"><button onClick={() => onRemoveDrive(i)} title="Remove" aria-label={`Remove extra drive ${d.name}`}>✕</button></td>
              </tr>
              {pricesRow(d, `extra-${i}`)}
              </Fragment>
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
                {otherLines.map((l) => (
                  <div key={l.slug} className="hint">
                    {l.fans} × {fanName(l.slug)} ({l.zones.map(zoneName).join(', ')}){l.perPack > 1 ? ` · ${l.packs} pack${l.packs > 1 ? 's' : ''} of ${l.perPack}` : ''}{l.spare > 0 ? ` · ${l.spare} spare` : ''}
                  </div>
                ))}
                {bill.plain.fans > 0 && (otherLines.length > 0 || state.parts.fan) && <div className="hint">{bill.plain.fans} plain fan{bill.plain.fans > 1 ? 's' : ''} with no model picked (sample price)</div>}
              </>
            ) : (
              <span className="hint">Choose a case to see its fan positions</span>
            )}
          </td>
          <td className="pr">{fans > 0 && layoutCents > 0 && formatPrice(layoutCents)}{fans > 0 && freeCount > 0 && <div className="hint">{freeCount} in the box, not charged</div>}{caseFanLine && caseFanLine.fans > 0 && <div className="hint">{caseFanLine.fans} priced under Case Fans</div>}</td>
          <td className="ac">{c && <button onClick={onEditFans}>Edit fans</button>}</td>
        </tr>
      </tbody>
    </table>
  );
}


/** How many fans of the Case Fans pick are installed, and how many boxes that takes. */
function PackNote({ line }: { line: { fans: number; perPack: number; packs: number; spare: number } }) {
  if (line.perPack === 1 && line.packs <= 1 && line.fans <= 1) return null;
  return (
    <div className="hint">
      {line.fans} fan{line.fans === 1 ? '' : 's'} installed
      {line.perPack > 1 ? ` · ${line.packs} pack${line.packs > 1 ? 's' : ''} of ${line.perPack}` : ` · ${line.packs} to buy`}
      {line.spare > 0 ? ` · ${line.spare} spare: add ${line.spare === 1 ? 'it' : 'them'} in the fan editor` : ''}
    </div>
  );
}

/** "Buy at <store>" for the cheapest offer that has a link, and the maker's page. */
function PartLinks({ part }: { part: PartDto }) {
  const store = part.best?.url && /^https:\/\//.test(part.best.url) && !isPgrid(part.best) ? part.best : null;
  const maker = part.makerUrl && /^https:\/\//.test(part.makerUrl) ? part.makerUrl : null;
  const amazon = amazonUrl(part);
  if (!store && !maker && !amazon) return null;
  return (
    <div className="plinks">
      {store && (
        <a className="buy" href={store.url!} target="_blank" rel="noopener noreferrer sponsored">
          Buy at {store.retailer} ↗
        </a>
      )}
      {amazon && (
        <a href={amazon} target="_blank" rel="noopener noreferrer sponsored">
          Check price on Amazon ↗
        </a>
      )}
      {maker && (
        <a href={maker} target="_blank" rel="noopener noreferrer">
          View product ↗
        </a>
      )}
    </div>
  );
}
