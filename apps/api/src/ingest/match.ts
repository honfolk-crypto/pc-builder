/**
 * Matching retailer products to catalogue parts by maker part number (MPN).
 *
 * A part's `mpn` may hold several codes separated by commas, for example the black and white versions of a case,
 * or a maker code plus the model name that Australian stores often put in their MPN column:
 *   "FD-C-NOR1C-01, FD-C-NOR1C-02"   or   "911-7D75-001, MAG B650 TOMAHAWK WIFI"
 *
 * Codes are compared without case, spaces, dashes, dots or underscores, so "CP-9020293-AU", "cp 9020293 au" and
 * "CP9020293AU" are the same. A code that only differs by a region ending (-NA, -AU, -EU, -WW ...) also matches,
 * as long as just one part has that code, because makers sell the same product under regional part numbers.
 */

/** Split a part's mpn field into its codes. */
export const splitMpns = (mpn: string | null | undefined): string[] =>
  (mpn ?? '').split(',').map((s) => s.trim()).filter(Boolean);

/** Compare form of a code: lower case, letters, digits and slashes only (slashes matter: KF432C16BBK2/16 vs /32). */
export const normMpn = (s: string) => s.toLowerCase().replace(/[^a-z0-9/]/g, '');

const REGION = /[-_ ](na|au|anz|ap|apac|eu|uk|us|ww|gl|row|cn|jp|int)$/i;

/** The code without a trailing regional ending, or null when it has none. */
export function regionStem(code: string): string | null {
  const t = code.trim();
  return REGION.test(t) ? normMpn(t.replace(REGION, '')) : null;
}

/** A code that is safe to look for inside a product title: one word, letters and digits, 6+ characters. */
const titleSafe = (code: string) => !/\s/.test(code.trim()) && normMpn(code).length >= 6 && /\d/.test(code) && /[a-z]/i.test(code);

export interface MpnIndex {
  /** Find the part for a feed row from its MPN and, when that fails, from a part number written in its title. */
  find(mpn: string | null, title?: string | null): number | undefined;
}

export function buildMpnIndex(parts: { id: number; mpn: string | null }[]): MpnIndex {
  const exact = new Map<string, number>();
  const stems = new Map<string, number | null>(); // null = more than one part, so not safe to use
  const inTitle: { code: RegExp; id: number; len: number }[] = [];

  const addStem = (key: string, id: number) => {
    const cur = stems.get(key);
    stems.set(key, cur === undefined || cur === id ? id : null);
  };

  for (const p of parts) {
    for (const code of splitMpns(p.mpn)) {
      const n = normMpn(code);
      if (!n) continue;
      if (!exact.has(n)) exact.set(n, p.id);
      addStem(regionStem(code) ?? n, p.id);
      if (titleSafe(code)) {
        // Match the code as a whole word in the title, allowing the title to space or dash it differently.
        const body = code.trim().replace(REGION, '').replace(/[-_. ]+/g, '').split('').map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[-_. ]?');
        inTitle.push({ code: new RegExp(`(^|[^a-z0-9])${body}([-_ ](na|au|anz|ap|apac|eu|uk|us|ww|gl|row|cn|jp|int))?($|[^a-z0-9/])`, 'i'), id: p.id, len: n.length });
      }
    }
  }
  inTitle.sort((a, b) => b.len - a.len); // longest code first, so "CP-9020293" never beats "CP-9020293X"

  const byCode = (code: string): number | undefined => {
    const n = normMpn(code);
    const hit = exact.get(n);
    if (hit != null) return hit;
    const stem = stems.get(regionStem(code) ?? n);
    return stem ?? undefined;
  };

  return {
    find(mpn, title) {
      if (mpn) {
        for (const code of splitMpns(mpn)) {
          const id = byCode(code);
          if (id != null) return id;
        }
      }
      if (title) {
        const ids = new Set(inTitle.filter((t) => t.code.test(title)).map((t) => t.id));
        if (ids.size === 1) return [...ids][0];
      }
      return undefined;
    },
  };
}
