// Retail box pictures for CPUs, from the makers' own sites: each AMD CPU's product page (makerUrl) and Intel's
// newsroom launch images. Like the other maker pictures these are the makers' own marketing images (see
// docs/PICTURES.md). Run on GitHub by writing "cpu-boxes.mjs preview" or "cpu-boxes.mjs apply" into request.txt.
//   preview  saves small previews of every candidate in tools/pictures/box-candidates/ with box-candidates.json
//   apply    uses box-picks.json ({ "<part slug regex>": "<image url>" }) to save pictures under /parts/maker/
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('../../', import.meta.url));
const here = fileURLToPath(new URL('./', import.meta.url));
const UA = 'PickMeMatePictures/1.0 (private PC part catalogue; fetches one product picture per part)';
const headers = { 'user-agent': UA, accept: 'text/html,image/*,*/*;q=0.8', 'accept-language': 'en-AU,en;q=0.9' };
const get = (url, ms = 60_000) => fetch(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(ms) });
const INTEL_PAGES = [
  'https://www.intel.com/content/www/us/en/newsroom/news/intel-core-14th-gen-desktop-processors.html',
  'https://www.intel.com/content/www/us/en/newsroom/news/core-ultra-200s-series-desktop.html',
  'https://www.intel.com/content/www/us/en/newsroom/resources/press-kit-12th-gen-core-procesors.html',
  'https://intel.com/content/www/us/en/newsroom/news/12th-gen-core-processors.html',
  'https://www.intel.com/content/www/us/en/newsroom/news/13th-gen-core-launch.html',
  'https://www.intel.com/content/www/us/en/newsroom/news/client-computing/intel-announces-new-intel-core-ultra-200s-plus-series-desktop-processors.html',
];
let sharp = null;
try { sharp = (await import('sharp')).default; } catch { /* no previews without sharp */ }

async function savePreview(url, name, dir) {
  const res = await get(url);
  if (!res.ok) throw new Error(`answered ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (/\.zip(\?|$)/i.test(url)) {
    const tmp = `/tmp/${name}.zip`;
    writeFileSync(tmp, bytes);
    execFileSync('unzip', ['-o', '-q', tmp, '-d', `/tmp/${name}`]);
    const files = execFileSync('find', [`/tmp/${name}`, '-type', 'f', '-iregex', '.*\\.\\(jpg\\|jpeg\\|png\\)']).toString().trim().split('\n').filter(Boolean);
    const out = [];
    for (const [i, f] of files.entries()) {
      writeFileSync(`${dir}${name}-${i}.jpg`, await sharp(readFileSync(f)).resize({ width: 300, height: 300, fit: 'inside' }).jpeg().toBuffer());
      out.push({ id: `${name}-${i}`, url, inZip: f.replace(`/tmp/${name}/`, '') });
    }
    return out;
  }
  writeFileSync(`${dir}${name}.jpg`, await sharp(bytes).resize({ width: 300, height: 300, fit: 'inside' }).jpeg().toBuffer());
  return [{ id: name, url }];
}

async function preview() {
  const dir = here + 'box-candidates/';
  mkdirSync(dir, { recursive: true });
  const parts = JSON.parse(readFileSync(root + 'packages/shared/data/parts.json', 'utf8'));
  const out = { amd: {}, intel: [] , failed: [] };
  let timeouts = 0;
  for (const p of parts.filter((x) => x.category === 'cpu' && x.brand === 'AMD' && x.makerUrl)) {
    if (timeouts >= 3) { out.failed.push({ slug: p.slug, reason: 'skipped: amd.com kept timing out' }); continue; }
    try {
      const res = await get(p.makerUrl, 20_000).catch((e) => { timeouts++; throw e; });
      timeouts = 0;
      const html = await res.text();
      const urls = [...new Set([...html.matchAll(/\/content\/dam\/amd\/[^"' )]+?\.(?:jpg|png|webp)/gi)].map((m) => 'https://www.amd.com' + m[0]))];
      const product = urls.filter((u) => /product|pib|box|packag/i.test(u));
      const pick = product[0] ?? html.match(/property="og:image"\s+content="([^"]+)"/i)?.[1];
      if (!pick) throw new Error('no product image on the page');
      await savePreview(pick, p.slug, dir);
      out.amd[p.slug] = { pick, others: product.slice(1, 4) };
      console.log(`  ✓ ${p.slug} ${pick}`);
    } catch (e) {
      out.failed.push({ slug: p.slug, reason: String(e.message ?? e) });
      console.log(`  ✗ ${p.slug}: ${e.message ?? e}`);
    }
  }
  for (const [n, page] of INTEL_PAGES.entries()) {
    try {
      const html = await (await get(page)).text();
      const urls = [...new Set([...html.matchAll(/https:\/\/download\.intel\.com\/newsroom\/[^"' )]+?\.(?:jpg|jpeg|png|zip)/gi)].map((m) => m[0]))];
      for (const [i, u] of urls.entries()) {
        try { out.intel.push(...(await savePreview(u, `intel-${n}-${i}`, dir)).map((c) => ({ ...c, page }))); console.log(`  ✓ ${u}`); }
        catch (e) { out.failed.push({ url: u, reason: String(e.message ?? e) }); }
      }
    } catch (e) {
      out.failed.push({ page, reason: String(e.message ?? e) });
    }
  }
  writeFileSync(here + 'box-candidates.json', JSON.stringify(out, null, 1) + '\n');
  console.log(`AMD: ${Object.keys(out.amd).length} found, Intel candidates: ${out.intel.length}, failed: ${out.failed.length}`);
}

async function apply() {
  const picks = JSON.parse(readFileSync(here + 'box-picks.json', 'utf8'));
  const partsFile = root + 'packages/shared/data/parts.json';
  const parts = JSON.parse(readFileSync(partsFile, 'utf8'));
  const dir = root + 'apps/web/public/parts/maker/';
  mkdirSync(dir, { recursive: true });
  let given = 0;
  for (const pick of picks) {
    let bytes;
    if (pick.inZip) {
      const tmp = '/tmp/pick.zip';
      writeFileSync(tmp, new Uint8Array(await (await get(pick.url)).arrayBuffer()));
      bytes = execFileSync('unzip', ['-p', tmp, pick.inZip], { maxBuffer: 200 * 1024 * 1024 });
    } else {
      const res = await get(pick.url);
      if (!res.ok) { console.log(`  ✗ ${pick.url}: ${res.status}`); continue; }
      bytes = new Uint8Array(await res.arrayBuffer());
    }
    let img = sharp(bytes).trim({ threshold: 12 });
    if (pick.crop) img = img.extract(pick.crop);
    const name = `${pick.key}.webp`;
    writeFileSync(dir + name, await img.resize({ width: 600, height: 600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer());
    const re = new RegExp(pick.slugs);
    for (const part of parts) if (re.test(part.slug)) { part.image = `/parts/maker/${name}`; given++; }
    console.log(`  ✓ ${pick.key} -> ${pick.slugs}`);
  }
  writeFileSync(partsFile, JSON.stringify(parts, null, 1) + '\n');
  console.log(`Gave ${given} part(s) a box picture.`);
}

/** urls: box-urls.json is [{ "slugs": "<regex>", "url": "<image url>", "key": "<file name>" }]; saves each to /parts/maker/. */
async function urls() {
  const list = JSON.parse(readFileSync(here + 'box-urls.json', 'utf8'));
  const partsFile = root + 'packages/shared/data/parts.json';
  const parts = JSON.parse(readFileSync(partsFile, 'utf8'));
  const dir = root + 'apps/web/public/parts/maker/';
  let given = 0;
  for (const item of list) {
    try {
      const res = await get(item.url, 30_000);
      if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) throw new Error(`answered ${res.status} ${res.headers.get('content-type')}`);
      const name = `${item.key}.webp`;
      writeFileSync(dir + name, await sharp(new Uint8Array(await res.arrayBuffer())).resize({ width: 600, height: 600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer());
      const re = new RegExp(item.slugs);
      for (const part of parts) if (re.test(part.slug)) { part.image = `/parts/maker/${name}`; given++; }
      console.log(`  ✓ ${item.key} <- ${item.url}`);
    } catch (e) {
      console.log(`  ✗ ${item.key}: ${e.message ?? e}`);
    }
  }
  writeFileSync(partsFile, JSON.stringify(parts, null, 1) + '\n');
  console.log(`Gave ${given} part(s) a picture.`);
}

/**
 * fetch: box-fetch.json is [{ "key": "<name>", "url": "<image or zip url>" }]; saves each picture (every picture in a
 * zip) as a JPEG up to 1200 px in tools/pictures/raw/, to look at and cut out before giving them to parts.
 */
async function fetchRaw() {
  const list = JSON.parse(readFileSync(here + 'box-fetch.json', 'utf8'));
  const dir = here + 'raw/';
  mkdirSync(dir, { recursive: true });
  const save = async (bytes, name) =>
    writeFileSync(dir + name + '.jpg', await sharp(bytes).flatten({ background: '#ffffff' }).resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer());
  for (const item of list) {
    try {
      // Try the maker's own address first, then the Internet Archive's copy of it (amd.com often doesn't answer).
      let bytes = null;
      const errors = [];
      for (const url of [item.url, `https://web.archive.org/web/2025id_/${item.url}`]) {
        // The Internet Archive turns away quick runs of requests, so go slowly there.
        if (url.startsWith('https://web.archive.org/')) await new Promise((r) => setTimeout(r, 8_000));
        try {
          const res = await get(url, url.startsWith('https://web.archive.org/') ? 90_000 : 15_000);
          if (!res.ok || !/^(image\/|application\/(zip|octet-stream))/.test(res.headers.get('content-type') ?? '')) throw new Error(`answered ${res.status} ${res.headers.get('content-type')}`);
          bytes = new Uint8Array(await res.arrayBuffer());
          break;
        } catch (e) {
          errors.push(String(e.message ?? e));
        }
      }
      if (!bytes) throw new Error(errors.join('; '));
      if (/\.zip(\?|$)/i.test(item.url)) {
        const tmp = `/tmp/${item.key}.zip`;
        writeFileSync(tmp, bytes);
        execFileSync('unzip', ['-o', '-q', tmp, '-d', `/tmp/${item.key}`]);
        const files = execFileSync('find', [`/tmp/${item.key}`, '-type', 'f', '-iregex', '.*\\.\\(jpg\\|jpeg\\|png\\)']).toString().trim().split('\n').filter(Boolean);
        for (const [i, f] of files.entries()) await save(readFileSync(f), `${item.key}-${i}`);
        console.log(`  ✓ ${item.key}: ${files.length} picture(s) from the zip: ${files.map((f) => f.replace(`/tmp/${item.key}/`, '')).join(', ')}`);
      } else {
        await save(bytes, item.key);
        console.log(`  ✓ ${item.key}`);
      }
    } catch (e) {
      console.log(`  ✗ ${item.key}: ${e.message ?? e}`);
    }
  }
}

const mode = process.argv[2];
if (mode === 'preview') await preview();
else if (mode === 'apply') await apply();
else if (mode === 'urls') await urls();
else if (mode === 'fetch') await fetchRaw();
else console.log('Use: node tools/pictures/cpu-boxes.mjs preview|apply');
