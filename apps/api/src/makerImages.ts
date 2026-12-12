import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Part } from '@pcbuilder/shared';
import { PARTS_JSON, PICTURE_DIR, extFor, savePicture, type Fetcher, type HttpResponse } from './images';

/**
 * Second source of part pictures: the product picture the maker puts on its own product page (the page in a part's
 * makerUrl), read from the page's share-preview tags (og:image / twitter:image) or its product data (JSON-LD).
 * These are the maker's own marketing pictures, but they don't come with an explicit licence like Open Icecat's, so
 * they are saved apart, under /parts/maker/, and credited on the part page. See docs/PICTURES.md.
 */

const MAX_BYTES = 8 * 1024 * 1024;
/** Says honestly what is asking. Sites that refuse it, or whose robots.txt says no, are skipped, never worked around. */
const AGENT = 'PickMeMatePictures/1.0 (private PC part catalogue; fetches one product picture per part)';
const HEADERS = { 'user-agent': AGENT, accept: 'text/html,image/webp,image/*,*/*;q=0.8', 'accept-language': 'en-AU,en;q=0.9' };

const pageFetch = async (url: string, headers: Record<string, string> = {}): Promise<HttpResponse & { text(): Promise<string> }> => {
  const res = await fetch(url, { headers: { ...HEADERS, ...headers }, redirect: 'follow', signal: AbortSignal.timeout(30_000) });
  return {
    ok: res.ok,
    status: res.status,
    contentType: res.headers.get('content-type'),
    json: () => res.json(),
    text: () => res.text(),
    bytes: async () => new Uint8Array(await res.arrayBuffer()),
  };
};

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&#x2F;/gi, '/').replace(/&#47;/g, '/').replace(/&quot;/g, '"').trim();

/** Pictures that are logos or placeholders rather than the product. */
const looksLikeLogo = (url: string) => /(logo|favicon|placeholder|default[-_]?share|og[-_]?default|social[-_]?share|sprite|icon)/i.test(url);

/** The product picture a maker page advertises, as an absolute https URL, or null. */
export function pickPagePicture(html: string, pageUrl: string): string | null {
  const found: string[] = [];
  const metaRe = /<meta\b[^>]*>/gi;
  for (const tag of html.match(metaRe) ?? []) {
    const key = tag.match(/\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const content = tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!content) continue;
    if (key === 'og:image' || key === 'og:image:secure_url' || key === 'og:image:url') found.unshift(content);
    else if (key === 'twitter:image' || key === 'twitter:image:src' || key === 'image') found.push(content);
  }
  // JSON-LD product data: {"@type":"Product","image":"..."} or ["..."] or {"url":"..."}
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (v: unknown): void => {
        if (Array.isArray(v)) return v.forEach(walk);
        if (!v || typeof v !== 'object') return;
        const o = v as Record<string, unknown>;
        const type = String(o['@type'] ?? '');
        if (/Product/i.test(type)) {
          const img = o.image;
          const first = Array.isArray(img) ? img[0] : img;
          const url = typeof first === 'string' ? first : (first as { url?: string } | undefined)?.url;
          if (url) found.push(url);
        }
        if (o['@graph']) walk(o['@graph']);
      };
      walk(JSON.parse(m[1]!));
    } catch {
      /* broken JSON-LD: ignore */
    }
  }
  const linkSrc = html.match(/<link\b[^>]*rel\s*=\s*["']image_src["'][^>]*href\s*=\s*["']([^"']+)["']/i)?.[1];
  if (linkSrc) found.push(linkSrc);

  for (const raw of found) {
    try {
      const url = new URL(decode(raw), pageUrl);
      if (url.protocol === 'http:') url.protocol = 'https:';
      if (url.protocol !== 'https:' || looksLikeLogo(url.pathname)) continue;
      if (/\.svg(\?|$)/i.test(url.pathname)) continue;
      return url.toString();
    } catch {
      /* not a URL */
    }
  }
  return null;
}

/**
 * Whether robots.txt lets any robot (or ours) fetch this path. Reads only the `User-agent: *` group and the simple
 * prefix `Disallow:` / `Allow:` rules; the longest matching rule wins. No robots.txt means allowed.
 */
export function robotsAllow(robots: string, path: string): boolean {
  let applies = false;
  let inAgents = false;
  const rules: { allow: boolean; prefix: string }[] = [];
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const val = m[2]!.trim();
    if (key === 'user-agent') {
      if (!inAgents) applies = false;
      inAgents = true;
      if (val === '*' || /pickmemate/i.test(val)) applies = true;
      continue;
    }
    inAgents = false;
    if (applies && (key === 'disallow' || key === 'allow') && val) rules.push({ allow: key === 'allow', prefix: val.replace(/\*$/, '') });
  }
  const hit = rules.filter((r) => !r.prefix.includes('*') && path.startsWith(r.prefix)).sort((a, b) => b.prefix.length - a.prefix.length)[0];
  return hit ? hit.allow : true;
}

/**
 * Parts whose maker pages only advertise a logo, a badge or a lifestyle shot rather than the product (checked by eye
 * after the first run). Skipped so a new run doesn't bring those pictures back.
 */
export const SKIP_MAKER_PICTURE = [/^cpu-intel-/, /^gpu-intel-arc-/, /^case-fractal-/, /^case-antec-/, /^case-thermaltake-/, /^mon-aoc-/];

export interface MakerResult {
  found: string[];
  notFound: { slug: string; reason: string }[];
  skipped: number;
}

export async function fetchMakerPictures(
  parts: Part[],
  opts: {
    fetcher?: (url: string, headers?: Record<string, string>) => Promise<HttpResponse & { text(): Promise<string> }>;
    save: (file: string, bytes: Uint8Array) => unknown;
    force?: boolean;
    only?: string[];
    log?: (msg: string) => void;
    pauseMs?: number;
  },
): Promise<MakerResult> {
  const { fetcher = pageFetch, save, force = false, only, log = () => {}, pauseMs = 600 } = opts;
  const result: MakerResult = { found: [], notFound: [], skipped: 0 };
  // Several parts often share one maker page (sizes, colours): fetch each page once.
  const pageCache = new Map<string, string | null>();
  const robotsCache = new Map<string, string>();
  const allowed = async (url: string) => {
    const u = new URL(url);
    let robots = robotsCache.get(u.origin);
    if (robots === undefined) {
      const res = await fetcher(`${u.origin}/robots.txt`).catch(() => null);
      robots = res?.ok ? await res.text() : '';
      robotsCache.set(u.origin, robots);
    }
    return robotsAllow(robots, u.pathname);
  };
  for (const part of parts) {
    if (only?.length && !only.includes(part.slug)) continue;
    if ((part.image && !force) || !part.makerUrl || SKIP_MAKER_PICTURE.some((re) => re.test(part.slug))) {
      result.skipped++;
      continue;
    }
    try {
      let pic = pageCache.get(part.makerUrl);
      if (pic === undefined) {
        if (!(await allowed(part.makerUrl))) throw new Error("the maker's robots.txt asks robots not to read this page");
        const res = await fetcher(part.makerUrl);
        if (!res.ok) throw new Error(`maker page answered ${res.status}`);
        pic = pickPagePicture(await res.text(), part.makerUrl);
        pageCache.set(part.makerUrl, pic);
        if (pauseMs) await new Promise((r) => setTimeout(r, pauseMs));
      }
      if (!pic) throw new Error('no product picture on the maker page');
      if (!(await allowed(pic))) throw new Error("the maker's robots.txt asks robots not to fetch this picture");
      const img = await (fetcher as Fetcher)(pic, { referer: part.makerUrl });
      const isPic = img.contentType?.startsWith('image/') || (img.contentType?.startsWith('application/octet-stream') && /\.(jpe?g|png|webp)(\?|$)/i.test(pic));
      if (!img.ok || !isPic || img.contentType?.includes('svg')) throw new Error(`picture download failed (${img.status} ${img.contentType ?? ''})`);
      const bytes = await img.bytes();
      if (bytes.length > MAX_BYTES) throw new Error('picture is larger than 8 MB');
      if (bytes.length < 2000) throw new Error('picture is too small to be a product photo');
      const file = `maker/${part.slug}.${extFor(pic, img.contentType)}`;
      const back = await save(file, bytes);
      const saved = typeof back === 'string' ? back : file;
      part.image = `/parts/${saved}`;
      result.found.push(part.slug);
      log(`  ✓ ${part.slug}`);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      result.notFound.push({ slug: part.slug, reason });
      log(`  ✗ ${part.slug}: ${reason}`);
    }
  }
  return result;
}

/**
 * npm run images:maker                   pictures from makers' product pages, for parts that still have none
 * npm run images:maker -- <part-id> ...  only these parts
 * npm run images:maker -- --force        replace pictures that came from maker pages before
 */
async function main() {
  const args = process.argv.slice(2);
  const only = args.filter((a) => !a.startsWith('--'));
  const force = args.includes('--force');
  const parts = JSON.parse(readFileSync(PARTS_JSON, 'utf8')) as Part[];
  mkdirSync(PICTURE_DIR + 'maker/', { recursive: true });
  // --force only replaces maker pictures, never Open Icecat ones.
  const targets = force ? parts.filter((p) => !p.image || p.image.startsWith('/parts/maker/')) : parts;
  console.log("Looking up pictures on makers' product pages…");
  const r = await fetchMakerPictures(targets, { force, only, log: console.log, save: savePicture });
  if (r.found.length) writeFileSync(PARTS_JSON, JSON.stringify(parts, null, 1) + '\n');
  console.log(`\nFound ${r.found.length} picture(s). Not found: ${r.notFound.length}. Skipped (has one or no maker page): ${r.skipped}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
