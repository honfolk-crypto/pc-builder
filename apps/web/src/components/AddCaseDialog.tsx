import {
  buildCaseTemplate,
  FORM_FACTOR_LABEL,
  MOUNT_KEYS,
  MOUNT_LABEL,
  presetFanState,
  type CaseFacts,
  type CaseSpecs,
  type FormFactor,
  type MountKey,
  type Part,
  type PartDto,
} from '@pcbuilder/shared';
import { useEffect, useMemo, useState, type ReactNode, useRef } from 'react';
import { useDialog } from '../lib/useDialog';
import { api, type CaseAnalysis, type Photo } from '../api';
import { renderScene } from '../lib/renderSvg';

const MAX_PHOTOS = 4;
const MAX_SIDE = 1280;
const FFS: FormFactor[] = ['EATX', 'ATX', 'mATX', 'ITX'];
const PSUS = ['ATX', 'SFX', 'SFX-L'] as const;
const RADS = [120, 140, 240, 280, 360, 420];
/** Fan sizes with their own box on the form. Other sizes the AI reports are kept as they are. */
const FAN_COLS = ['120', '140'];

/** An empty form for typing a case in by hand: a typical ATX mid tower. */
const BLANK: CaseFacts = {
  name: '',
  brand: '',
  mpn: null,
  D: 450,
  W: 230,
  H: 470,
  ff: ['ATX', 'mATX', 'ITX'],
  gp: 360,
  cc: 165,
  psu: { t: ['ATX'], len: 180 },
  layout: 'std',
  mounts: { front: { fans: { '120': 3, '140': 2 }, rad: [240, 280, 360] }, top: { fans: { '120': 3, '140': 2 }, rad: [240, 280] }, rear: { fans: { '120': 1 }, rad: [] } },
  included: [],
  notes: [],
  source: null,
};

const CONFIDENCE: Record<CaseAnalysis['identified']['confidence'], string> = {
  exact: 'Identified, with figures from a published spec page',
  likely: 'Probably this model. Check the figures',
  unsure: 'Not sure which model this is. The figures are estimates from the photos',
};

/** Shrink a photo in the browser so uploads stay small, and return it as base64 JPEG. */
async function shrink(file: File): Promise<Photo & { url: string }> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error(`Could not read ${file.name}. Use a JPG or PNG photo.`);
  }
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const url = canvas.toDataURL('image/jpeg', 0.85);
  return { mime: 'image/jpeg', data: url.slice(url.indexOf(',') + 1), url };
}

function Num({ label, value, onChange, est, unit = 'mm' }: { label: string; value: number; onChange: (n: number) => void; est?: boolean; unit?: string }) {
  return (
    <label className={`fld${est ? ' est' : ''}`}>
      <span>{label}{est && <em title="The AI estimated this from the photos. Please check it."> estimate</em>}</span>
      <span className="u"><input type="number" min={0} value={Number.isFinite(value) ? value : ''} onChange={(e) => onChange(Number(e.target.value))} /> {unit}</span>
    </label>
  );
}

function Toggles<T extends string>({ options, value, onChange, label }: { options: readonly T[]; value: T[]; onChange: (v: T[]) => void; label: (o: T) => ReactNode }) {
  return (
    <span className="row">
      {options.map((o) => (
        <label key={o} className="tick">
          <input type="checkbox" checked={value.includes(o)} onChange={(e) => onChange(e.target.checked ? [...value, o] : value.filter((x) => x !== o))} /> {label(o)}
        </label>
      ))}
    </span>
  );
}

interface Props {
  onAdded: (p: PartDto) => void;
  onClose: () => void;
}

/**
 * Add a case that isn't in the catalogue: upload photos, let the AI identify it and look up its specs, check the
 * figures against the to-scale drawing, then save. The case is marked "not checked" until an admin approves it.
 */
export function AddCaseDialog({ onAdded, onClose }: Props) {
  const [step, setStep] = useState<'photos' | 'details'>('photos');
  const [ai, setAi] = useState<boolean | null>(null);
  const [photos, setPhotos] = useState<(Photo & { url: string })[]>([]);
  const [hint, setHint] = useState('');
  const [height, setHeight] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<CaseAnalysis | null>(null);
  const [f, setF] = useState<CaseFacts>(BLANK);

  useEffect(() => { api.caseAi().then((r) => setAi(r.available), () => setAi(false)); }, []);
  const boxRef = useRef<HTMLDivElement>(null);
  useDialog(boxRef, onClose, !!busy);

  const est = (k: string) => !!analysis?.estimated.includes(k);
  const set = <K extends keyof CaseFacts>(k: K, v: CaseFacts[K]) => setF((x) => ({ ...x, [k]: v }));
  const setMount = (k: MountKey, m: CaseFacts['mounts'][MountKey]) => setF((x) => ({ ...x, mounts: { ...x.mounts, [k]: m } }));

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    setBusy('Preparing photos…');
    try {
      const room = MAX_PHOTOS - photos.length;
      const picked = [...files].filter((x) => x.type.startsWith('image/')).slice(0, room);
      const done = await Promise.all(picked.map(shrink));
      setPhotos((p) => [...p, ...done].slice(0, MAX_PHOTOS));
      if (files.length > room) setError(`Only ${MAX_PHOTOS} photos can be used. The first ${MAX_PHOTOS} were kept.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that photo');
    } finally {
      setBusy(null);
    }
  };

  const analyse = async () => {
    setError(null);
    setBusy('Reading your photos and looking the case up online. This can take up to a minute…');
    try {
      const h = Number(height);
      const a = await api.analyseCase(photos.map(({ mime, data }) => ({ mime, data })), hint.trim() || undefined, h >= 150 && h <= 900 ? h : undefined);
      setAnalysis(a);
      setF(a.facts);
      setStep('details');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Reading the photos failed');
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setError(null);
    if (!f.name.trim() || !f.brand.trim()) return setError('Give the case a brand and a model name.');
    setBusy('Saving…');
    try {
      const facts = { ...f, notes: f.notes.map((n) => n.trim()).filter(Boolean), source: f.source?.url.trim() ? f.source : null };
      const meta = analysis ? { identified: analysis.identified, summary: analysis.summary, estimated: analysis.estimated, sources: analysis.sources } : null;
      onAdded(await api.addCase(facts, photos.map(({ mime, data }) => ({ mime, data })), meta));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the case');
      setBusy(null);
    }
  };

  // The to-scale drawing of the template, so the figures can be checked by eye against the photos.
  const specs = useMemo<CaseSpecs | null>(() => {
    if (![f.D, f.W, f.H, f.gp, f.cc, f.psu.len].every((n) => Number.isFinite(n) && n > 0) || f.D < 150 || f.H < 150) return null;
    try { return buildCaseTemplate(f); } catch { return null; }
  }, [f]);
  const svg = useMemo(() => {
    if (!specs) return '';
    const c = { slug: 'new', category: 'case', name: f.name, brand: f.brand, type: null, specs, samplePriceCents: null } as unknown as Part<CaseSpecs>;
    return renderScene({ case: c, mobo: null, cpu: null, cool: null, ram: null, gpu: null, stor: null, psu: null, radPos: null, fans: presetFanState(specs, 'starter'), selected: null, spin: false });
  }, [specs, f.name, f.brand]);

  const mountLabel = (k: MountKey) => (k === 'front' && f.layout === 'dual' ? 'Front / side intake' : MOUNT_LABEL[k]);

  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div ref={boxRef} className="box addcase sheet" role="dialog" aria-modal="true" aria-label="Add a case">
        <div className="mh">
          <h2 style={{ margin: 0 }}>Add a case that isn't listed</h2>
          <button className="ghost icon" onClick={onClose} disabled={!!busy} aria-label="Close" title="Close"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg></button>
        </div>
        <div className="tw">
          {step === 'photos' ? (
            <>
              <p style={{ marginTop: 0 }}>
                {ai === false
                  ? 'Photo reading is not switched on for this site yet, so type the case in from its spec sheet.'
                  : 'Upload up to 4 photos of the case. The AI works out which model it is, looks up its published specs, and fills in the form for you to check.'}
              </p>
              {ai !== false && (
                <>
                  <p className="hint">Best results: one straight-on photo of the front, one of the side, one of the top or back, and one of any label or the box. Good light, whole case in frame.</p>
                  <div className="thumbs">
                    {photos.map((p, i) => (
                      <figure key={i}>
                        <img src={p.url} alt={`Photo ${i + 1}`} />
                        <button aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos(photos.filter((_, j) => j !== i))}>✕</button>
                      </figure>
                    ))}
                    {photos.length < MAX_PHOTOS && (
                      <label className="drop">
                        <input type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
                        + Add photos
                      </label>
                    )}
                  </div>
                  <label htmlFor="ac-hint">Anything you already know (optional)</label>
                  <input id="ac-hint" type="text" maxLength={160} placeholder="e.g. Brand on the front says Montech, bought in 2024" value={hint} onChange={(e) => setHint(e.target.value)} />
                  <label htmlFor="ac-h">Case height, if you can measure it (optional, helps if the model can't be found)</label>
                  <span className="u"><input id="ac-h" type="number" min={150} max={900} placeholder="e.g. 470" value={height} onChange={(e) => setHeight(e.target.value)} /> mm</span>
                </>
              )}
              {error && <div className="chk bad" role="alert">{error}</div>}
              {busy && <div className="hint" role="status" style={{ marginTop: 10 }}>{busy}</div>}
              <div className="row" style={{ marginTop: 14 }}>
                {ai !== false && <button className="pri" disabled={!photos.length || !!busy} onClick={analyse}>Identify my case</button>}
                <button disabled={!!busy} onClick={() => { setAnalysis(null); setF(BLANK); setStep('details'); }}>{ai === false ? 'Fill in the details' : 'Skip and type it in myself'}</button>
              </div>
            </>
          ) : (
            <div className="acgrid">
              <div>
                {analysis && (
                  <div className={`aires ${analysis.identified.confidence}`}>
                    <b>{analysis.identified.brand || analysis.identified.model ? `${analysis.identified.brand ?? ''} ${analysis.identified.model ?? ''}`.trim() : 'Unknown model'}</b>
                    <div>{CONFIDENCE[analysis.identified.confidence]}.</div>
                    {analysis.summary && <div className="hint">{analysis.summary}</div>}
                    {analysis.sources.length > 0 && (
                      <div className="hint">Looked at: {analysis.sources.map((s, i) => <span key={i}>{i > 0 && ', '}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></span>)}</div>
                    )}
                  </div>
                )}
                <p className="hint">
                  Check every figure against the maker's spec sheet if you can. Boxes marked <em className="esttag">estimate</em> were guessed from the photos. The drawing updates as you type, so you can compare it with your photos.
                </p>
                <div className="fgrid">
                  <label className={`fld${est('brand') ? ' est' : ''}`}><span>Brand</span><input type="text" maxLength={60} value={f.brand} onChange={(e) => set('brand', e.target.value)} /></label>
                  <label className={`fld${est('name') ? ' est' : ''}`}><span>Model</span><input type="text" maxLength={100} value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
                  <Num label="Depth (front to back)" value={f.D} onChange={(v) => set('D', v)} est={est('D')} />
                  <Num label="Width" value={f.W} onChange={(v) => set('W', v)} est={est('W')} />
                  <Num label="Height" value={f.H} onChange={(v) => set('H', v)} est={est('H')} />
                  <Num label="Longest graphics card" value={f.gp} onChange={(v) => set('gp', v)} est={est('gp')} />
                  <Num label="Tallest CPU air cooler" value={f.cc} onChange={(v) => set('cc', v)} est={est('cc')} />
                  <Num label="Longest power supply" value={f.psu.len} onChange={(v) => set('psu', { ...f.psu, len: v })} est={est('psu')} />
                </div>
                <div className={`fld${est('ff') ? ' est' : ''}`}><span>Motherboard sizes</span><Toggles options={FFS} value={f.ff} onChange={(v) => set('ff', v)} label={(o) => FORM_FACTOR_LABEL[o]} /></div>
                <div className={`fld${est('psu') ? ' est' : ''}`}><span>Power supply types</span><Toggles options={PSUS} value={f.psu.t} onChange={(v) => set('psu', { ...f.psu, t: v })} label={(o) => o} /></div>
                <label className={`fld${est('layout') ? ' est' : ''}`}>
                  <span>Layout</span>
                  <select value={f.layout} onChange={(e) => set('layout', e.target.value as CaseFacts['layout'])}>
                    <option value="std">Standard: power supply under a cover along the bottom</option>
                    <option value="dual">Dual chamber: power supply in a second chamber behind the motherboard</option>
                  </select>
                </label>
                <div className={`fld${est('mounts') ? ' est' : ''}`}><span>Fan and radiator mounts{est('mounts') && <em> estimate</em>}</span></div>
                <div className="tw" tabIndex={0} role="region" aria-label="Fan and radiator mounts"><table className="zt mt">
                  <thead><tr><th>Position</th><th>120 mm fans</th><th>140 mm fans</th><th>Radiators (mm)</th></tr></thead>
                  <tbody>
                    {MOUNT_KEYS.map((k) => {
                      const m = f.mounts[k];
                      const other = m ? Object.entries(m.fans).filter(([s]) => !FAN_COLS.includes(s)) : [];
                      return (
                        <tr key={k}>
                          <td>
                            <label className="tick"><input type="checkbox" checked={!!m} onChange={(e) => setMount(k, e.target.checked ? { fans: { '120': 1 }, rad: [] } : undefined)} /> {mountLabel(k)}</label>
                            {other.length > 0 && <div className="hint">also {other.map(([s, n]) => `${n}×${s} mm`).join(', ')}</div>}
                          </td>
                          {FAN_COLS.map((size) => (
                            <td key={size}>
                              {m && <input type="number" min={0} max={6} aria-label={`${mountLabel(k)} ${size} mm fans`} value={m.fans[size] ?? 0} onChange={(e) => {
                                const n = Math.max(0, Math.round(Number(e.target.value)));
                                const fans = { ...m.fans };
                                if (n) fans[size] = n; else delete fans[size];
                                setMount(k, { ...m, fans });
                              }} />}
                            </td>
                          ))}
                          <td>{m && <Toggles options={RADS.map(String)} value={m.rad.map(String)} onChange={(v) => setMount(k, { ...m, rad: v.map(Number) })} label={(o) => o} />}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table></div>
                <div className="fld">
                  <span>Fans in the box</span>
                  {f.included.length === 0 && <span className="hint">None listed</span>}
                  {f.included.map((inc, i) => (
                    <div key={i} className="row" style={{ alignItems: 'center' }}>
                      {inc.count}×{inc.size} mm, {mountLabel(inc.pos).toLowerCase()}
                      <button onClick={() => set('included', f.included.filter((_, j) => j !== i))}>Remove</button>
                    </div>
                  ))}
                </div>
                <label className="fld"><span>Notes (one per line, optional)</span><textarea rows={3} value={f.notes.join('\n')} onChange={(e) => set('notes', e.target.value.split('\n'))} /></label>
                <label className="fld">
                  <span>Maker's spec page (optional)</span>
                  <input type="text" placeholder="https://…" value={f.source?.url ?? ''} onChange={(e) => set('source', { label: f.source?.label || 'Maker spec page', url: e.target.value })} />
                </label>
              </div>
              <div>
                <div className="stage">{svg ? <svg viewBox="0 0 580 580" aria-label="To-scale drawing of the case being added" dangerouslySetInnerHTML={{ __html: svg }} /> : <div className="hint" style={{ padding: 20 }}>Fill in the size to see the drawing.</div>}</div>
                <p className="hint">Side view to scale, glass side. Fan positions are placed from the numbers on the left.</p>
                {photos.length > 0 && <div className="thumbs small">{photos.map((p, i) => <figure key={i}><img src={p.url} alt={`Photo ${i + 1}`} /></figure>)}</div>}
              </div>
            </div>
          )}
        </div>
        {step === 'details' && (
          <div className="foot">
            {error && <div className="chk bad" role="alert">{error}</div>}
            {busy && <div className="hint" role="status">{busy}</div>}
            <div className="row">
              <button className="pri" disabled={!!busy || !specs} onClick={save}>Add case to my build</button>
              <button disabled={!!busy} onClick={() => setStep('photos')}>Back</button>
              <span className="hint" style={{ alignSelf: 'center' }}>It shows as "not checked" (and only to you) until we review it.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
