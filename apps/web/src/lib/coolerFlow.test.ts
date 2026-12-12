import { describe, expect, it } from 'vitest';
import type { CaseSpecs, CoolSpecs, FanState, Part } from '@pcbuilder/shared';
import { coolerFlow } from './coolerFlow';

const slot = { on: true, color: 'Black' as const, rgb: 'none' as const, glow: '' };
const pc = { slug: 'case-x', category: 'case', name: 'X', brand: 'B', type: null, samplePriceCents: null, specs: { zones: [
  { id: 'top', label: 'Top', ax: 'h', x: 0, y: 0, from: 'f', inw: [0, 1], dir: 'out', opts: {}, rad: [360] },
  { id: 'rear', label: 'Rear', ax: 'v', x: 0, y: 0, from: 't', inw: [1, 0], dir: 'out', opts: {}, rad: [] },
] } } as unknown as Part<CaseSpecs>;
const cool = (type: string, specs: CoolSpecs) => ({ slug: 'cool-x', category: 'cool', name: 'X', brand: 'B', type, samplePriceCents: null, specs }) as Part<CoolSpecs>;
const fans = (top: 'in' | 'out', rear: 'in' | 'out'): FanState => ({ top: { size: 120, dir: top, slots: [slot] }, rear: { size: 120, dir: rear, slots: [slot] } }) as FanState;

describe('coolerFlow', () => {
  it('says a tower cooler blows into the rear exhaust', () => {
    const f = coolerFlow(pc, cool('Air', { h: 155 }), null, fans('out', 'out'))!;
    expect(f.text).toMatch(/front to rear.*rear exhaust/);
    expect(f.clash).toBe(false);
  });
  it('warns when the rear fan blows back at a tower cooler', () => {
    expect(coolerFlow(pc, cool('Air', { h: 155 }), null, fans('out', 'in'))!.clash).toBe(true);
  });
  it('says a low-profile cooler blows down', () => {
    expect(coolerFlow(pc, cool('Air', { h: 47 }), null, fans('out', 'out'))!.text).toMatch(/down/);
  });
  it('follows the radiator position for a liquid cooler', () => {
    expect(coolerFlow(pc, cool('AIO', { r: 360 }), 'top', fans('out', 'out'))!.text).toMatch(/top radiator is an exhaust/);
    expect(coolerFlow(pc, cool('AIO', { r: 360 }), 'top', fans('in', 'out'))!.text).toMatch(/top radiator is an intake/);
  });
  it('has nothing to say without a cooler', () => {
    expect(coolerFlow(pc, null, null, {})).toBeNull();
  });
});
