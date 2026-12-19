// Product pictures picked by hand from each maker's own website (never a shop's), for parts the automatic lookups
// (Open Icecat, the maker page's share picture) couldn't find. Run on GitHub, which can reach the makers' picture
// servers, by writing "maker-picks.mjs fetch" into request.txt.
//   fetch  downloads every picture in maker-picks.json ({ "<part slug>": { "url": "<image>", "page": "<maker page>" } })
//          that the part doesn't have yet, puts it on white, shrinks it to 600 px, saves it as
//          apps/web/public/parts/maker/<slug>.webp and sets the part's "image". Results go to maker-picks-result.json.
//          Add "--force" after fetch to download again pictures that were already saved.
//   check-robots  takes away saved picks whose picture the maker's robots.txt asks robots not to fetch.
//   candidates  reads maker-candidates.json ({ "<part slug>": ["<maker page>", ...] }), opens each page and saves small
//          previews of the product pictures it shows into candidates/ with candidates/list.json, so the right one can be
//          picked by eye and added to maker-picks.json.
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('../../', import.meta.url));
const here = fileURLToPath(new URL('./', import.meta.url));
const UA = 'PickMeMatePictures/1.0 (private PC part catalogue; fetches one product picture per part)';

async function fetchAll(force) {
  const picks = JSON.parse(readFileSync(here + 'maker-picks.json', 'utf8'));
  const partsPath = root + 'packages/shared/data/parts.json';
  const parts = JSON.parse(readFileSync(partsPath, 'utf8'));
  const bySlug = new Map(parts.map((p) => [p.slug, p]));
  const dir = root + 'apps/web/public/parts/maker/';
  mkdirSync(dir, { recursive: true });
  const result = { saved: [], failed: [] };
  for (const [slug, pick] of Object.entries(picks)) {
    const part = bySlug.get(slug);
    if (!part) { result.failed.push({ slug, reason: 'not in parts.json' }); continue; }
    const name = `${slug}.webp`;
    if (!force && part.image === `/parts/maker/${name}` && existsSync(dir + name)) continue;
    try {
      if (!(await robotsAllow(pick.url))) throw new Error("the maker's robots.txt asks robots not to fetch this picture");
      const res = await fetch(pick.url, {
        headers: { 'user-agent': UA, accept: 'image/*,*/*;q=0.8', referer: pick.page || new URL(pick.url).origin + '/' },
        redirect: 'follow',
        signal: AbortSignal.timeout(45_000),
      });
      if (!res.ok) throw new Error(`answered ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      const meta = await sharp(bytes).metadata();
      if (!meta.width || meta.width < 200) throw new Error(`too small (${meta.width} px)`);
      const out = await sharp(bytes)
        .flatten({ background: '#ffffff' })
        .trim({ threshold: 10 })
        .resize({ width: 600, height: 600, fit: 'inside', withoutEnlargement: true })
        .extend({ top: 12, bottom: 12, left: 12, right: 12, background: '#ffffff' })
        .webp({ quality: 82 })
        .toBuffer();
      writeFileSync(dir + name, out);
      part.image = `/parts/maker/${name}`;
      result.saved.push(slug);
      console.log(`  ✓ ${slug}`);
    } catch (e) {
      result.failed.push({ slug, url: pick.url, reason: String(e?.message ?? e) });
      console.log(`  ✗ ${slug}: ${e?.message ?? e}`);
    }
  }
  writeFileSync(partsPath, JSON.stringify(parts, null, 2) + '\n');
  writeFileSync(here + 'maker-picks-result.json', JSON.stringify(result, null, 1) + '\n');
  console.log(`Saved ${result.saved.length}, failed ${result.failed.length}.`);
}

const BAD = /logo|icon|sprite|badge|award|banner|flag|social|facebook|twitter|youtube|instagram|placeholder|loading|arrow|\.svg|\.gif/i;

function pageImages(html, pageUrl) {
  const found = [];
  const add = (u) => {
    if (!u) return;
    u = u.trim().replace(/&amp;/g, '&').split(/\s+/)[0];
    try { u = new URL(u, pageUrl).href; } catch { return; }
    if (!/^https:/.test(u) || BAD.test(u) || !/\.(jpe?g|png|webp|ashx|avif)(\?|$)|\/image\/|images?\./i.test(u)) return;
    if (!found.includes(u)) found.push(u);
  };
  for (const m of html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)[^>]*>/gi)) add(m[0].match(/content=["']([^"']+)/i)?.[1]);
  for (const m of html.matchAll(/"image"\s*:\s*(\[[^\]]*\]|"[^"]+")/g)) for (const u of m[1].matchAll(/"(https?:[^"]+)"/g)) add(u[1].replace(/\\\//g, '/'));
  for (const m of html.matchAll(/<(?:img|source)[^>]+>/gi)) {
    for (const a of ['data-zoom-image', 'data-large', 'data-src', 'data-lazy', 'src']) add(m[0].match(new RegExp(`${a}=["']([^"']+)`, 'i'))?.[1]);
    const set = m[0].match(/srcset=["']([^"']+)/i)?.[1];
    if (set) add(set.split(',').pop());
  }
  return found;
}

/** Whether robots.txt lets any robot read this path (the `User-agent: *` group, simple prefix rules, longest wins). */
const robotsCache = new Map();
async function robotsAllow(pageUrl) {
  const u = new URL(pageUrl);
  if (!robotsCache.has(u.origin)) {
    const res = await fetch(`${u.origin}/robots.txt`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
    robotsCache.set(u.origin, res?.ok ? await res.text() : '');
  }
  let inStar = false, best = { len: -1, allow: true };
  for (const raw of robotsCache.get(u.origin).split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^(user-agent|allow|disallow)\s*:\s*(.*)$/i);
    if (!m) continue;
    const [key, val] = [m[1].toLowerCase(), m[2].trim()];
    if (key === 'user-agent') { inStar = val === '*'; continue; }
    if (!inStar || !val || val.includes('*')) continue;
    if (u.pathname.startsWith(val) && val.length > best.len) best = { len: val.length, allow: key === 'allow' };
  }
  return best.allow;
}

async function candidates() {
  const list = JSON.parse(readFileSync(here + 'maker-candidates.json', 'utf8'));
  const dir = here + 'candidates/';
  mkdirSync(dir, { recursive: true });
  const out = {};
  for (const [slug, pages] of Object.entries(list)) {
    out[slug] = { pics: [], errors: [] };
    for (const page of pages) {
      try {
        if (!(await robotsAllow(page))) throw new Error("the maker's robots.txt asks robots not to read this page");
        const res = await fetch(page, { headers: { 'user-agent': UA, accept: 'text/html', 'accept-language': 'en-AU,en;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(30_000) });
        if (!res.ok) throw new Error(`answered ${res.status}`);
        const urls = pageImages(await res.text(), res.url).slice(0, 14);
        for (const url of urls) {
          if (out[slug].pics.length >= 8) break;
          try {
            const r = await fetch(url, { headers: { 'user-agent': UA, referer: page }, signal: AbortSignal.timeout(30_000) });
            if (!r.ok) continue;
            const bytes = new Uint8Array(await r.arrayBuffer());
            const meta = await sharp(bytes).metadata();
            if (!meta.width || meta.width < 300) continue;
            const id = `${slug}-${out[slug].pics.length}`;
            writeFileSync(dir + id + '.jpg', await sharp(bytes).flatten({ background: '#ffffff' }).resize({ width: 260, height: 260, fit: 'inside' }).jpeg({ quality: 78 }).toBuffer());
            out[slug].pics.push({ id, url, page, w: meta.width, h: meta.height });
          } catch { /* skip pictures that don't load */ }
        }
      } catch (e) { out[slug].errors.push(`${page}: ${e?.message ?? e}`); }
    }
    console.log(`  ${slug}: ${out[slug].pics.length} picture(s)${out[slug].errors.length ? ' ' + out[slug].errors.join('; ') : ''}`);
  }
  writeFileSync(dir + 'list.json', JSON.stringify(out, null, 1) + '\n');
}

/** Takes away any saved pick whose picture the maker's robots.txt (now) asks robots not to fetch. */
async function checkRobots() {
  const picks = JSON.parse(readFileSync(here + 'maker-picks.json', 'utf8'));
  const partsPath = root + 'packages/shared/data/parts.json';
  const parts = JSON.parse(readFileSync(partsPath, 'utf8'));
  const dir = root + 'apps/web/public/parts/maker/';
  for (const [slug, pick] of Object.entries(picks)) {
    if (await robotsAllow(pick.url)) continue;
    delete picks[slug];
    const part = parts.find((p) => p.slug === slug);
    if (part?.image === `/parts/maker/${slug}.webp`) delete part.image;
    if (existsSync(dir + slug + '.webp')) unlinkSync(dir + slug + '.webp');
    console.log(`  removed ${slug}: robots.txt says no`);
  }
  writeFileSync(here + 'maker-picks.json', JSON.stringify(picks, null, 1) + '\n');
  writeFileSync(partsPath, JSON.stringify(parts, null, 2) + '\n');
}

const [mode, flag] = process.argv.slice(2);
if (mode === 'fetch') await fetchAll(flag === '--force');
else if (mode === 'candidates') await candidates();
else if (mode === 'check-robots') await checkRobots();
else { console.error('Use: node tools/pictures/maker-picks.mjs fetch [--force] | candidates'); process.exit(1); }
