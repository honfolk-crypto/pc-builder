// Product pictures picked by hand from each maker's own website (never a shop's), for parts the automatic lookups
// (Open Icecat, the maker page's share picture) couldn't find. Run on GitHub, which can reach the makers' picture
// servers, by writing "maker-picks.mjs fetch" into request.txt.
//   fetch  downloads every picture in maker-picks.json ({ "<part slug>": { "url": "<image>", "page": "<maker page>" } })
//          that the part doesn't have yet, puts it on white, shrinks it to 600 px, saves it as
//          apps/web/public/parts/maker/<slug>.webp and sets the part's "image". Results go to maker-picks-result.json.
//          Add "--force" after fetch to download again pictures that were already saved.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

const [mode, flag] = process.argv.slice(2);
if (mode === 'fetch') await fetchAll(flag === '--force');
else { console.error('Use: node tools/pictures/maker-picks.mjs fetch [--force]'); process.exit(1); }
