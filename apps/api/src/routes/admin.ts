import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { keysMatch } from '../auth';
import type { AppDeps } from '../app';
import { HttpError } from '../errors';
import { categorySchema } from './parts';
import { feedConfigSchema, type FeedRow } from '../ingest/feed';
import { ingestRetailer, writeOffers } from '../ingest/run';

const slug = z.string().regex(/^[a-z0-9-]{1,80}$/);
const stock = z.enum(['in', 'out', 'unknown']);

const retailerBody = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  website: z.string().url().nullable().optional(),
  feedUrl: z.string().url().nullable().optional(),
  feedConfig: feedConfigSchema.nullable().optional(),
  enabled: z.boolean().optional(),
});

const importBody = z.object({
  retailer: slug,
  offers: z
    .array(
      z.object({
        partSlug: z.string().regex(/^[a-z0-9-]{1,120}$/),
        priceCents: z.number().int().min(0).max(100_000_00),
        shippingCents: z.number().int().min(0).nullable().optional(),
        stock: stock.default('unknown'),
        url: z.string().url().nullable().optional(),
        retailerSku: z.string().max(120).optional(),
      }),
    )
    .max(20_000),
});

const ff = z.enum(['EATX', 'ATX', 'mATX', 'ITX']);
const num = (min: number, max: number) => z.number().min(min).max(max);
const flag = z.union([z.literal(0), z.literal(1)]);
const zoneSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().min(1).max(80),
  ax: z.enum(['v', 'h', 'fh', 'fv']),
  x: z.number(),
  y: z.number(),
  w: z.number().optional(),
  h: z.number().optional(),
  from: z.string(),
  inw: z.tuple([z.number(), z.number()]),
  dir: z.enum(['in', 'out']),
  opts: z.record(z.number().int().min(1).max(12)),
  rad: z.array(z.number()),
  rn: z.record(z.string()).optional(),
  back: z.literal(1).optional(),
  tray: z.literal(1).optional(),
  need: z.literal('mesh').optional(),
  th: z.record(z.number().min(20).max(200)).optional(),
  rh: z.record(z.number()).optional(),
});
const gpuMountSchema = z.object({
  kind: z.enum(['vertical', 'upright']),
  len: num(50, 600).optional(),
  th: num(20, 200).optional(),
  riser: flag,
  kit: z.string().max(160).optional(),
  cc: num(20, 300).optional(),
  x: z.number().optional(),
  y: z.number().optional(),
});
/** Spec shape each category must have; the compatibility checker and the preview depend on these fields. */
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
/** How a case looks from outside, for the 3D model (see CaseLook in packages/shared). */
const caseLookSchema = z.object({
  col: z.array(z.tuple([z.string().min(1).max(40), hex]).rest(hex)).min(1).max(8),
  fr: z.enum(['mesh', 'glass', 'solid', 'wood']),
  sd: z.array(z.enum(['glass', 'mesh', 'solid'])).min(1).max(3),
  tp: z.enum(['mesh', 'solid', 'glass']),
  bk: z.literal('mesh').optional(),
  cn: z.enum(['pano', 'angle', 'curve']).optional(),
  gap: z.literal(1).optional(),
  fold: z.literal(1).optional(),
  trim: z.literal(1).optional(),
  led: z.enum(['edges', 'base']).optional(),
  base: num(1, 200).optional(),
  ref: z.string().max(300),
});

/** Short notes shown with a part, such as the other versions it is also sold as. */
const notes = z.array(z.string().min(1).max(400)).max(10).optional();

export const specSchemas = {
  mobo: z.object({
    ff, sk: z.string().min(1), mem: z.string().min(1), ram: z.number().int().min(1).max(8),
    chipset: z.string().min(1).max(10).optional(), m2: z.number().int().min(0).max(10).optional(), wifi: flag.optional(),
    pcie: z.number().int().min(1).max(7).optional(), sd: z.number().min(60).max(160).optional(), notes,
    look: z.object({ pcb: z.enum(['black', 'white']), hs: z.enum(['black', 'grey', 'silver', 'white']) }).optional(),
  }),
  cpu: z.object({
    tdp: num(1, 500), sk: z.string().min(1),
    cores: z.number().int().min(1).max(128).optional(), threads: z.number().int().min(1).max(256).optional(),
    base: num(0.1, 10).optional(), boost: num(0.1, 10).optional(), l3: num(1, 1024).optional(), igpu: flag.optional(),
  }),
  cool: z
    .object({ h: num(1, 300).optional(), r: num(100, 600).optional(), rl: num(100, 700).optional(), t: num(10, 80).optional(), ft: num(10, 40).optional(), rc: num(20, 100).optional(), tdp: num(1, 1000).optional(), sk: z.array(z.string().min(1)).min(1).optional(),
      lcd: z.object({ sh: z.enum(['round', 'square', 'rect']), in: num(1, 7), px: z.tuple([z.number().int().min(64).max(2500), z.number().int().min(64).max(2500)]), curve: z.literal(1).optional(), n: z.literal(2).optional() }).optional(),
      pump: z.object({ sh: z.enum(['round', 'square']), w: num(40, 190), d: num(40, 120).optional(), h: num(25, 110).optional(), est: z.literal(1).optional() }).optional(),
      air: z.object({ tw: z.union([z.literal(1), z.literal(2), z.literal('down')]), fans: z.array(num(80, 160)).min(1).max(2), col: z.enum(['alu', 'alu-black', 'black', 'white']), fc: z.enum(['noctua', 'black', 'white', 'grey', 'argb']), scr: flag.optional() }).optional(), fin: z.literal('white').optional(), notes })
    .refine((v) => (v.h == null) !== (v.r == null), 'Set exactly one of h (air cooler height, mm) or r (radiator length, mm)'),
  ram: z.object({
    gb: num(1, 1024), k: z.number().int().min(1).max(8), c: z.string().min(1), rgb: flag, mem: z.string().min(1),
    speed: num(800, 20000).optional(), cas: num(1, 100).optional(), ht: num(25, 80).optional(), notes,
  }),
  gpu: z.object({
    l: num(50, 500), tdp: num(1, 1000), c: z.string().min(1),
    chip: z.string().min(1).max(60).optional(), vram: num(1, 256).optional(), psu: num(100, 3000).optional(), th: num(15, 120).optional(), h: num(60, 200).optional(),
    fans: z.number().int().min(0).max(4).optional(), led: z.enum(['rgb', 'white']).optional(), fe: z.literal(1).optional(), notes,
  }),
  stor: z.object({ cap: z.string().min(1), m: flag, if: z.string().min(1).max(20).optional() }),
  psu: z.object({
    ff: z.enum(['ATX', 'SFX', 'SFX-L']), w: num(100, 3000), len: num(50, 300),
    eff: z.enum(['White', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Titanium']).optional(), mod: z.enum(['Full', 'Semi', 'None']).optional(),
  }),
  fan: z.object({
    size: z.number().int().min(40).max(250), n: z.number().int().min(1).max(10), t: num(10, 40).optional(),
    rpm: num(100, 6000).optional(), cfm: num(1, 300).optional(), led: z.enum(['ARGB', 'RGB']).optional(), conn: z.string().max(60).optional(), rev: z.literal(1).optional(), uni: num(2, 4).optional(), col: z.array(z.enum(['Black', 'White', 'Red', 'Grey'])).min(1).max(3).optional(), notes,
  }),
  os: z.object({ fam: z.enum(['Windows', 'Linux']), ed: z.string().min(1).max(40), media: z.array(z.string().max(20)).max(4).optional() }),
  mon: z.object({
    in: num(10, 100), res: z.tuple([z.number().int().min(320), z.number().int().min(200)]), hz: num(24, 1000),
    panel: z.enum(['IPS', 'VA', 'TN', 'OLED', 'Mini-LED']), curve: flag.optional(),
  }),
  case: z.object({
    D: num(100, 800), W: num(100, 800), H: num(100, 900),
    ff: z.array(ff).min(1),
    gp: num(50, 600), gpRad: z.record(z.number()).optional(), gm: z.array(gpuMountSchema).max(3).optional(), noFlat: z.literal(1).optional(), cc: num(30, 300),
    psu: z.object({ t: z.array(z.string()).min(1), len: num(50, 400), sfx: z.number().optional(), pos: z.string(), at: z.enum(['front', 'front-up']).optional(), y: num(0, 400).optional() }),
    lay: z.enum(['std', 'dual', 'itx']),
    bd: z.object({ x: z.number(), y: z.number() }),
    tz: num(10, 200).optional(),
    zones: z.array(zoneSchema).min(1).max(12),
    stock: z.array(z.tuple([z.string(), z.number(), z.number()]).rest(z.string())),
    sv: flag,
    inc: z.string(),
    notes: z.array(z.string()),
    src: z.tuple([z.string(), z.string()]),
    look: caseLookSchema.optional(),
  }),
} as const;

const partBody = z.object({
  category: categorySchema,
  name: z.string().trim().min(1).max(120),
  brand: z.string().trim().min(1).max(60),
  type: z.string().trim().max(40).nullable().optional(),
  mpn: z.string().trim().min(1).max(80).nullable().optional(),
  samplePriceCents: z.number().int().min(0).max(100_000_00).nullable().optional(),
  image: z.string().trim().max(500).regex(/^(\/parts\/(?:[a-z]+\/)?[a-z0-9-]+\.(jpg|jpeg|png|webp)|https:\/\/\S+)$/, 'image must be /parts/<file> or an https URL').nullable().optional(),
  makerUrl: z.string().trim().max(500).regex(/^https:\/\/\S+$/, 'makerUrl must be an https URL').nullable().optional(),
  specs: z.record(z.unknown()),
});

const matchBody = z.object({ retailer: slug, retailerSku: z.string().min(1).max(120), partSlug: z.string().regex(/^[a-z0-9-]{1,120}$/) });

/** Endpoints for running the price pipeline. All require the x-admin-key header. */
export const adminRoutes: FastifyPluginAsync<AppDeps> = async (app, { db, env }) => {
  app.addHook('onRequest', async (req) => {
    if (!req.url.startsWith('/api/admin/')) return;
    if (!keysMatch(req.headers['x-admin-key'] as string | undefined, env.ADMIN_API_KEY)) throw new HttpError(401, 'Missing or wrong admin key');
  });

  // Create or update a retailer and its feed settings.
  app.put('/api/admin/retailers/:slug', async (req) => {
    const s = slug.parse((req.params as { slug: string }).slug);
    const b = retailerBody.parse(req.body);
    const existing = (await db.query('select * from retailers where slug = $1', [s]))[0];
    if (!existing && !b.name) throw new HttpError(400, 'name is required to create a retailer');
    const val = <T>(incoming: T | undefined, current: T): T => (incoming === undefined ? current : incoming);
    await db.query(
      `insert into retailers (slug, name, website, feed_url, feed_config, enabled) values ($1,$2,$3,$4,$5,$6)
       on conflict (slug) do update set name = excluded.name, website = excluded.website, feed_url = excluded.feed_url,
         feed_config = excluded.feed_config, enabled = excluded.enabled`,
      [
        s,
        val(b.name, existing?.name),
        val(b.website, existing?.website ?? null),
        val(b.feedUrl, existing?.feed_url ?? null),
        JSON.stringify(val(b.feedConfig, existing?.feed_config ?? null)),
        val(b.enabled, existing?.enabled ?? false),
      ],
    );
    return { ok: true };
  });

  // Run one retailer's feed now.
  app.post('/api/admin/ingest/:slug', async (req) => {
    const s = slug.parse((req.params as { slug: string }).slug);
    try {
      return { stats: await ingestRetailer(db, s) };
    } catch (err) {
      throw new HttpError(502, err instanceof Error ? err.message : 'Ingest failed');
    }
  });

  // Push prices directly (for a script you run yourself). Offers for unknown parts are reported, not stored.
  app.post('/api/admin/import', async (req) => {
    const b = importBody.parse(req.body);
    const retailer = (await db.query<{ id: number }>('select id from retailers where slug = $1', [b.retailer]))[0];
    if (!retailer) throw new HttpError(404, `Unknown retailer: ${b.retailer}`);
    const parts = await db.query<{ id: number; slug: string }>('select id, slug from parts where slug = any($1::text[])', [b.offers.map((o) => o.partSlug)]);
    const idBySlug = new Map(parts.map((p) => [p.slug, p.id]));
    const best = new Map<number, FeedRow>();
    const unknownParts: string[] = [];
    for (const o of b.offers) {
      const id = idBySlug.get(o.partSlug);
      if (id == null) {
        unknownParts.push(o.partSlug);
        continue;
      }
      best.set(id, { sku: o.retailerSku ?? o.partSlug, title: o.partSlug, mpn: null, priceCents: o.priceCents, shippingCents: o.shippingCents ?? null, stock: o.stock, url: o.url ?? null });
    }
    const stats = { created: 0, updated: 0, unchanged: 0 };
    await db.transaction((tx) => writeOffers(tx, retailer.id, best, stats));
    return { ...stats, unknownParts };
  });

  app.get('/api/admin/unmatched', async (req) => {
    const q = z.object({ retailer: slug.optional(), limit: z.coerce.number().int().min(1).max(500).default(100) }).parse(req.query);
    const rows = await db.query(
      `select r.slug as retailer, u.retailer_sku, u.title, u.mpn, u.price_cents, u.stock, u.url, u.seen_at
         from unmatched_products u join retailers r on r.id = u.retailer_id
        where ($1::text is null or r.slug = $1) order by u.seen_at desc limit $2`,
      [q.retailer ?? null, q.limit],
    );
    return { unmatched: rows };
  });

  // Add or update a part. Specs are validated per category because the compatibility checker and preview rely on them.
  app.put('/api/admin/parts/:slug', async (req) => {
    const partSlug = z.string().regex(/^[a-z0-9-]{1,120}$/).parse((req.params as { slug: string }).slug);
    const b = partBody.parse(req.body);
    const specs = specSchemas[b.category].parse(b.specs);
    if (b.category === 'cool' && !['Air', 'AIO'].includes(b.type ?? '')) throw new HttpError(400, 'Coolers need type "Air" or "AIO"');
    const existing = (await db.query<{ category: string }>('select category from parts where slug = $1', [partSlug]))[0];
    if (existing && existing.category !== b.category) throw new HttpError(400, `${partSlug} already exists as a ${existing.category}; pick a new slug`);
    await db.query(
      `insert into parts (slug, category, name, brand, type, mpn, specs, sample_price_cents, image, maker_url) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       on conflict (slug) do update set name = excluded.name, brand = excluded.brand, type = excluded.type, mpn = excluded.mpn,
         specs = excluded.specs, sample_price_cents = excluded.sample_price_cents, image = excluded.image, maker_url = excluded.maker_url`,
      [partSlug, b.category, b.name, b.brand, b.type ?? null, b.mpn ?? null, JSON.stringify(specs), b.samplePriceCents ?? null, b.image ?? null, b.makerUrl ?? null],
    );
    return { ok: true, created: !existing };
  });

  // Set or clear just the manufacturer part number, which is what feeds are matched on.
  app.patch('/api/admin/parts/:slug', async (req) => {
    const partSlug = z.string().regex(/^[a-z0-9-]{1,120}$/).parse((req.params as { slug: string }).slug);
    const { mpn } = z.object({ mpn: z.string().trim().min(1).max(80).nullable() }).parse(req.body);
    const rows = await db.query('update parts set mpn = $2 where slug = $1 returning id', [partSlug, mpn]);
    if (!rows.length) throw new HttpError(404, `Unknown part: ${partSlug}`);
    return { ok: true };
  });

  // Tell the system which of our parts a retailer SKU is. Future feeds then match it automatically.
  app.post('/api/admin/match', async (req) => {
    const b = matchBody.parse(req.body);
    const retailer = (await db.query<{ id: number }>('select id from retailers where slug = $1', [b.retailer]))[0];
    const part = (await db.query<{ id: number }>('select id from parts where slug = $1', [b.partSlug]))[0];
    if (!retailer) throw new HttpError(404, `Unknown retailer: ${b.retailer}`);
    if (!part) throw new HttpError(404, `Unknown part: ${b.partSlug}`);
    await db.transaction(async (tx) => {
      await tx.query('insert into retailer_products (retailer_id, retailer_sku, part_id) values ($1,$2,$3) on conflict (retailer_id, retailer_sku) do update set part_id = excluded.part_id', [retailer.id, b.retailerSku, part.id]);
      const u = (await tx.query<any>('select * from unmatched_products where retailer_id = $1 and retailer_sku = $2', [retailer.id, b.retailerSku]))[0];
      if (u) {
        const row: FeedRow = { sku: u.retailer_sku, title: u.title, mpn: u.mpn, priceCents: u.price_cents, shippingCents: u.shipping_cents, stock: u.stock, url: u.url };
        await writeOffers(tx, retailer.id, new Map([[part.id, row]]), { created: 0, updated: 0, unchanged: 0 });
        await tx.query('delete from unmatched_products where id = $1', [u.id]);
      }
    });
    return { ok: true };
  });

  // Cases people added from photos. List them with their photos and what the AI said, then approve or reject.
  app.get('/api/admin/cases', async (req) => {
    const q = z.object({ status: z.enum(['pending', 'live', 'rejected']).default('pending'), photos: z.enum(['0', '1']).default('1') }).parse(req.query);
    const rows = await db.query(
      `select p.*, s.ai, s.review_note, s.created_at as submitted_at, s.reviewed_at, u.email as submitted_by_email${q.photos === '1' ? ', s.photos' : ''}
         from parts p join case_submissions s on s.part_id = p.id left join users u on u.id = p.submitted_by
        where p.status = $1 order by s.created_at desc limit 200`,
      [q.status],
    );
    return {
      cases: rows.map((r) => ({
        slug: r.slug, name: r.name, brand: r.brand, type: r.type, mpn: r.mpn, makerUrl: r.maker_url, status: r.status, specs: r.specs,
        ai: r.ai, photos: r.photos, reviewNote: r.review_note, submittedBy: r.submitted_by_email, submittedAt: r.submitted_at, reviewedAt: r.reviewed_at,
      })),
    };
  });

  app.post('/api/admin/cases/:slug/review', async (req) => {
    const partSlug = z.string().regex(/^[a-z0-9-]{1,120}$/).parse((req.params as { slug: string }).slug);
    const b = z
      .object({
        action: z.enum(['approve', 'reject']),
        note: z.string().trim().max(500).optional(),
        // Corrections made while checking. Specs replace the template wholesale and are checked like any case.
        name: z.string().trim().min(1).max(120).optional(),
        brand: z.string().trim().min(1).max(60).optional(),
        specs: z.record(z.unknown()).optional(),
      })
      .parse(req.body);
    const part = (await db.query<{ id: number }>(`select p.id from parts p join case_submissions s on s.part_id = p.id where p.slug = $1`, [partSlug]))[0];
    if (!part) throw new HttpError(404, 'No added case with that slug');
    const specs = b.specs ? specSchemas.case.parse(b.specs) : null;
    await db.transaction(async (tx) => {
      await tx.query(
        `update parts set status = $2, name = coalesce($3, name), brand = coalesce($4, brand), specs = coalesce($5::jsonb, specs) where id = $1`,
        [part.id, b.action === 'approve' ? 'live' : 'rejected', b.name ?? null, b.brand ?? null, specs ? JSON.stringify(specs) : null],
      );
      await tx.query('update case_submissions set review_note = $2, reviewed_at = now() where part_id = $1', [part.id, b.note ?? null]);
    });
    return { ok: true, status: b.action === 'approve' ? 'live' : 'rejected' };
  });

  app.get('/api/admin/ingest-runs', async () => {
    const rows = await db.query(
      `select i.id, r.slug as retailer, i.started_at, i.finished_at, i.status, i.stats, i.error
         from ingest_runs i left join retailers r on r.id = i.retailer_id order by i.id desc limit 50`,
    );
    return { runs: rows };
  });
};
