import { describe, expect, it } from 'vitest';
import { buildMpnIndex, normMpn, regionStem, splitMpns } from '../src/ingest/match';

describe('MPN matching', () => {
  const idx = buildMpnIndex([
    { id: 1, mpn: 'CP-9020293-NA' }, // Corsair RM850e, US code in the catalogue
    { id: 2, mpn: 'FD-C-NOR1C-01, FD-C-NOR1C-02' }, // two colours
    { id: 3, mpn: 'KF432C16BBK2/16' },
    { id: 4, mpn: 'KF432C16BBK2/32' },
    { id: 5, mpn: 'B650 AORUS ELITE AX' },
    { id: 6, mpn: 'BX8071514600K' },
    { id: 7, mpn: 'BX8071514600KF' },
    { id: 8, mpn: 'XX-1000-NA' },
    { id: 9, mpn: 'XX-1000-EU' }, // two parts share the stem, so a third region must not guess
  ]);

  it('splits and normalises codes', () => {
    expect(splitMpns(' A-1 , B 2 ,')).toEqual(['A-1', 'B 2']);
    expect(normMpn('CP-9020293_AU')).toBe('cp9020293au');
    expect(regionStem('CP-9020293-AU')).toBe('cp9020293');
    expect(regionStem('BX8071514600K')).toBeNull();
  });

  it('ignores case, spaces and dashes', () => {
    expect(idx.find('cp 9020293 na')).toBe(1);
    expect(idx.find('b650 aorus elite ax')).toBe(5);
    expect(idx.find('B650-AORUS-ELITE-AX')).toBe(5);
  });

  it('matches any of a part’s codes and keeps slashes meaningful', () => {
    expect(idx.find('FD-C-NOR1C-02')).toBe(2);
    expect(idx.find('KF432C16BBK2/32')).toBe(4);
    expect(idx.find('KF432C16BBK2/64')).toBeUndefined();
  });

  it('matches a regional version of the same code only when that is unambiguous', () => {
    expect(idx.find('CP-9020293-AU')).toBe(1);
    expect(idx.find('XX-1000-AU')).toBeUndefined();
    expect(idx.find('XX-1000-EU')).toBe(9);
  });

  it('finds a part number written in the title when the feed has no MPN', () => {
    expect(idx.find(null, 'Intel Core i5-14600K CPU (BX8071514600K)')).toBe(6);
    expect(idx.find(null, 'Intel Core i5 14600KF Boxed BX8071514600KF')).toBe(7);
    expect(idx.find(null, 'Corsair RM850e 850W Gold PSU CP-9020293-AU')).toBe(1);
    // Names with spaces are never looked for in titles: "AORUS ELITE AX ICE" is a different board.
    expect(idx.find(null, 'Gigabyte B650 AORUS ELITE AX ICE')).toBeUndefined();
    expect(idx.find(null, 'Some unrelated product 14600')).toBeUndefined();
  });
});
