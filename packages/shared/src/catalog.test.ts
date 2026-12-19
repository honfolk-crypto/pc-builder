import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATEGORIES, itemColour, MAX_SLOTS, screenFaceMm, type FormFactor, type Part } from './index';

/** Checks every part in parts.json has the specs the compatibility rules rely on, in the right shape. */
const parts: Part<any>[] = JSON.parse(readFileSync(new URL('../data/parts.json', import.meta.url), 'utf8'));

const FF = ['EATX', 'ATX', 'mATX', 'ITX'];
const SOCKETS = ['AM4', 'AM5', 'LGA1700', 'LGA1851'];
const MEM = ['DDR4', 'DDR5'];
const num = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const optNum = (v: unknown, min: number, max: number) => v === undefined || num(v, min, max);
const flag = (v: unknown) => v === 0 || v === 1;
const optFlag = (v: unknown) => v === undefined || flag(v);

const HEX = /^#[0-9a-f]{6}$/i;
/** Every catalogue case says how it looks, so the 3D model can resemble it. */
/** A retro front detail: a known kind, inside a case-sized front (mm), slats running across or up and down. */
function faceOk(p: any): boolean {
  const n = (v: unknown, lo: number, hi: number) => typeof v === 'number' && v >= lo && v <= hi;
  return ['plate', 'odd', 'fdd', 'bay', 'slats', 'io', 'ctl'].includes(p.k) && n(p.u, 0, 300) && n(p.y, 0, 700) && n(p.w, 5, 300) && n(p.h, 5, 700) && (p.d === undefined || ['h', 'v'].includes(p.d));
}

function lookOk(l: any): boolean {
  if (!l || typeof l !== 'object') return false;
  const colsOk =
    Array.isArray(l.col) &&
    l.col.length > 0 &&
    l.col.every((c: unknown[]) => Array.isArray(c) && typeof c[0] === 'string' && HEX.test(String(c[1])) && (c[2] === undefined || HEX.test(String(c[2]))));
  const woodOk = l.fr !== 'wood' && !l.trim ? true : l.col.every((c: unknown[]) => c[2] !== undefined);
  // pic: which colour the part's picture shows, so the 3D view can start in it.
  const picOk = l.pic === undefined || (Number.isInteger(l.pic) && l.pic > 0 && l.pic < l.col.length);
  return (
    colsOk &&
    woodOk &&
    picOk &&
    ['mesh', 'glass', 'solid', 'wood'].includes(l.fr) &&
    Array.isArray(l.sd) && l.sd.length > 0 && l.sd.every((x: string) => ['glass', 'mesh', 'solid'].includes(x)) &&
    ['mesh', 'solid', 'glass'].includes(l.tp) &&
    (l.cn === undefined || (l.fr === 'glass' && ['pano', 'angle', 'curve'].includes(l.cn))) &&
    optFlag(l.gap) && optFlag(l.fold) && optFlag(l.trim) &&
    (l.led === undefined || ['edges', 'base'].includes(l.led)) &&
    optNum(l.base, 1, 200) &&
    optNum(l.sb, 1, 200) &&
    optFlag(l.rib) &&
    (l.face === undefined || (Array.isArray(l.face) && l.face.length > 0 && l.face.every((p: any) => faceOk(p)))) &&
    typeof l.ref === 'string' && l.ref.length > 0
  );
}

/** Returns a list of problems with one part's specs (empty if fine). */
function problems(p: Part<any>): string[] {
  const s = p.specs ?? {};
  const out: string[] = [];
  const need = (ok: boolean, what: string) => ok || out.push(what);
  switch (p.category) {
    case 'case':
      need(Array.isArray(s.ff) && s.ff.length > 0 && s.ff.every((f: string) => FF.includes(f)), 'ff');
      need(num(s.gp, 100, 600), 'gp (max GPU length)');
      need(num(s.cc, 20, 250), 'cc (max cooler height)');
      need(Array.isArray(s.psu?.t) && num(s.psu?.len, 50, 400), 'psu');
      need(Array.isArray(s.zones), 'zones');
      need(lookOk(s.look), 'look (outside appearance)');
      need(!s.look?.face || s.look.face.every((f: any) => f.u + f.w <= s.W && f.y + f.h <= s.H), 'look.face details inside the front');
      break;
    case 'mobo':
      need(FF.includes(s.ff), 'ff');
      need(SOCKETS.includes(s.sk), 'sk (socket)');
      need(MEM.includes(s.mem), 'mem');
      need([2, 4, 8].includes(s.ram), 'ram (slots)');
      need(optNum(s.m2, 0, 10), 'm2');
      need(optFlag(s.wifi), 'wifi');
      need(s.pcie === undefined || (Number.isInteger(s.pcie) && s.pcie >= 1 && s.pcie <= MAX_SLOTS[s.ff as FormFactor]), 'pcie (slot position)');
      need(optNum(s.sd, 60, 160), 'sd (socket to slot distance)');
      need(s.chipset === undefined || /^[ABHXZ]\d{3}[ES]?$/.test(s.chipset), 'chipset');
      break;
    case 'cpu':
      need(SOCKETS.includes(s.sk), 'sk (socket)');
      need(num(s.tdp, 20, 400), 'tdp');
      need(optNum(s.cores, 1, 64) && optNum(s.threads, 1, 128), 'cores/threads');
      need(s.threads === undefined || s.cores === undefined || s.threads >= s.cores, 'threads >= cores');
      need(optNum(s.base, 0.5, 7) && optNum(s.boost, 0.5, 7), 'clocks');
      need(s.base === undefined || s.boost === undefined || s.boost >= s.base, 'boost >= base');
      need(optFlag(s.igpu), 'igpu');
      break;
    case 'cool':
      need(p.type === 'Air' || p.type === 'AIO', 'type Air/AIO');
      need(p.type === 'Air' ? num(s.h, 20, 200) : [120, 140, 240, 280, 360, 420].includes(s.r), 'h or r');
      need(optNum(s.rc, 20, 100) && (s.rc === undefined || p.type === 'Air'), 'rc (memory clearance, air coolers only)');
      need(optNum(s.tdp, 30, 400), 'tdp');
      need(optNum(s.t, 10, 80) && optNum(s.ft, 10, 40), 't / ft (radiator and fan thickness)');
      need(s.sk === undefined || (Array.isArray(s.sk) && s.sk.length > 0 && s.sk.every((k: string) => SOCKETS.includes(k))), 'sk (sockets)');
      need(s.fin === undefined || (p.type === 'AIO' && s.fin === 'white'), 'fin (white AIO)');
      need(
        s.lcd === undefined ||
          (p.type === 'AIO' && ['round', 'square', 'rect'].includes(s.lcd.sh) && num(s.lcd.in, 1, 7) && Array.isArray(s.lcd.px) && s.lcd.px.length === 2 && s.lcd.px.every((n: number) => Number.isInteger(n) && n >= 64 && n <= 2500) && (s.lcd.sh !== 'rect' || s.lcd.px[0] !== s.lcd.px[1]) && [undefined, 1].includes(s.lcd.curve) && [undefined, 2].includes(s.lcd.n) && !(s.lcd.curve && s.lcd.sh !== 'rect')),
        'lcd (pump screen, AIOs only)',
      );
      // A head with its screen on a stand or bracket (Thermalright Trofeo Vision) can be up to 190 mm wide.
      need(s.pump === undefined || (p.type === 'AIO' && ['round', 'square'].includes(s.pump.sh) && num(s.pump.w, 40, 190) && optNum(s.pump.d, 40, 120) && optNum(s.pump.h, 25, 110) && [undefined, 1].includes(s.pump.est)), 'pump (block, AIOs only)');
      if (s.lcd && s.pump) {
        const [w, h] = screenFaceMm(s.lcd);
        need(w <= s.pump.w && h <= (s.pump.d ?? s.pump.w), 'lcd fits on the pump');
      }
      break;
    case 'ram':
      need(MEM.includes(s.mem), 'mem');
      need(num(s.gb, 4, 512) && num(s.k, 1, 8) && s.gb % s.k === 0, 'gb / k');
      need(flag(s.rgb), 'rgb');
      need(typeof s.c === 'string' && /^#[0-9a-f]{6}$/i.test(s.c), 'c (colour)');
      need(optNum(s.speed, 1600, 12000) && optNum(s.cas, 10, 60), 'speed / cas');
      need(optNum(s.ht, 25, 80), 'ht (height)');
      break;
    case 'gpu':
      need(num(s.l, 100, 400), 'l (length)');
      need(num(s.tdp, 20, 700), 'tdp');
      need(typeof s.c === 'string', 'c (colour)');
      need(optNum(s.vram, 2, 64) && optNum(s.psu, 300, 2000), 'vram / psu');
      need(s.psu === undefined || s.psu >= s.tdp, 'psu >= tdp');
      need(optNum(s.th, 15, 120) && optNum(s.h, 60, 200), 'th / h (thickness, height)');
      break;
    case 'stor':
      need(typeof s.cap === 'string' && /^\d+(\.\d+)?(GB|TB)$/.test(s.cap), 'cap');
      need(flag(s.m), 'm');
      need(s.if === undefined || ['SATA', 'PCIe 3.0', 'PCIe 4.0', 'PCIe 5.0'].includes(s.if), 'if');
      need(!s.m || s.if !== 'SATA', 'NVMe drive with SATA interface');
      break;
    case 'fan':
      need(Number.isInteger(s.size) && num(s.size, 40, 250), 'size');
      need(Number.isInteger(s.n) && num(s.n, 1, 10), 'n (fans in box)');
      need(s.t === undefined || num(s.t, 10, 40), 't');
      need(s.rpm === undefined || num(s.rpm, 100, 6000), 'rpm');
      need(s.cfm === undefined || num(s.cfm, 1, 300), 'cfm');
      need(s.led === undefined || ['ARGB', 'RGB'].includes(s.led), 'led');
      need(s.rev === undefined || s.rev === 1, 'rev (reverse blade)');
      need(s.col === undefined || (Array.isArray(s.col) && s.col.length > 0 && s.col.every((c: string) => ['Black', 'White', 'Red', 'Grey'].includes(c))), 'col (frame colours)');
      need(!!s.rev === /reverse/i.test(p.name), 'rev matches "Reverse" in the name');
      break;
    case 'os':
      need(['Windows', 'Linux'].includes(s.fam), 'fam');
      need(typeof s.ed === 'string' && s.ed.length > 0, 'ed (edition)');
      need(s.media === undefined || (Array.isArray(s.media) && s.media.every((m: unknown) => typeof m === 'string')), 'media');
      break;
    case 'mon':
      need(num(s.in, 10, 100), 'in (size)');
      need(Array.isArray(s.res) && s.res.length === 2 && num(s.res[0], 320, 16000) && num(s.res[1], 200, 9000), 'res');
      need(num(s.hz, 24, 1000), 'hz');
      need(['IPS', 'VA', 'TN', 'OLED', 'Mini-LED'].includes(s.panel), 'panel');
      need(optFlag(s.curve), 'curve');
      break;
    case 'psu':
      need(['ATX', 'SFX', 'SFX-L'].includes(s.ff), 'ff');
      need(num(s.w, 200, 2000), 'w');
      need(num(s.len, 50, 250), 'len');
      need(s.eff === undefined || ['White', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Titanium'].includes(s.eff), 'eff');
      need(s.mod === undefined || ['Full', 'Semi', 'None'].includes(s.mod), 'mod');
      break;
  }
  return out;
}

describe('parts.json', () => {
  it('has unique slugs that match the category and name format', () => {
    const seen = new Set<string>();
    const bad: string[] = [];
    for (const p of parts) {
      if (seen.has(p.slug)) bad.push(`duplicate ${p.slug}`);
      seen.add(p.slug);
      if (!/^[a-z0-9-]{1,120}$/.test(p.slug) || !p.slug.startsWith(p.category + '-')) bad.push(`bad slug ${p.slug}`);
    }
    expect(bad).toEqual([]);
  });

  it('lists each product once: no two parts share a name, a maker part number, or the same specs under a colour/RGB/OC variant name', () => {
    // Variants that differ only in lighting or a factory overclock are one listing, with the others named in its notes
    // ("Also sold as ..."). Colours are sold as separate products, so the colour items in COLOUR_ITEMS are told apart
    // by their colour.
    const VARIANT = /(?<![\w.-])(?:chromax\.black(?:\.swap)?|ultra black|ultra white|black|white|snow|ice|a-rgb|argb|rgb|oc)(?![\w.-])/gi;
    const IGNORE = new Set(['src', 'notes', 'look', 'img', 'c', 'inc', 'col']);
    const baseName = (n: string) => n.replace(VARIANT, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    const specKey = (p: Part<any>) => JSON.stringify(Object.keys(p.specs).filter((k) => !IGNORE.has(k)).sort().map((k) => [k, p.specs[k]]));
    const bad: string[] = [];
    const seen = new Map<string, string>();
    const note = (key: string, slug: string, why: string) => {
      const other = seen.get(key);
      if (other) bad.push(`${slug} and ${other}: ${why}`);
      else seen.set(key, slug);
    };
    for (const p of parts) {
      const brand = p.brand.toLowerCase();
      note(`name|${p.category}|${brand}|${p.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`, p.slug, 'same name');
      // An mpn may list several codes separated by commas (colour versions, maker code + store model name).
      for (const code of new Set((p.mpn ?? '').split(',').map((c) => c.toLowerCase().replace(/[^a-z0-9]/g, '')).filter(Boolean))) {
        note(`mpn|${code}`, p.slug, 'same maker part number');
      }
      note(`variant|${p.category}|${brand}|${baseName(p.name)}|${specKey(p)}|${itemColour(p.slug) ?? ''}`, p.slug, 'same specs, name differs only by colour/RGB/OC');
    }
    expect(bad).toEqual([]);
  });

  it('has sizes that fit together physically', () => {
    const bad: string[] = [];
    const chk = (ok: boolean, p: Part<any>, why: string) => ok || bad.push(`${p.slug}: ${why}`);
    for (const p of parts) {
      const s = p.specs;
      if (p.category === 'case') {
        chk(s.gp <= s.D, p, `longest card ${s.gp} mm is longer than the case (${s.D} mm deep)`);
        chk(s.cc <= s.W - 15, p, `cooler height ${s.cc} mm leaves no room for the board in a ${s.W} mm wide case`);
        chk(s.psu.len <= s.D, p, 'PSU length exceeds case depth');
        chk(s.bd.y + 170 < s.H, p, 'the board would not fit under the top panel');
      }
      if (p.category === 'gpu' && s.th !== undefined && s.h !== undefined) chk(s.th < s.h && s.h < s.l, p, `thickness ${s.th} / height ${s.h} / length ${s.l} out of order (check the axes)`);
      if (p.category === 'psu') chk(s.ff === 'SFX' ? s.len <= 130 : s.len >= 120, p, `${s.ff} power supply ${s.len} mm long`);
      if (p.category === 'cool' && p.type === 'Air') chk(s.h === undefined || s.h >= 30, p, 'air cooler shorter than 30 mm');
    }
    expect(bad).toEqual([]);
  });

  it('gives every graphics card a fan count, and only known lighting', () => {
    const bad = parts
      .filter((p) => p.category === 'gpu')
      .filter((p) => !num(p.specs.fans, 1, 4) || ![undefined, 'rgb', 'white'].includes(p.specs.led) || ![undefined, 1].includes(p.specs.fe) || !HEX.test(p.specs.c))
      .map((p) => p.slug);
    expect(bad).toEqual([]);
  });

  it('gives motherboards only board and heatsink colours the 3D view can draw', () => {
    const bad = parts
      .filter((p) => p.category === 'mobo' && p.specs.look !== undefined)
      .filter((p) => !['black', 'white'].includes(p.specs.look.pcb) || !['black', 'grey', 'silver', 'white'].includes(p.specs.look.hs))
      .map((p) => p.slug);
    expect(bad).toEqual([]);
  });

  it('gives air coolers a look the 3D view can draw', () => {
    const bad = parts
      .filter((p) => p.category === 'cool' && p.specs.air !== undefined)
      .filter((p) => {
        const a = p.specs.air;
        return (
          p.type !== 'Air' ||
          ![1, 2, 'down'].includes(a.tw) ||
          !Array.isArray(a.fans) ||
          a.fans.length < 1 ||
          a.fans.length > (a.tw === 'down' ? 1 : 2) ||
          !a.fans.every((f: unknown) => [92, 120, 130, 135, 140].includes(f as number)) ||
          !['alu', 'alu-black', 'black', 'white'].includes(a.col) ||
          !['noctua', 'black', 'white', 'grey', 'argb'].includes(a.fc) ||
          !optFlag(a.scr)
        );
      })
      .map((p) => p.slug);
    expect(bad).toEqual([]);
  });

  it('only uses known categories and has a name and brand for every part', () => {
    const cats = CATEGORIES.map((c) => c.key as string);
    const bad = parts.filter((p) => !cats.includes(p.category) || !p.name?.trim() || !p.brand?.trim()).map((p) => p.slug);
    expect(bad).toEqual([]);
  });

  it('gives every part the specs the compatibility checks need', () => {
    const bad = parts.map((p) => [p.slug, problems(p)] as const).filter(([, x]) => x.length).map(([slug, x]) => `${slug}: ${x.join(', ')}`);
    expect(bad).toEqual([]);
  });

  it('has a motherboard for every CPU socket and memory type in the catalogue', () => {
    const boards = parts.filter((p) => p.category === 'mobo');
    const lonely = parts
      .filter((p) => p.category === 'cpu' || p.category === 'ram')
      .filter((p) => !boards.some((b) => (p.category === 'cpu' ? b.specs.sk === p.specs.sk : b.specs.mem === p.specs.mem)))
      .map((p) => p.slug);
    expect(lonely).toEqual([]);
  });
});
