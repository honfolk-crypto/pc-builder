import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyRadiatorFans, fanPriceCents, fanTotalCents, presetFanState, type CaseSpecs, type CoolSpecs, type Part } from './index';

const parts: Part<any>[] = JSON.parse(readFileSync(new URL('../data/parts.json', import.meta.url), 'utf8'));
const verified = parts.find((p) => p.category === 'case' && p.specs.sv === 1 && p.specs.stock.length > 0) as Part<CaseSpecs>;
const aio = parts.find((p) => p.category === 'cool' && p.type === 'AIO' && p.specs.r === 360) as Part<CoolSpecs>;

describe('fan pricing', () => {
  it("doesn't charge for the fans that come with the case", () => {
    const s = presetFanState(verified.specs, 'starter');
    expect(fanTotalCents(s, verified.specs)).toBe(0);
    expect(fanTotalCents(s)).toBeGreaterThan(0);
  });
  it('charges for fans added beyond the ones in the box', () => {
    const c = verified.specs;
    const s = presetFanState(c, 'airflow');
    const all = fanTotalCents(s);
    const paid = fanTotalCents(s, c);
    expect(paid).toBeLessThan(all);
    expect(paid).toBeGreaterThanOrEqual(0);
  });
  it("doesn't charge for the fans that ship with an AIO", () => {
    const c = parts.find((p) => p.category === 'case' && p.specs.zones.some((z: any) => z.id === 'top' && z.opts['120'] >= 3))!.specs as CaseSpecs;
    let s = presetFanState(c, 'silent');
    s = { ...s, top: { ...s.top!, slots: s.top!.slots.map((f) => ({ ...f, on: false })) } };
    const before = fanTotalCents(s, c);
    s = applyRadiatorFans(c, s, aio, 'top');
    expect(fanTotalCents(s, c, aio, 'top')).toBe(before);
    expect(fanTotalCents(s, c)).toBe(before + 3 * fanPriceCents(s.top!.slots[0]!));
  });
});
