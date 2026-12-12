import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Part } from '@pcbuilder/shared';
import { loadDotEnv } from './env';

/**
 * Fetch product pictures from Open Icecat (https://icecat.biz), a free catalogue of maker-approved product data.
 * Needs a free Icecat account. Parts are looked up by brand + maker part number (mpn) or by barcode (gtin), so a part
 * without either is skipped. Pictures are downloaded into apps/web/public/parts/ (Icecat asks users not to rely on
 * its links) and parts.json is updated to point at them. See docs/PICTURES.md.
 */

export const PARTS_JSON = fileURLToPath(new URL('../../../packages/shared/data/parts.json', import.meta.url));
export const PICTURE_DIR = fileURLToPath(new URL('../../web/public/parts/', import.meta.url));
const ICECAT_API = 'https://live-origin.icecat.biz/api';
const MAX_BYTES = 5 * 1024 * 1024;

/** Where our brand names differ from Icecat's. */
const ICECAT_BRAND: Record<string, string> = { WD: 'Western Digital', 'be quiet!': 'be quiet!' };

export interface HttpResponse {
  ok: boolean;
  status: number;
  contentType: string | null;
  json(): Promise<unknown>;
  bytes(): Promise<Uint8Array>;
}
export type Fetcher = (url: string, headers?: Record<string, string>) => Promise<HttpResponse>;

export const realFetch: Fetcher = async (url, headers = {}) => {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
  return {
    ok: res.ok,
    status: res.status,
    contentType: res.headers.get('content-type'),
    json: () => res.json(),
    bytes: async () => new Uint8Array(await res.arrayBuffer()),
  };
};

export function icecatUrl(part: Pick<Part, 'brand' | 'mpn' | 'gtin'>, user: string, lang = 'EN'): string | null {
  const q = new URLSearchParams({ lang, shopname: user });
  if (part.mpn) {
    q.set('Brand', ICECAT_BRAND[part.brand] ?? part.brand);
    q.set('ProductCode', part.mpn.split(',')[0]!.trim()); // the first code when several are listed
    if (part.gtin) q.set('GTIN', part.gtin);
  } else if (part.gtin) {
    q.set('GTIN', part.gtin);
  } else {
    return null;
  }
  return `${ICECAT_API}?${q}`;
}

/** The best picture link in an Icecat product response, or null. */
export function pickImage(body: unknown): string | null {
  const data = (body as { data?: { Image?: Record<string, unknown>; Gallery?: Record<string, unknown>[] } })?.data;
  if (!data) return null;
  const main = data.Gallery?.find((g) => g.IsMain === 'Y') ?? data.Image ?? data.Gallery?.[0];
  for (const key of ['Pic500x500', 'HighPic', 'Pic', 'LowPic']) {
    const v = main?.[key];
    if (typeof v === 'string' && /^https?:\/\//.test(v)) return v.replace(/^http:/, 'https:');
  }
  return null;
}

export const extFor = (url: string, contentType: string | null) => {
  const fromType = contentType?.match(/image\/(jpeg|jpg|png|webp)/)?.[1];
  if (fromType) return fromType === 'jpeg' ? 'jpg' : fromType;
  const fromUrl = url.toLowerCase().match(/\.(jpe?g|png|webp)(\?|$)/)?.[1];
  return fromUrl === 'jpeg' ? 'jpg' : (fromUrl ?? 'jpg');
};

export interface PictureResult {
  found: string[];
  notFound: { slug: string; reason: string }[];
  noCode: string[];
  skipped: number;
}

/**
 * Look up and download pictures. Changes the image field of the parts it finds pictures for.
 * Parts that already have a picture are skipped unless force is set.
 */
export async function fetchPictures(
  parts: Part[],
  opts: {
    user: string;
    fetcher?: Fetcher;
    /** Write the file; may return a different file name (for example after converting it to WebP). */
    save: (file: string, bytes: Uint8Array) => unknown;
    force?: boolean;
    only?: string[];
    log?: (msg: string) => void;
    pauseMs?: number;
    /** Sub-folder of /parts/ to save into, ending in a slash, such as 'icecat/'. */
    folder?: string;
  },
): Promise<PictureResult> {
  const { user, fetcher = realFetch, save, force = false, only, log = () => {}, pauseMs = 250, folder = '' } = opts;
  const result: PictureResult = { found: [], notFound: [], noCode: [], skipped: 0 };
  for (const part of parts) {
    if (only?.length && !only.includes(part.slug)) continue;
    if (part.image && !force) {
      result.skipped++;
      continue;
    }
    const url = icecatUrl(part, user);
    if (!url) {
      result.noCode.push(part.slug);
      continue;
    }
    try {
      const res = await fetcher(url);
      const body = (await res.json().catch(() => null)) as { Message?: string; msg?: string } | null;
      const pic = res.ok ? pickImage(body) : null;
      if (!pic) {
        const reason = body?.Message ?? (res.ok ? 'no picture in Icecat' : `Icecat answered ${res.status}`);
        result.notFound.push({ slug: part.slug, reason });
        log(`  ✗ ${part.slug}: ${reason}`);
        continue;
      }
      const img = await fetcher(pic);
      if (!img.ok || !img.contentType?.startsWith('image/')) throw new Error(`picture download failed (${img.status})`);
      const bytes = await img.bytes();
      if (bytes.length > MAX_BYTES) throw new Error('picture is larger than 5 MB');
      const file = `${folder}${part.slug}.${extFor(pic, img.contentType)}`;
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
    if (pauseMs) await new Promise((r) => setTimeout(r, pauseMs));
  }
  return result;
}

/**
 * npm run images -- --user <icecat-username>      fetch pictures for parts that have none
 * npm run images -- --user <name> --force         fetch again, replacing existing pictures
 * npm run images -- --user <name> <part-id> ...   only these parts
 * The user name can also be set as ICECAT_USERNAME in .env.
 */
/**
 * Save a picture under apps/web/public/parts/. When the optional `sharp` package is installed (the picture workflow
 * installs it), pictures are shrunk to at most 600 px and saved as WebP so the site stays light. Returns the file name.
 */
export async function savePicture(file: string, bytes: Uint8Array): Promise<string> {
  type Sharp = (b: Uint8Array) => { resize(o: object): { webp(o: object): { toBuffer(): Promise<Buffer> } } };
  let sharp: Sharp | null = null;
  try {
    const name = 'sharp';
    sharp = ((await import(name)) as { default: Sharp }).default;
  } catch {
    /* sharp isn't installed: keep the picture as it came */
  }
  if (sharp) {
    try {
      const out = await sharp(bytes).resize({ width: 600, height: 600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
      const webp = file.replace(/\.[a-z]+$/, '.webp');
      writeFileSync(PICTURE_DIR + webp, out);
      return webp;
    } catch {
      /* not a picture sharp understands: keep the original */
    }
  }
  writeFileSync(PICTURE_DIR + file, bytes);
  return file;
}

async function main() {
  loadDotEnv();
  const args = process.argv.slice(2);
  const userAt = args.indexOf('--user');
  const user = (userAt >= 0 ? args[userAt + 1] : undefined) ?? process.env.ICECAT_USERNAME;
  if (!user) {
    console.error('Add your free Icecat user name: npm run images -- --user YOUR_NAME (see docs/PICTURES.md)');
    process.exitCode = 1;
    return;
  }
  const only = args.filter((a, i) => !a.startsWith('--') && i !== userAt + 1);
  const parts = JSON.parse(readFileSync(PARTS_JSON, 'utf8')) as Part[];
  mkdirSync(PICTURE_DIR + 'icecat/', { recursive: true });
  console.log('Looking up pictures on Open Icecat…');
  const r = await fetchPictures(parts, {
    user,
    force: args.includes('--force'),
    only,
    log: console.log,
    folder: 'icecat/',
    save: savePicture,
  });
  if (r.found.length) writeFileSync(PARTS_JSON, JSON.stringify(parts, null, 1) + '\n');
  console.log(`\nFound ${r.found.length} picture(s). Not found: ${r.notFound.length}. Already had one: ${r.skipped}.`);
  if (r.noCode.length) {
    console.log(`${r.noCode.length} part(s) have no maker part number ("mpn") or barcode ("gtin") in parts.json, so they can't be looked up yet.`);
  }
  if (r.found.length) console.log('Restart the site to see them.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
