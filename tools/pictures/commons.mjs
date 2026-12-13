// Run on GitHub by writing "commons.mjs search" or "commons.mjs apply" into tools/pictures/request.txt.
// Pictures from Wikimedia Commons, which are free to reuse under the licence each file states (CC0, CC BY or
// CC BY-SA; the credit is shown on the part page). Two modes:
//   node tools/pictures/commons.mjs search    finds candidate photos for the searches in commons-searches.json
//                                             and saves small previews in tools/pictures/commons-candidates/
//   node tools/pictures/commons.mjs apply     downloads the files chosen in commons-picks.json and gives every
//                                             matching part that has no picture yet that photo
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const here = fileURLToPath(new URL('./', import.meta.url));
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'PickMeMatePictures/1.0 (private PC part catalogue; one photo per product family)';
const FREE = /^(cc0|public domain|pd|cc by(-sa)? [0-9.]+( [a-z]+)?)$/i;

const get = async (params) => {
  const q = new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  const res = await fetch(`${API}?${q}`, { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`Commons answered ${res.status}`);
  return res.json();
};
const strip = (html = '') => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const info = (page) => {
  const ii = page.imageinfo?.[0];
  const m = ii?.extmetadata ?? {};
  return {
    file: page.title,
    licence: strip(m.LicenseShortName?.value),
    author: strip(m.Artist?.value).slice(0, 120),
    width: ii?.width,
    height: ii?.height,
    url: ii?.url,
    thumb: ii?.thumburl,
    page: ii?.descriptionurl,
  };
};

async function search() {
  const searches = JSON.parse(readFileSync(here + 'commons-searches.json', 'utf8'));
  const out = {};
  const dir = here + 'commons-candidates/';
  mkdirSync(dir, { recursive: true });
  let n = 0;
  for (const [key, term] of Object.entries(searches)) {
    const r = await get({ action: 'query', generator: 'search', gsrnamespace: '6', gsrsearch: `${term} filetype:bitmap`, gsrlimit: '12', prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '300' });
    const pages = (r.query?.pages ?? []).sort((a, b) => a.index - b.index).map(info).filter((p) => FREE.test(p.licence));
    out[key] = pages.map((p, i) => ({ id: `${key}-${i}`, ...p }));
    for (const [i, p] of pages.entries()) {
      if (!p.thumb) continue;
      const img = await fetch(p.thumb, { headers: { 'user-agent': UA } });
      if (img.ok) writeFileSync(`${dir}${key}-${i}.jpg`, new Uint8Array(await img.arrayBuffer()));
      n++;
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  writeFileSync(here + 'commons-candidates.json', JSON.stringify(out, null, 1) + '\n');
  console.log(`Saved ${n} candidate previews for ${Object.keys(out).length} searches.`);
}

async function apply() {
  const picks = JSON.parse(readFileSync(here + 'commons-picks.json', 'utf8'));
  const partsFile = root + 'packages/shared/data/parts.json';
  const parts = JSON.parse(readFileSync(partsFile, 'utf8'));
  const dir = root + 'apps/web/public/parts/commons/';
  mkdirSync(dir, { recursive: true });
  const creditsFile = dir + 'credits.json';
  const credits = existsSync(creditsFile) ? JSON.parse(readFileSync(creditsFile, 'utf8')) : {};
  let sharp = null;
  try { sharp = (await import('sharp')).default; } catch { /* keep the original */ }
  let given = 0;
  for (const pick of picks) {
    const r = await get({ action: 'query', titles: pick.file, prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '1200' });
    const p = info(r.query.pages[0]);
    if (!FREE.test(p.licence)) { console.log(`  ✗ ${pick.file}: licence "${p.licence}" isn't a free one`); continue; }
    const img = await fetch(p.thumb ?? p.url, { headers: { 'user-agent': UA } });
    if (!img.ok) { console.log(`  ✗ ${pick.file}: download failed (${img.status})`); continue; }
    let bytes = new Uint8Array(await img.arrayBuffer());
    let name = `${pick.key}.jpg`;
    if (sharp) { bytes = await sharp(bytes).resize({ width: 600, height: 600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(); name = `${pick.key}.webp`; }
    writeFileSync(dir + name, bytes);
    credits[name] = { file: p.file, author: p.author, licence: p.licence, page: p.page, shows: pick.shows };
    const re = new RegExp(pick.slugs);
    for (const part of parts) {
      if (re.test(part.slug) && (!part.image || part.image.startsWith('/parts/commons/'))) { part.image = `/parts/commons/${name}`; given++; }
    }
    console.log(`  ✓ ${pick.file} (${p.licence}) -> ${pick.slugs}`);
  }
  writeFileSync(creditsFile, JSON.stringify(credits, null, 1) + '\n');
  writeFileSync(partsFile, JSON.stringify(parts, null, 1) + '\n');
  console.log(`Gave ${given} part(s) a Commons photo.`);
}

const mode = process.argv[2];
if (mode === 'search') await search();
else if (mode === 'apply') await apply();
else console.log('Use: node tools/pictures/commons.mjs search|apply');
