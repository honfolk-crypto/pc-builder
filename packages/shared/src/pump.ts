import { colourWord } from './colour';
import type { CoolSpecs, LcdChoice, Part, PumpBlock, PumpScreen } from './types';

/** The pump drawn for AIOs whose block hasn't been checked: a 64 mm round cap standing 44 mm off the CPU. */
export const DEFAULT_PUMP: Required<Omit<PumpBlock, 'est'>> = { sh: 'round', w: 64, d: 64, h: 44 };

export const DEFAULT_LCD: LcdChoice = { show: 'temp', color: '#38bdf8' };

/** The pump block of an AIO, with defaults filled in. */
export function pumpBlock(c: Part<CoolSpecs> | null | undefined): Required<Omit<PumpBlock, 'est'>> {
  const p = c?.specs.pump;
  if (!p) return DEFAULT_PUMP;
  return { sh: p.sh, w: p.w, d: p.d ?? p.w, h: p.h ?? DEFAULT_PUMP.h };
}

/**
 * The part of a pump screen that faces the glass, [width, height] mm: a curved panel shows about half its length on
 * the front and wraps the rest round the corner; the rest show whole.
 */
export function screenFaceMm(l: PumpScreen): [number, number] {
  const [w, h] = screenMm(l);
  return l.curve ? [w / 2, h] : [w, h];
}

/** Visible size of a pump screen in mm, [width, height], from the quoted inches (diameter or diagonal) and pixels. */
export function screenMm(l: PumpScreen): [number, number] {
  const mm = l.in * 25.4;
  if (l.sh === 'round') return [mm, mm];
  const [a, b] = l.px;
  const diag = Math.hypot(a, b);
  return [(mm * a) / diag, (mm * b) / diag];
}

/** The screen of an AIO in words for an image model, e.g. "a 2.72 inch (69 mm) round LCD screen". */
export function describeScreen(l: PumpScreen): string {
  const [w, h] = screenMm(l);
  const shape = l.curve ? 'curved' : l.sh === 'round' ? 'round' : l.sh === 'square' ? 'square' : 'rectangular';
  const size = l.sh === 'rect' ? `${Math.round(w)} × ${Math.round(h)} mm` : `${Math.round(w)} mm`;
  if (l.n === 2) return `two ${l.in} inch (${size}) ${shape} LCD screens`;
  return `a ${l.in} inch (${size}) ${shape} ${l.curve ? 'AMOLED screen wrapping round the corner of the block' : 'LCD screen'}`;
}

/** What the screen is showing, in words for an image model. */
export function describeLcdContent(choice: LcdChoice | null | undefined): string {
  const c = choice ?? DEFAULT_LCD;
  switch (c.show) {
    case 'stock':
      return "showing the maker's default screen";
    case 'off':
      return 'switched off (plain black glass)';
    case 'image':
      return c.image ? 'showing a custom picture' : 'switched off (plain black glass)';
    case 'text':
      return c.text ? `showing the word "${c.text}" in ${colourName(c.color)} on black` : 'switched off (plain black glass)';
    default:
      return `showing a CPU temperature readout of 42°C inside a ${colourName(c.color)} ring gauge on black`;
  }
}

/** Colours offered for the screen's gauge and text. */
export const LCD_COLOURS: [string, string][] = [
  ['Cyan', '#38bdf8'],
  ['Purple', '#a855f7'],
  ['Pink', '#ec4899'],
  ['Red', '#ef4444'],
  ['Orange', '#f97316'],
  ['Green', '#22c55e'],
  ['White', '#f1f5f9'],
];

const colourName = (hex: string) => (LCD_COLOURS.find(([, h]) => h.toLowerCase() === hex.toLowerCase())?.[0] ?? colourWord(hex)).toLowerCase();
