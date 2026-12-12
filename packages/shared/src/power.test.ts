import { describe, expect, it } from 'vitest';
import { estimatePower, estimatedWattage, type Part } from './index';

const part = <S>(category: Part['category'], specs: S, type: string | null = null): Part<S> => ({ slug: `${category}-x`, category, name: 'X', brand: 'B', type, specs, samplePriceCents: null });

describe('estimatePower', () => {
  const cpu = part('cpu', { tdp: 120, sk: 'AM5' });
  const gpu = part('gpu', { l: 300, tdp: 250, c: '#000', psu: 1000 });
  const mobo = part('mobo', { ff: 'ATX' } as never);
  const ram = part('ram', { gb: 32, k: 2, c: '#000', rgb: 1 as const, mem: 'DDR5' });
  const ssd = part('stor', { cap: '2TB', m: 1 as const }, 'NVMe');
  const hdd = part('stor', { cap: '8TB', m: 0 as const }, 'HDD');
  const aio = part('cool', { r: 360 }, 'AIO');

  it('is empty with no parts', () => {
    const p = estimatePower({});
    expect(p.items).toEqual([]);
    expect(p.peak).toBe(0);
  });

  it('adds every part up, fans and lit fans included', () => {
    const fans = { front: { size: 120, dir: 'in' as const, slots: [{ on: true, color: 'Black' as const, rgb: 'none' as const, glow: '' }, { on: true, color: 'Black' as const, rgb: 'static' as never, glow: '#f00' }, { on: false, color: 'Black' as const, rgb: 'none' as const, glow: '' }] } };
    const p = estimatePower({ cpu, gpu, mobo, ram, stor: ssd, extraStor: [hdd], cool: aio }, fans as never);
    const w = Object.fromEntries(p.items.map((i) => [i.key, i.watts]));
    expect(w).toEqual({ cpu: 120, gpu: 250, mobo: 50, ram: 10, stor: 15, fans: 5, cool: 6, usb: 10 });
    expect(p.peak).toBe(466);
    expect(p.gaming).toBeLessThan(p.peak);
  });

  it('suggests a power supply with headroom, never below the compatibility check, and passes on a higher maker figure', () => {
    const p = estimatePower({ cpu, gpu });
    expect(p.recommendedPsu % 50).toBe(0);
    expect(p.recommendedPsu).toBeGreaterThanOrEqual(estimatedWattage({ cpu, gpu }));
    expect(p.recommendedPsu).toBeGreaterThanOrEqual(p.peak * 1.3);
    expect(p.gpuMakerPsu).toBe(1000);
  });
});
