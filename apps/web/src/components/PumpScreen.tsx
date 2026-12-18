import { DEFAULT_LCD, LCD_COLOURS, screenMm, type LcdChoice, type PumpScreen as Screen } from '@pcbuilder/shared';
import { useRef, useState, type ChangeEvent } from 'react';
import type { PumpColour } from '../lib/pumpLookList';

interface Props {
  name: string;
  screen: Screen;
  /** Colours the cooler is sold in, when the 3D view draws its own pump head (pumpLookList.ts). */
  colours?: PumpColour[];
  /** The pump head's size is an estimate from the maker's photos. */
  est?: boolean;
  /** The head turns on a hinge (TRYX HOLO): say how far, since the 3D view draws it in one pose. */
  hinge?: boolean;
  lcd: LcdChoice | null;
  onLcd: (lcd: LcdChoice) => void;
}

const SHOW: { id: LcdChoice['show']; label: string }[] = [
  { id: 'temp', label: 'Temperature' },
  { id: 'image', label: 'My picture' },
  { id: 'text', label: 'Text' },
  { id: 'off', label: 'Off' },
];

/** Shrink a picture to the screen's shape (cropping the longer side) and return it as a small JPEG. */
async function shrink(file: File, [a, b]: [number, number]): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = 360 / Math.max(a, b);
    const cv = document.createElement('canvas');
    cv.width = Math.round(a * k);
    cv.height = Math.round(b * k);
    const s = Math.max(cv.width / img.naturalWidth, cv.height / img.naturalHeight);
    const g = cv.getContext('2d')!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(img, (cv.width - img.naturalWidth * s) / 2, (cv.height - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
    return cv.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Choose what the AIO pump screen shows in the 3D view, the flat plan and the AI photo. */
export function PumpScreenControls({ name, screen, colours = [], est, hinge, lcd, onLcd }: Props) {
  // Coolers drawn in their own look start on their maker's default screen.
  const own = colours.length > 0;
  const c = lcd ?? (own ? { ...DEFAULT_LCD, show: 'stock' as const } : DEFAULT_LCD);
  const shows = own ? [{ id: 'stock' as const, label: "Maker's screen" }, ...SHOW] : SHOW;
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const [w, h] = screenMm(screen);
  const shape = screen.curve ? 'curved' : screen.sh === 'square' ? 'square' : 'wide';
  const size =
    (screen.n === 2 ? 'two ' : '') +
    (screen.sh === 'round' ? `${screen.in}" round, ${Math.round(w)} mm across` : `${screen.in}" ${shape}, ${Math.round(w)} × ${Math.round(h)} mm`);
  const finish = Math.min(colours.length - 1, Math.max(0, c.finish ?? 0));

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!f.type.startsWith('image/')) return setErr('Please choose a picture file (JPEG, PNG, GIF or WebP).');
    try {
      setErr('');
      onLcd({ ...c, show: 'image', image: await shrink(f, screen.px) });
    } catch {
      setErr("That picture couldn't be opened. Try a JPEG or PNG.");
    }
  };

  return (
    <div className="lcd-ctl" aria-label="Pump screen">
      <div className="hint small">
        <b>Pump screen</b> · {name}: {size}, {screen.px[0]} × {screen.px[1]} pixels
        {est && <> · pump size estimated from the maker's photos</>}
      </div>
      {hinge && <p className="hint small" style={{ margin: '4px 0 0' }}>The display box turns up to 60° on its hinge (TRYX's manual). The 3D view shows it straight.</p>}
      {colours.length > 1 && (
        <div className="row" style={{ marginTop: 4, flexWrap: 'wrap', alignItems: 'center' }} aria-label="Cooler colour">
          <span className="hint small">Colour</span>
          {colours.map(([n, f, accent], i) => (
            <button key={n} className={finish === i ? 'on' : ''} title={`Show the ${n.toLowerCase()} version`} onClick={() => onLcd({ ...c, finish: i })}>
              <span className="swatch" style={{ background: accent ? `linear-gradient(135deg, #1b1e25 50%, ${accent} 50%)` : f === 'white' ? '#eceef1' : '#1b1e25' }} aria-hidden="true" /> {n}
            </button>
          ))}
        </div>
      )}
      <div className="row" style={{ marginTop: 4, flexWrap: 'wrap' }}>
        {shows.map((o) => (
          <button key={o.id} className={c.show === o.id ? 'on' : ''} onClick={() => onLcd({ ...c, show: o.id, ...(o.id === 'text' && !c.text ? { text: 'MY PC' } : {}) })}>
            {o.label}
          </button>
        ))}
      </div>
      {(c.show === 'temp' || c.show === 'text') && (
        <div className="row" style={{ marginTop: 6, flexWrap: 'wrap' }}>
          {LCD_COLOURS.map(([n, hex]) => (
            <button key={hex} className={c.color === hex ? 'on' : ''} title={n} aria-label={`${n} screen colour`} onClick={() => onLcd({ ...c, color: hex })}>
              <span className="swatch" style={{ background: hex }} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      {c.show === 'text' && (
        <input className="lcd-text" style={{ marginTop: 6, width: '100%' }} maxLength={14} value={c.text ?? ''} placeholder="Up to 14 letters" aria-label="Text on the pump screen" onChange={(e) => onLcd({ ...c, text: e.target.value })} />
      )}
      {c.show === 'image' && (
        <div style={{ marginTop: 6 }}>
          <input ref={file} type="file" accept="image/*" onChange={pick} hidden />
          <button onClick={() => file.current?.click()}>{c.image ? 'Change picture' : 'Upload a picture'}</button>
          {!c.image && <span className="hint small"> The screen stays dark until you add one.</span>}
        </div>
      )}
      {c.show === 'stock' && <p className="hint small" style={{ margin: '4px 0 0' }}>The default page this cooler shows out of the box, drawn by us in its style. Readings are samples.</p>}
      {c.show === 'temp' && <p className="hint small" style={{ margin: '4px 0 0' }}>Shows a sample reading (42°C). The real screen shows live temperatures from the maker's app.</p>}
      {err && <p className="chk bad" style={{ marginTop: 6 }}>{err}</p>}
    </div>
  );
}
