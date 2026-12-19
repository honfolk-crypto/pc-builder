// Product pictures picked by hand from the makers' own sites, for cases, coolers and fans the automatic maker-page
// lookup (npm run images:maker) couldn't do: pages that refuse robots, show no share picture, or one page for every
// colour. Each pick is the maker's own photo of that exact item in that colour (see docs/PICTURES.md).
// Run on GitHub by writing "maker-picks.mjs apply" into request.txt.
//   apply   reads maker-picks.json ({ "<part slug>": { "url": "<maker image>", "page": "<maker page it is on>" } }),
//           saves each picture under apps/web/public/parts/maker/<slug>.webp (600 px) and sets the part's image.
//           Parts that already have a picture are left alone unless their slug is listed in "replace".
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const here = fileURLToPath(new URL('./', import.meta.url));
const UA = 'PickMeMatePictures/1.0 (private PC part catalogue; fetches one product picture per part)';
const MAKER_HOSTS = /(^|\.)(lian-li\.com|tryx\.com|thermalright\.com|thermaltake(usa)?\.com(\.au)?|thermaltake\.com|noctua\.at|fractal-design\.com|corsair\.com|nzxt\.com|bequiet\.com|arctic\.de|hyte\.com|phanteks\.com|antec\.com|asus\.com|coolermaster\.com|deepcool\.com|montechpc\.com|formulav-line\.com|idcooling\.com|scythe-eu\.com|scythe\.com|silverstonetek\.com|cdn\.shopify\.com|shopify\.com|ctfassets\.net|sanity\.io|cloudfront\.net|amazonaws\.com|akamaized\.net|imgix\.net|bigcommerce\.com)$/i;

let sharp = null;
try { sharp = (await import('sharp')).default; } catch { /* keep originals without sharp */ }

const robots = new Map();
async function allowed(url) {
  const u = new URL(url);
  if (!robots.has(u.origin)) {
    const res = await fetch(`${u.origin}/robots.txt`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
    robots.set(u.origin, res?.ok ? await res.text() : '');
  }
  let applies = false, inAgents = false, best = null;
  for (const raw of robots.get(u.origin).split(/\r?\n/)) {
    const m = raw.replace(/#.*/, '').trim().match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === 'user-agent') { if (!inAgents) applies = false; inAgents = true; if (val === '*' || /pickmemate/i.test(val)) applies = true; continue; }
    inAgents = false;
    if (applies && (key === 'allow' || key === 'disallow') && val && !val.replace(/\*$/, '').includes('*')) {
      const prefix = val.replace(/\*$/, '');
      if (u.pathname.startsWith(prefix) && (!best || prefix.length > best.prefix.length)) best = { prefix, allow: key === 'allow' };
    }
  }
  return best ? best.allow : true;
}

async function apply() {
  const picks = JSON.parse(readFileSync(here + 'maker-picks.json', 'utf8'));
  const replace = new Set(picks.replace ?? []);
  const partsFile = root + 'packages/shared/data/parts.json';
  const parts = JSON.parse(readFileSync(partsFile, 'utf8'));
  const bySlug = new Map(parts.map((p) => [p.slug, p]));
  mkdirSync(root + 'apps/web/public/parts/maker/', { recursive: true });
  let ok = 0, failed = 0;
  for (const [slug, pick] of Object.entries(picks.picks)) {
    const part = bySlug.get(slug);
    try {
      if (!part) throw new Error('not in parts.json');
      if (part.image && !replace.has(slug) && part.image !== `/parts/maker/${slug}.webp`) { console.log(`  - ${slug}: has a picture already`); continue; }
      const u = new URL(pick.url);
      if (u.protocol !== 'https:' || !MAKER_HOSTS.test(u.hostname)) throw new Error(`not a maker host: ${u.hostname}`);
      if (!(await allowed(pick.url))) throw new Error("the maker's robots.txt asks robots not to fetch this picture");
      const res = await fetch(pick.url, { headers: { 'user-agent': UA, accept: 'image/webp,image/*,*/*;q=0.8', ...(pick.page ? { referer: pick.page } : {}) }, redirect: 'follow', signal: AbortSignal.timeout(60_000) });
      const type = res.headers.get('content-type') ?? '';
      if (!res.ok) throw new Error(`answered ${res.status}`);
      if (!/^image\//.test(type) && !/octet-stream/.test(type)) throw new Error(`not a picture (${type})`);
      if (/svg/.test(type)) throw new Error('svg, not a photo');
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length < 4000) throw new Error('too small to be a product photo');
      let file = `maker/${slug}.webp`;
      if (sharp) {
        let img = sharp(bytes).flatten({ background: '#ffffff' });
        if (pick.crop) img = img.extract(pick.crop);
        writeFileSync(root + 'apps/web/public/parts/' + file, await img.trim({ threshold: 8 }).resize({ width: 600, height: 600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer());
      } else {
        file = `maker/${slug}.${/png/.test(type) ? 'png' : /webp/.test(type) ? 'webp' : 'jpg'}`;
        writeFileSync(root + 'apps/web/public/parts/' + file, bytes);
      }
      part.image = `/parts/${file}`;
      ok++;
      console.log(`  ✓ ${slug}`);
    } catch (err) {
      failed++;
      console.log(`  ✗ ${slug}: ${err instanceof Error ? err.message : err}`);
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  writeFileSync(partsFile, JSON.stringify(parts, null, 1) + '\n');
  console.log(`\nSaved ${ok} picture(s), ${failed} failed.`);
}

const mode = process.argv[2];
if (mode === 'apply') await apply();
else { console.error('usage: maker-picks.mjs apply'); process.exit(1); }
