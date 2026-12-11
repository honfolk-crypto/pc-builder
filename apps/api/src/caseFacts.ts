import { FAN_SIZES, MOUNT_KEYS, RAD_SIZES, type CaseFacts } from '@pcbuilder/shared';
import { z } from 'zod';

const mm = (min: number, max: number) => z.coerce.number().min(min).max(max);
const mount = z.object({
  fans: z.record(z.coerce.number().int().min(0).max(12)).transform((f) => {
    const out: Record<string, number> = {};
    for (const [k, n] of Object.entries(f)) if (FAN_SIZES.includes(Number(k) as (typeof FAN_SIZES)[number]) && n > 0) out[String(Number(k))] = n;
    return out;
  }),
  rad: z.array(z.coerce.number().int()).max(10).transform((r) => r.filter((x) => RAD_SIZES.includes(x as (typeof RAD_SIZES)[number]))),
});

/** The facts about a case, as the add-a-case form sends them (and as the AI answer is checked against). */
export const caseFactsSchema = z.object({
  name: z.string().trim().min(1).max(100),
  brand: z.string().trim().min(1).max(60),
  mpn: z.string().trim().max(80).nullable().optional(),
  D: mm(150, 800),
  W: mm(100, 800),
  H: mm(150, 900),
  ff: z.array(z.enum(['EATX', 'ATX', 'mATX', 'ITX'])).min(1).max(4),
  gp: mm(100, 600),
  cc: mm(30, 250),
  psu: z.object({ t: z.array(z.enum(['ATX', 'SFX', 'SFX-L'])).min(1).max(3), len: mm(80, 400) }),
  layout: z.enum(['std', 'dual']),
  mounts: z.object(Object.fromEntries(MOUNT_KEYS.map((k) => [k, mount.optional()])) as Record<(typeof MOUNT_KEYS)[number], z.ZodOptional<typeof mount>>),
  included: z.array(z.object({ pos: z.enum(MOUNT_KEYS), count: z.coerce.number().int().min(1).max(12), size: z.coerce.number().int().min(40).max(250) })).max(10).default([]),
  notes: z.array(z.string().trim().max(200)).max(8).default([]),
  source: z.object({ label: z.string().trim().max(120), url: z.string().trim().max(500).regex(/^https:\/\/\S+$/, 'source url must be https') }).nullable().default(null),
});

export const checkFacts = (v: unknown): CaseFacts => caseFactsSchema.parse(v) as CaseFacts;
