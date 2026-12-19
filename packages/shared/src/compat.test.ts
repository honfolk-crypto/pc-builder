import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { airCoolerHeight, allDrives, radiatorStack, effectiveGpuMount, gpuMounts, applyRadiatorFans, buildFanState, buildNotes, buildWarnings, caseFanSlots, checkCompat, cpuMemSpeed, coolerFitsSocket, estimatedWattage, mayNeedBios, radBase, radFans, effectiveRadPos, fanCount, gpuLimit, presetFanState, radiatorFit, radiatorOptions } from './index';
import type { CaseSpecs, Part } from './index';

const parts: Part<any>[] = JSON.parse(readFileSync(new URL('../data/parts.json', import.meta.url), 'utf8'));
const by = (slug: string) => {
  const p = parts.find((x) => x.slug === slug);
  if (!p) throw new Error('missing part ' + slug);
  return p;
};

const lancool = by('case-lian-li-lancool-216');
const north = by('case-fractal-design-north');
const nr200p = by('case-cooler-master-nr200p');
const o11 = by('case-lian-li-o11-dynamic-evo');
const atx = by('mobo-msi-mag-b650-tomahawk-wifi');
const itx = by('mobo-asus-rog-strix-b650e-i-gaming-wifi');
const cpu = by('cpu-amd-ryzen-7-7800x3d');
const gpu320 = by('gpu-sapphire-pulse-radeon-rx-9070-xt');
const aio360 = by('cool-arctic-liquid-freezer-iii-360');
const aio240 = by('cool-arctic-liquid-freezer-iii-240');
const air168 = by('cool-noctua-nh-d15-g2');
const psuAtx = by('psu-corsair-rm850e');
const psuSfx = by('psu-corsair-sf750');
const ram = by('ram-corsair-vengeance-rgb-32gb-2-16gb-ddr5-6000-white');

describe('checkCompat', () => {
  it('accepts a sensible build', () => {
    expect(checkCompat({ case: lancool, mobo: atx, cpu, cool: aio360, ram, gpu: gpu320, psu: psuAtx })).toEqual([]);
  });
  it('rejects an ATX board in a Mini-ITX-only case', () => {
    const p = checkCompat({ case: nr200p, mobo: atx });
    expect(p.map((x) => x.message)).toEqual([expect.stringContaining('ATX board does not fit')]);
    expect(checkCompat({ case: nr200p, mobo: itx })).toEqual([]);
  });
  it('flags a cooler taller than the case allows', () => {
    const p = checkCompat({ case: north, cool: air168 });
    expect(p[0]?.message).toMatch(/168 mm tall.*145 mm/);
  });
  it('lowers the GPU limit with a 360 mm front radiator in the North', () => {
    const b = { case: north, mobo: atx, cpu, cool: aio360, gpu: gpu320 };
    expect(effectiveRadPos(b)).toBe('front');
    expect(gpuLimit(north as Part<CaseSpecs>, aio360 as any, 'front')).toBe(300);
    expect(checkCompat(b).some((x) => /allows 300 mm with that radiator/.test(x.message))).toBe(true);
  });
  it('reports when a case has no mount for the radiator', () => {
    expect(checkCompat({ case: nr200p, cool: aio360 })[0]?.message).toMatch(/no mount for a 360 mm radiator/);
  });
  it('requires SFX power supplies in the NR200P and allows SFX in ATX cases', () => {
    expect(checkCompat({ case: nr200p, psu: psuAtx }).some((x) => /ATX power supplies do not fit/.test(x.message))).toBe(true);
    expect(checkCompat({ case: nr200p, psu: psuSfx }).filter((x) => x.categories.includes('case'))).toEqual([]);
    expect(checkCompat({ case: lancool, psu: psuSfx }).filter((x) => x.categories.includes('case'))).toEqual([]);
  });
  it('checks socket and memory type', () => {
    const intel = by('cpu-intel-core-i5-14400f');
    expect(checkCompat({ mobo: atx, cpu: intel })[0]?.message).toMatch(/LGA1700.*AM5/);
    const ddr4 = by('ram-corsair-vengeance-lpx-32gb-2-16gb-ddr4-3200');
    expect(checkCompat({ mobo: atx, ram: ddr4 })[0]?.message).toMatch(/DDR4.*DDR5/);
  });
});

describe('one-piece fan frames', () => {
  const fobr = by('fan-tryx-fobr-argb-360');
  it('rejects a 360 one-piece frame in a case with no position for exactly three 120 mm fans', () => {
    // NR200P: 2-fan positions only. Define 7 XL: 4-fan front and top, whose fan holes are spaced for single fans.
    for (const c of [nr200p, by('case-fractal-design-define-7-xl')]) {
      const p = checkCompat({ case: c, fan: fobr });
      expect(p.map((x) => x.message), c.slug).toEqual([expect.stringContaining('one 360 mm frame holding 3 fans')]);
      expect(checkCompat({ case: c, fan: by('fan-lian-li-uni-fan-tl-120-3-pack') }), c.slug).toEqual([]);
    }
  });
  it('accepts it where a position takes exactly three, and says which', () => {
    expect(checkCompat({ case: lancool, fan: fobr })).toEqual([]);
    const note = buildNotes({ case: lancool, fan: fobr }).find((n) => n.includes('one 360 mm frame'));
    expect(note).toMatch(/fits the .* position only/);
  });
});

describe('radiators and fans', () => {
  it('fits a shorter radiator where the maker lists only a longer one with the same fan size', () => {
    const top = (o11 as Part<CaseSpecs>).specs.zones.find((z) => z.id === 'top')!;
    expect(top.rad).not.toContain(240);
    expect(radiatorFit(top, 360)).toBe('listed');
    expect(radiatorFit(top, 240)).toBe('inferred');
    expect(radiatorOptions(o11, aio240)).toContain('top');
    expect(checkCompat({ case: o11, cool: aio240 })).toEqual([]);
    expect(buildNotes({ case: o11, cool: aio240, radPos: 'top' }).some((n) => /doesn't list a 240 mm radiator/.test(n))).toBe(true);
  });
  it('does not stretch a 120 mm fan mount to a 140 mm radiator', () => {
    const z = { id: 'x', label: 'X', ax: 'h', x: 0, y: 0, from: 'f', inw: [0, 1], dir: 'out', opts: { '120': 3, '140': 2 }, rad: [360] } as const;
    expect(radiatorFit(z as any, 280)).toBe(null);
  });
  it('lists mount positions that fit the radiator', () => {
    expect(radiatorOptions(lancool, aio360)).toEqual(['front', 'top']);
    expect(radiatorOptions(lancool, aio240)).toEqual(['front', 'top', 'bottom']);
  });
  it('turns on the fans a radiator needs', () => {
    const c = lancool.specs as CaseSpecs;
    const state = applyRadiatorFans(c, buildFanState(c), aio360 as any, 'front');
    expect(state.front!.size).toBe(120);
    expect(state.front!.slots.filter((s) => s.on)).toHaveLength(3);
  });
  it('builds presets for every case', () => {
    for (const c of parts.filter((p) => p.category === 'case')) {
      for (const preset of ['starter', 'silent', 'airflow', 'show'] as const) {
        const state = presetFanState(c.specs, preset);
        expect(Object.keys(state).sort()).toEqual(c.specs.zones.map((z: any) => z.id).sort());
      }
      expect(fanCount(presetFanState(c.specs, 'airflow'))).toBeGreaterThan(0);
    }
  });
});

describe('air cooler memory clearance', () => {
  const tall = parts.find((x) => x.category === 'ram' && (x.specs.ht ?? 0) >= 44)!;
  it('raises the front fan over tall memory and counts the extra height', () => {
    const up = Math.ceil(tall.specs.ht - air168.specs.rc);
    expect(airCoolerHeight(air168 as any, tall as any)).toBe(168 + up);
    expect(buildNotes({ cool: air168, ram: tall }).some((n) => n.includes(`Slide the fan up ${up} mm`))).toBe(true);
  });
  it('flags a cooler that only fits the case before its fan is raised', () => {
    const c = parts.find((x) => x.category === 'case' && x.specs.cc >= 168 && x.specs.cc < 168 + Math.ceil(tall.specs.ht - 32))!;
    expect(checkCompat({ case: c, cool: air168 })).toEqual([]);
    expect(checkCompat({ case: c, cool: air168, ram: tall })[0]?.message).toMatch(/front fan raised/);
  });
  it('leaves coolers without a memory overhang alone', () => {
    const u12a = by('cool-noctua-nh-u12a');
    expect(airCoolerHeight(u12a as any, tall as any)).toBe(u12a.specs.h);
  });
});

describe('buildNotes', () => {
  it('reminds you to add a video card when the CPU has no built-in graphics', () => {
    const f = by('cpu-amd-ryzen-5-5600');
    const msg = /no built-in graphics/;
    expect(buildNotes({ cpu: f }).some((n) => msg.test(n))).toBe(true);
    expect(buildNotes({ cpu: f, gpu: gpu320 }).some((n) => msg.test(n))).toBe(false);
    expect(buildNotes({ cpu }).some((n) => msg.test(n))).toBe(false);
  });
});

describe('video card power supply advice', () => {
  it("notes when the PSU is below the card maker's recommendation", () => {
    const card = by('gpu-msi-geforce-rtx-5090-32g-suprim-soc');
    expect(buildNotes({ gpu: card, psu: psuAtx }).some((n) => /recommends at least a 1000 W/.test(n))).toBe(true);
    expect(buildNotes({ gpu: card, psu: by('psu-seasonic-focus-gx-1000') }).some((n) => /recommends/.test(n))).toBe(false);
  });
});

describe('cooler sockets and ratings', () => {
  const amdOnly = { ...air168, specs: { ...air168.specs, sk: ['AM4', 'AM5'] } };
  it('flags a cooler that does not list the CPU socket', () => {
    expect(checkCompat({ cool: amdOnly, cpu: by('cpu-intel-core-i5-14400f') }).some((x) => /does not list support for LGA1700/.test(x.message))).toBe(true);
    expect(checkCompat({ cool: amdOnly, cpu })).toEqual([]);
  });
  it('treats LGA1700 mounting as fitting LGA1851', () => {
    expect(coolerFitsSocket(by('cool-deepcool-ak400'), 'LGA1851')).toBe(true);
  });
  it('skips the power check and adds a note when the maker gives no heat rating', () => {
    const unrated = by('cool-noctua-nh-u12s-redux');
    const intel = by('cpu-intel-core-i7-14700k');
    expect(checkCompat({ cool: unrated, cpu: intel })).toEqual([]);
    expect(buildNotes({ cool: unrated, cpu: intel }).some((n) => /doesn't publish a heat rating.*253 W/.test(n))).toBe(true);
  });
});

describe('BIOS update notes', () => {
  it('notes older chipsets with newer CPUs only', () => {
    const b650 = by('mobo-msi-mag-b650-tomahawk-wifi');
    const x870 = by('mobo-msi-mag-x870-tomahawk-wifi');
    const r9000 = by('cpu-amd-ryzen-7-9800x3d');
    expect(mayNeedBios(b650, r9000)).toBe(true);
    expect(mayNeedBios(x870, r9000)).toBe(false);
    expect(mayNeedBios(b650, by('cpu-amd-ryzen-7-7800x3d'))).toBe(false);
    expect(mayNeedBios(by('mobo-msi-mag-z890-tomahawk-wifi'), by('cpu-intel-core-ultra-7-270k-plus'))).toBe(true);
    expect(mayNeedBios(by('mobo-msi-mag-z890-tomahawk-wifi'), by('cpu-intel-core-ultra-7-265k'))).toBe(false);
    expect(buildNotes({ mobo: b650, cpu: r9000 }).some((n) => /B650 board may need a BIOS update/.test(n))).toBe(true);
  });
  it('estimates power draw from the CPU and video card', () => {
    expect(estimatedWattage({ cpu, gpu: gpu320 })).toBe(120 + 304 + 120);
    expect(estimatedWattage({})).toBe(120);
  });
});

describe('radiator fan sizes', () => {
  it('uses 140 mm fans for 140, 280 and 420 mm radiators', () => {
    expect([120, 140, 240, 280, 360, 420].map((r) => [radBase(r), radFans(r)])).toEqual([[120, 1], [140, 1], [120, 2], [140, 2], [120, 3], [140, 3]]);
  });
});

describe('extra drives', () => {
  const ssd = by('stor-samsung-990-pro-2tb');
  const sata = by('stor-samsung-870-evo-1tb');
  const a620 = by('mobo-msi-pro-a620m-e'); // 1 M.2 slot
  it('counts M.2 drives against the board\'s M.2 slots', () => {
    expect(a620.specs.m2).toBe(1);
    expect(checkCompat({ mobo: a620, stor: ssd }).map((p) => p.message)).toEqual([]);
    const two = checkCompat({ mobo: a620, stor: ssd, extraStor: [by('stor-wd-black-sn850x-2tb')] });
    expect(two.map((p) => p.message)).toEqual(['The build has 2 M.2 drives but this board has 1 M.2 slot']);
    expect(two[0].categories).toEqual(['mobo', 'stor']);
  });
  it('does not count SATA drives', () => {
    expect(checkCompat({ mobo: a620, stor: ssd, extraStor: [sata, by('stor-seagate-barracuda-4tb')] })).toEqual([]);
  });
  it('lists the main drive first', () => {
    expect(allDrives({ stor: ssd, extraStor: [sata] }).map((d) => d.slug)).toEqual([ssd.slug, sata.slug]);
    expect(allDrives({ extraStor: [sata] }).map((d) => d.slug)).toEqual([sata.slug]);
  });
});

describe('case fans', () => {
  const pack3 = by('fan-corsair-rs120-argb-3-pack');
  const f140 = by('fan-noctua-nf-a14x25-g2-pwm');
  const zone = lancool.specs.zones[0];
  const tiny: Part<CaseSpecs> = { ...lancool, specs: { ...lancool.specs, zones: [{ ...zone, opts: { '120': 2 } }] } };
  it('adds up fan mounts of one size across the case', () => {
    expect(caseFanSlots(tiny, 120)).toBe(2);
    expect(caseFanSlots(tiny, 140)).toBe(0);
    expect(caseFanSlots(lancool, 120)).toBeGreaterThanOrEqual(3);
  });
  it('flags a pack with more fans than mounts, or a size the case cannot take', () => {
    expect(checkCompat({ case: lancool, fan: pack3 })).toEqual([]);
    expect(checkCompat({ case: tiny, fan: pack3 }).map((p) => p.message)).toEqual(['This pack has 3 fans but the case has room for 2 × 120 mm']);
    const none = checkCompat({ case: tiny, fan: f140 });
    expect(none.map((p) => p.message)).toEqual(['This case has no 140 mm fan mounts']);
    expect(none[0].categories).toEqual(['case', 'fan']);
  });
  it('ignores fans until a case is chosen', () => {
    expect(checkCompat({ fan: f140 })).toEqual([]);
  });
});

describe('graphics card mounts', () => {
  const y70 = by('case-hyte-y70');
  const sup = by('case-lian-li-sup-01');
  const l9 = by('cool-noctua-nh-l9a-am5');
  it('lists the standard slot first, then any riser mounts', () => {
    expect(gpuMounts(north)).toEqual(['flat']);
    expect(gpuMounts(lancool)).toEqual(['flat', 'vertical']);
    expect(gpuMounts(o11)).toEqual(['flat', 'vertical']);
    expect(gpuMounts(y70)).toEqual(['vertical']);
    expect(gpuMounts(sup)).toEqual(['upright']);
  });
  it('falls back to the case usual mount when the chosen one is missing', () => {
    expect(effectiveGpuMount(o11, 'vertical')).toBe('vertical');
    expect(effectiveGpuMount(o11, 'upright')).toBe('flat');
    expect(effectiveGpuMount(north, 'vertical')).toBe('flat');
    expect(effectiveGpuMount(y70, null)).toBe('vertical');
  });
  it('says when a riser kit must be bought separately, or comes with the case', () => {
    expect(buildNotes({ case: o11, gpu: gpu320, gpuMount: 'vertical' }).join(' ')).toMatch(/sold separately \(Lian Li O11D EVO Vertical GPU Kit\)/);
    expect(buildNotes({ case: o11, gpu: gpu320 }).join(' ')).not.toMatch(/riser/);
    expect(buildNotes({ case: sup, gpu: gpu320 }).join(' ')).toMatch(/comes with the riser/);
  });
  it('uses the upright mount limits and the lower cooler limit', () => {
    expect(gpuLimit(sup)).toBe(400);
    expect(checkCompat({ case: sup, gpu: gpu320 })).toEqual([]);
    expect(checkCompat({ case: sup, cool: air168 }).map((p) => p.message)).toEqual(['Cooler is 168 mm tall, this case allows 88 mm']);
    expect(checkCompat({ case: sup, cool: l9 })).toEqual([]);
  });
  it('lowers the cooler limit when a card is mounted vertically in a small case', () => {
    const cool = by('cool-thermalright-phantom-spirit-120-se');
    expect(checkCompat({ case: nr200p, cool: { ...cool, specs: { ...cool.specs, h: 100 } }, gpu: gpu320, gpuMount: 'flat' })).toEqual([]);
    // The NR200P shows the card vertically unless the slot mount is picked, so the lower limit applies by default.
    expect(checkCompat({ case: nr200p, cool: { ...cool, specs: { ...cool.specs, h: 100 } }, gpu: gpu320 }).map((p) => p.message)).toContainEqual(
      'Cooler is 100 mm tall, this case allows 76 mm with the card mounted vertically',
    );
    expect(checkCompat({ case: nr200p, cool: { ...cool, specs: { ...cool.specs, h: 100 } }, gpu: gpu320, gpuMount: 'vertical' }).map((p) => p.message)).toContainEqual(
      'Cooler is 100 mm tall, this case allows 76 mm with the card mounted vertically',
    );
  });
  it('flags a card thicker than the mount allows, when the thickness is known', () => {
    const fat = { ...gpu320, specs: { ...gpu320.specs, th: 110 } };
    expect(checkCompat({ case: y70, gpu: fat }).map((p) => p.message)).toEqual(['GPU is 110 mm thick, this case allows 105 mm when mounted vertically']);
  });
});

describe('radiator thickness and memory clearance', () => {
  const lancool3 = by('case-lian-li-lancool-iii');
  const h9 = by('case-nzxt-h9-flow-2025');
  const lf280 = by('cool-arctic-liquid-freezer-iii-280');
  const lf420 = by('cool-arctic-liquid-freezer-iii-420');
  const tall = by('ram-corsair-vengeance-rgb-32gb-2-16gb-ddr5-6000-cl30');
  const low = by('ram-g-skill-flare-x5-32gb-2-16gb-ddr5-6000-cl30');
  it('adds the radiator and fan thickness', () => {
    expect(radiatorStack(aio360)).toBe(63);
    expect(radiatorStack(by('cool-lian-li-galahad-ii-trinity-performance-360'))).toBe(60);
  });
  it('flags a radiator too thick for the chosen position', () => {
    // H9 Flow top: 62 mm with 140 mm-based radiators; the Arctic 420 is 38 + 25 mm.
    const p = checkCompat({ case: h9, cool: lf420, radPos: 'top' });
    expect(p.map((x) => x.message)).toEqual(['The radiator and its fans are 63 mm thick; the top position takes 62 mm']);
  });
  it('picks a roomy position by default', () => {
    expect(effectiveRadPos({ case: h9, cool: lf420 })).not.toBe('top');
  });
  it('flags memory too tall under a top radiator where the maker gives a limit', () => {
    expect(checkCompat({ case: lancool3, cool: lf280, ram: tall, radPos: 'top' })).toEqual([]);
    const taller = { ...tall, specs: { ...tall.specs, ht: 51 } };
    expect(checkCompat({ case: lancool3, cool: lf280, ram: taller, radPos: 'top' }).map((x) => x.message)).toEqual([
      'Memory is 51 mm tall; with a 280 mm radiator at the top this case clears 44 mm',
    ]);
    expect(checkCompat({ case: lancool3, cool: lf280, ram: low, radPos: 'top' })).toEqual([]);
  });
  it('warns about tall memory under a top radiator when the maker gives no figure', () => {
    expect(buildNotes({ case: lancool, cool: aio360, ram: tall, radPos: 'top' }).join(' ')).toMatch(/memory is 44 mm tall/i);
    expect(buildNotes({ case: lancool, cool: aio360, ram: low, radPos: 'top' }).join(' ')).not.toMatch(/memory is/i);
  });
});

describe('fixes', () => {
  it('says how to fix every problem it finds', () => {
    const builds = [
      { case: nr200p, mobo: atx },
      { case: north, cool: air168 },
      { case: nr200p, gpu: by('gpu-gigabyte-geforce-rtx-5090-gaming-32g') },
      { mobo: atx, cpu: by('cpu-intel-core-i5-13600k') },
      { mobo: atx, ram: by('ram-corsair-vengeance-lpx-32gb-2-16gb-ddr4-3200') },
      { psu: by('psu-corsair-sf750'), cpu: by('cpu-intel-core-i9-14900k'), gpu: by('gpu-gigabyte-geforce-rtx-5090-gaming-32g') },
    ];
    for (const b of builds) {
      const p = checkCompat(b);
      expect(p.length).toBeGreaterThan(0);
      for (const x of p) expect(x.fix, x.message).toMatch(/\w/);
    }
  });
  it('names the board sizes and the card length to look for', () => {
    expect(checkCompat({ case: nr200p, mobo: atx })[0].fix).toMatch(/board size this case takes \(Mini-ITX\)/);
    expect(checkCompat({ mobo: atx, cpu: by('cpu-intel-core-i5-13600k') })[0].fix).toBe('Pick an LGA1700 board, or an AM5 CPU');
  });
});

describe('cpuMemSpeed', () => {
  it('uses the CPU maker figures', () => {
    expect(cpuMemSpeed(by('cpu-amd-ryzen-5-5600x'), 'DDR4')).toBe(3200);
    expect(cpuMemSpeed(by('cpu-amd-ryzen-7-7800x3d'), 'DDR5')).toBe(5200);
    expect(cpuMemSpeed(by('cpu-amd-ryzen-5-8600g'), 'DDR5')).toBe(5200);
    expect(cpuMemSpeed(by('cpu-amd-ryzen-7-9800x3d'), 'DDR5')).toBe(5600);
    expect(cpuMemSpeed(by('cpu-intel-core-i3-12100f'), 'DDR5')).toBe(4800);
    expect(cpuMemSpeed(by('cpu-intel-core-i5-13400f'), 'DDR5')).toBe(4800);
    expect(cpuMemSpeed(by('cpu-intel-core-i5-14500'), 'DDR5')).toBe(4800);
    expect(cpuMemSpeed(by('cpu-intel-core-i5-13600k'), 'DDR5')).toBe(5600);
    expect(cpuMemSpeed(by('cpu-intel-core-i9-14900k'), 'DDR4')).toBe(3200);
    expect(cpuMemSpeed(by('cpu-intel-core-ultra-9-285k'), 'DDR5')).toBe(6400);
    expect(cpuMemSpeed(by('cpu-intel-core-ultra-7-270k-plus'), 'DDR5')).toBe(7200);
  });
  it('knows every CPU in the catalogue', () => {
    for (const c of parts.filter((p) => p.category === 'cpu')) {
      const mem = c.specs.sk === 'AM4' ? 'DDR4' : 'DDR5';
      expect(cpuMemSpeed(c, mem), c.name).toBeGreaterThan(0);
    }
  });
});

describe('buildWarnings', () => {
  const ddr4_3600 = by('ram-g-skill-ripjaws-v-32gb-2-16gb-ddr4-3600-cl16');
  const ddr4_3200 = by('ram-corsair-vengeance-lpx-32gb-2-16gb-ddr4-3200');
  const h610 = by('mobo-msi-pro-h610m-e-ddr4');
  const b550 = by('mobo-msi-mag-b550-tomahawk');
  const gen5 = by('stor-samsung-9100-pro-2tb');
  const gen4 = by('stor-wd-black-sn850x-1tb');
  const text = (b: Parameters<typeof buildWarnings>[0]) => buildWarnings(b).map((w) => `${w.message} ${w.fix}`).join(' | ');

  it('says to turn on EXPO or XMP when memory is faster than the CPU standard', () => {
    expect(text({ cpu, ram, cool: aio360 })).toMatch(/rated 6000 MT\/s, above the 5200 MT\/s.*turn on EXPO/);
    expect(text({ cpu: by('cpu-intel-core-i5-13600k'), ram, cool: aio360 })).toMatch(/turn on XMP/);
    expect(text({ cpu: by('cpu-amd-ryzen-5-5600x'), ram: ddr4_3200, cool: aio360 })).toBe('');
    expect(text({ cpu: by('cpu-intel-core-ultra-9-285k'), ram, cool: aio360 })).toBe('');
  });
  it('skips the speed warning when the memory type is wrong (that is a problem instead)', () => {
    expect(text({ mobo: atx, cpu, ram: ddr4_3600, cool: aio360 })).toBe('');
  });
  it('says H610 boards keep memory at the standard speed', () => {
    const w = buildWarnings({ mobo: h610, cpu: by('cpu-intel-core-i5-13400f'), ram: ddr4_3600, cool: aio360 });
    expect(w).toHaveLength(1);
    expect(w[0].categories).toEqual(['mobo', 'ram']);
    expect(w[0].message).toMatch(/H610 boards can't run memory faster.*3200 MT\/s/);
  });
  it('flags a PCIe 5.0 drive held back by the board or the CPU', () => {
    expect(text({ mobo: b550, stor: gen5 })).toMatch(/B550 board has no PCIe 5.0 M.2 slot/);
    expect(text({ mobo: atx, cpu: by('cpu-amd-ryzen-5-8600g'), cool: aio360, stor: gen5 })).toMatch(/PCIe 4.0 lanes only/);
    expect(text({ mobo: by('mobo-asus-rog-strix-x870e-e-gaming-wifi'), stor: gen5 })).toBe('');
    expect(text({ mobo: b550, stor: gen4 })).toBe('');
    expect(text({ mobo: b550, stor: gen4, extraStor: [gen5] })).toMatch(/PCIe 5.0 drive will run/);
  });
  it('reminds you to add a cooler', () => {
    expect(buildWarnings({ cpu }).map((w) => w.categories)).toContainEqual(['cpu', 'cool']);
    expect(text({ cpu, cool: air168 })).not.toMatch(/No CPU cooler/);
    expect(text({ mobo: atx })).toBe('');
  });
  it('has no warnings for the sensible build', () => {
    expect(buildWarnings({ case: lancool, mobo: atx, cpu: by('cpu-amd-ryzen-7-9800x3d'), cool: aio360, ram: by('ram-crucial-pro-32gb-2-16gb-ddr5-5600-cl46'), gpu: gpu320, psu: psuAtx, stor: gen4 })).toEqual([]);
  });
});

describe('NR200P vertical graphics card (riser in the box)', () => {
  const aio280 = by('cool-arctic-liquid-freezer-iii-280');
  it('shows the card vertically by default, with the included riser, and still offers the slot mount', () => {
    expect(gpuMounts(nr200p)).toEqual(['vertical', 'flat']);
    expect(effectiveGpuMount(nr200p, null)).toBe('vertical');
    expect(effectiveGpuMount(nr200p, 'flat')).toBe('flat');
    expect(nr200p.specs.gm[0].riser).toBe(1);
    expect(buildNotes({ case: nr200p, mobo: itx, gpu: gpu320 }).join(' ')).not.toMatch(/sold separately/);
  });
  it('puts a 240 mm radiator at the bottom with a vertical card, and allows the left side only with the slot mount', () => {
    expect(radiatorOptions(nr200p, aio240, null)).toEqual(['bottom']);
    expect(effectiveRadPos({ case: nr200p, cool: aio240, gpu: gpu320 })).toBe('bottom');
    expect(radiatorOptions(nr200p, aio240, 'flat')).toEqual(['left', 'bottom']);
  });
  it('says a 280 mm radiator has no place with a vertical card, and fits on the left with the slot mount', () => {
    const vert = checkCompat({ case: nr200p, mobo: itx, cool: aio280, gpu: gpu320 });
    expect(vert.map((p) => p.message).join(' ')).toMatch(/no place for a 280 mm radiator with the graphics card mounted vertically/);
    expect(checkCompat({ case: nr200p, mobo: itx, cool: aio280, gpu: gpu320, gpuMount: 'flat' }).filter((p) => /radiator/.test(p.message))).toEqual([]);
  });
});
