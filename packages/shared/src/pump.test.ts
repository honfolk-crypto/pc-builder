import { describe, expect, it } from 'vitest';
import { describeLcdContent, describeScreen, pumpBlock, screenFaceMm, screenMm } from './pump';
import type { CoolSpecs, Part, PumpScreen } from './types';

const aio = (specs: CoolSpecs): Part<CoolSpecs> => ({ slug: 'x', category: 'cool', name: 'X', brand: 'Y', type: 'AIO', samplePriceCents: null, specs });

describe('pump screens', () => {
  it('sizes a round screen by its diameter', () => {
    const [w, h] = screenMm({ sh: 'round', in: 2.72, px: [640, 640] });
    expect(w).toBeCloseTo(69.09, 2);
    expect(h).toBe(w);
  });
  it('sizes square and wide screens from the diagonal', () => {
    const [w, h] = screenMm({ sh: 'square', in: 2.88, px: [480, 480] });
    expect(w).toBeCloseTo(51.7, 1);
    expect(h).toBeCloseTo(w, 6);
    const [rw, rh] = screenMm({ sh: 'rect', in: 2.4, px: [320, 240] });
    expect(rw).toBeCloseTo(48.8, 1);
    expect(rh).toBeCloseTo(36.6, 1);
  });
  it('describes the screen and what it shows', () => {
    expect(describeScreen({ sh: 'round', in: 2.72, px: [640, 640] })).toBe('a 2.72 inch (69 mm) round LCD screen');
    expect(describeScreen({ sh: 'rect', in: 2.4, px: [320, 240] })).toBe('a 2.4 inch (49 × 37 mm) rectangular LCD screen');
    expect(describeLcdContent({ show: 'temp', color: '#a855f7' })).toContain('purple ring gauge');
    expect(describeLcdContent({ show: 'text', color: '#38bdf8', text: 'KITTIN' })).toBe('showing the word "KITTIN" in cyan on black');
    expect(describeLcdContent({ show: 'image', color: '#38bdf8' })).toContain('off');
  });
  it('shows half a curved panel on the face towards the glass, and describes curved and twin screens', () => {
    const curved: PumpScreen = { sh: 'rect', in: 6.67, px: [2240, 1080], curve: 1 };
    const [w, h] = screenMm(curved);
    expect(screenFaceMm(curved)).toEqual([w / 2, h]);
    expect(screenFaceMm({ sh: 'square', in: 3.4, px: [480, 480] })[0]).toBeCloseTo(61.1, 1);
    expect(describeScreen(curved)).toBe('a 6.67 inch (153 × 74 mm) curved AMOLED screen wrapping round the corner of the block');
    expect(describeScreen({ sh: 'square', in: 4, px: [720, 720], n: 2 })).toBe('two 4 inch (72 mm) square LCD screens');
  });
  it('fills in the pump block', () => {
    expect(pumpBlock(aio({ r: 360 }))).toEqual({ sh: 'round', w: 64, d: 64, h: 44 });
    expect(pumpBlock(aio({ r: 360, pump: { sh: 'square', w: 72, d: 73 } }))).toEqual({ sh: 'square', w: 72, d: 73, h: 44 });
  });
});
