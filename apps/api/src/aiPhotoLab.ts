/**
 * Try the AI photo prompts on saved reference pictures without the website, to compare looks side by side.
 *
 *   CF_ACCOUNT_ID=... CF_AI_TOKEN=... npx tsx apps/api/src/aiPhotoLab.ts <folder> [fast|best] [seed]
 *
 * The folder holds pairs saved from the 3D view: NAME.jpg (the reference picture) and NAME.json
 * ({ "description": "...", "aspect": 0.88, "look": "studio-light" }). Each photo is written as NAME-QUALITY-SEED.jpg
 * beside them. Every photo uses the day's free Workers AI allowance (about 110 neurons at fast, 1,400 at best).
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { outputSize, renderPrompt, RENDER_MODELS, type PhotoLook, type RenderQuality } from './routes/render';

const [dir, q = 'fast', seedArg = '7'] = process.argv.slice(2);
const account = process.env.CF_ACCOUNT_ID?.trim();
const token = process.env.CF_AI_TOKEN?.trim();
if (!dir || !account || !token) {
  console.error('Usage: CF_ACCOUNT_ID=... CF_AI_TOKEN=... npx tsx apps/api/src/aiPhotoLab.ts <folder> [fast|best] [seed]');
  process.exit(1);
}
const quality = q as RenderQuality;

for (const f of (await readdir(dir)).filter((n) => n.endsWith('.json')).sort()) {
  const name = f.slice(0, -5);
  const meta = JSON.parse(await readFile(join(dir, f), 'utf8')) as { description: string; aspect: number; look?: PhotoLook };
  const out = outputSize(meta.aspect);
  const form = new FormData();
  form.append('prompt', renderPrompt(meta.description, meta.look ?? 'view'));
  form.append('input_image_0', new Blob([await readFile(join(dir, `${name}.jpg`))], { type: 'image/jpeg' }), 'view.jpg');
  form.append('width', String(out.width));
  form.append('height', String(out.height));
  form.append('seed', seedArg);
  const started = Date.now();
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${RENDER_MODELS[quality]}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: form,
  });
  const text = await res.text();
  const img = (() => {
    try {
      return (JSON.parse(text) as { result?: { image?: string } }).result?.image;
    } catch {
      return undefined;
    }
  })();
  if (!res.ok || !img) {
    console.error(`${name}: failed (${res.status}) ${text.slice(0, 300)}`);
    continue;
  }
  const file = join(dir, `${name}-${quality}-${seedArg}.jpg`);
  await writeFile(file, Buffer.from(img.replace(/^data:[^,]+,/, ''), 'base64'));
  console.log(`${name}: ${file} (${Math.round((Date.now() - started) / 1000)} s)`);
}
