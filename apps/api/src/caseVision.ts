import type { CaseFacts } from '@pcbuilder/shared';
import { caseFactsSchema } from './caseFacts';

/**
 * Reads photos of a PC case with Google's Gemini (free tier) and works out which case it is and its specs.
 *
 * Gemini looks at the photos, names the make and model when it can, and gives the maker's published figures: from a
 * live Google Search where the key allows it, otherwise from what the model already knows. When it can't name the exact case it
 * estimates the size from the photos, using the user's own measurement for scale if they gave one, and says which
 * numbers are guesses.
 *
 * The answer is only ever a starting point: the user checks every number on the form before saving, and the case
 * stays "not checked" until an admin approves it.
 */

export interface Photo {
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  /** Base64, no data: prefix. */
  data: string;
}

export interface AnalyseInput {
  photos: Photo[];
  /** Whatever the user already knows, e.g. "Lian Li, says Lancool on the front". */
  hint?: string;
  /** The case height the user measured, in mm, to give the photos a scale. */
  heightMm?: number;
}

export interface CaseAnalysis {
  identified: { brand: string | null; model: string | null; confidence: 'exact' | 'likely' | 'unsure' };
  /** Plain-English summary of how it worked the case out. */
  summary: string;
  facts: CaseFacts;
  /** Fact names that are estimates rather than published figures, e.g. ["D", "gp", "mounts"]. */
  estimated: string[];
  /** Pages Google Search found. */
  sources: { title: string; url: string }[];
}

export interface VisionConfig {
  apiKey: string;
  model: string;
  /**
   * Live Google Search lookups. 'auto' tries with search and, if Google refuses it (new free-tier keys don't get
   * search on current models), carries on without it from then on. The model then uses what it already knows.
   */
  search?: 'auto' | 'on' | 'off';
  fetchImpl?: typeof fetch;
}

export class VisionError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const FIELD_HELP = `{
  "identified": { "brand": string|null, "model": string|null, "confidence": "exact"|"likely"|"unsure" },
  "summary": string,            // 1-3 plain sentences: what in the photos identified it, where the numbers came from
  "estimated": string[],        // names of the facts below that are your estimates rather than published figures
  "facts": {
    "name": string,             // model name without the brand, e.g. "Lancool 216"
    "brand": string,            // e.g. "Lian Li"; "Unknown" if you cannot tell
    "mpn": string|null,         // maker part number if published
    "D": number, "W": number, "H": number,   // outside depth (front to back), width, height in mm
    "ff": ("EATX"|"ATX"|"mATX"|"ITX")[],     // motherboard sizes supported
    "gp": number,               // max graphics card length, mm
    "cc": number,               // max CPU air cooler height, mm
    "psu": { "t": ("ATX"|"SFX"|"SFX-L")[], "len": number },  // PSU types and max PSU length, mm
    "layout": "std"|"dual",     // "dual" = PSU in a separate chamber behind the motherboard (fish-tank style); else "std"
    "mounts": {                 // leave a position out if it has no fan mounts
      "front":     { "fans": { "120": number, "140": number }, "rad": number[] },  // on a dual-chamber case: the side intake next to the board
      "top":       { "fans": {...}, "rad": number[] },
      "rear":      { "fans": {...}, "rad": number[] },
      "bottom":    { "fans": {...}, "rad": number[] },   // fans on the floor or on top of the PSU shroud
      "sidepanel": { "fans": {...}, "rad": number[] }    // fans mounted face-on on the side panel, if any
    },                          // fan keys are sizes in mm (80, 92, 120, 140, 160, 180, 200) -> how many fit; rad = radiator lengths (120,140,240,280,360,420,480)
    "included": [ { "pos": "front"|"top"|"rear"|"bottom"|"sidepanel", "count": number, "size": number } ],  // fans in the box
    "notes": string[],          // up to 4 short facts a builder would want, e.g. "Up to 6 SSDs"
    "source": { "label": string, "url": string } | null   // the maker's spec page you used (https), or null
  }
}`;

function prompt(input: AnalyseInput, search: boolean): string {
  return [
    'You are helping someone add a PC case to a PC part picker website. The attached photos all show the same PC case.',
    '1. Identify the exact make and model. Look for logos, the front panel pattern, the I/O ports, the glass, feet, labels and any box art.',
    search
      ? '2. Use Google Search to find the maker\'s official specification page for that exact model (and variant, e.g. RGB or non-RGB) and copy the published figures. Prefer the maker\'s site over shops and reviews.'
      : '2. Give the figures the maker publishes for that exact model (and variant, e.g. RGB or non-RGB), from what you know of its specification page. Only treat a figure as published if you are confident of it; otherwise estimate it and list it in "estimated".',
    '3. If you cannot identify it with confidence, estimate every figure from the photos: judge proportions against standard parts you can see (a 120 mm fan is 120 mm square, PCIe slot covers are 20.32 mm apart, an ATX board is 305 x 244 mm).',
    input.heightMm ? `   The user measured the case at ${Math.round(input.heightMm)} mm tall. Use that for scale.` : '',
    input.hint ? `The user says: "${input.hint.replace(/"/g, "'")}"` : '',
    'Be honest: set confidence to "exact" only when you are sure of the model and found its spec page, "likely" when you have a strong guess, otherwise "unsure". List in "estimated" every fact you did not take from a published spec sheet.',
    'Reply with ONLY one JSON object, no other text, in this shape:',
    FIELD_HELP,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Pull the first JSON object out of the model's reply (it may wrap it in a code fence or add a sentence). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1]! : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new VisionError(502, 'The AI did not return case details. Try clearer photos, or fill in the form yourself.');
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    throw new VisionError(502, 'The AI returned details we could not read. Try again, or fill in the form yourself.');
  }
}

/** A typical ATX mid tower, used for any figure the AI left out or got into an impossible shape. */
export const DEFAULT_FACTS: CaseFacts = {
  name: 'Unknown case',
  brand: 'Unknown',
  mpn: null,
  D: 450,
  W: 230,
  H: 470,
  ff: ['ATX', 'mATX', 'ITX'],
  gp: 360,
  cc: 165,
  psu: { t: ['ATX'], len: 180 },
  layout: 'std',
  mounts: { front: { fans: { '120': 3, '140': 2 }, rad: [240, 280, 360] }, top: { fans: { '120': 3, '140': 2 }, rad: [240, 280] }, rear: { fans: { '120': 1 }, rad: [] } },
  included: [],
  notes: [],
  source: null,
};

/** Check each fact on its own, so one bad figure from the AI doesn't throw away the rest. */
export function salvageFacts(raw: unknown): { facts: CaseFacts; defaulted: string[] } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const shape = caseFactsSchema.shape;
  const out: Record<string, unknown> = {};
  const defaulted: string[] = [];
  for (const key of Object.keys(shape) as (keyof typeof shape)[]) {
    const parsed = shape[key].safeParse(r[key]);
    if (parsed.success && parsed.data !== undefined) out[key] = parsed.data;
    else {
      out[key] = DEFAULT_FACTS[key as keyof CaseFacts];
      if (key !== 'mpn' && key !== 'source' && key !== 'notes' && key !== 'included') defaulted.push(key);
    }
  }
  return { facts: caseFactsSchema.parse(out) as CaseFacts, defaulted };
}

const CONF = ['exact', 'likely', 'unsure'] as const;
const str = (v: unknown, max = 600) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** Turn the model's reply text and search sources into a checked analysis. */
export function parseAnalysis(text: string, sources: { title: string; url: string }[]): CaseAnalysis {
  const raw = extractJson(text) as Record<string, any>;
  const { facts, defaulted } = salvageFacts(raw.facts);
  const id = raw.identified ?? {};
  const confidence = CONF.includes(id.confidence) ? id.confidence : 'unsure';
  const estimated = [...new Set([...(Array.isArray(raw.estimated) ? raw.estimated.filter((x: unknown) => typeof x === 'string').map((x: string) => x.slice(0, 20)) : []), ...defaulted])].slice(0, 20);
  return {
    identified: { brand: str(id.brand, 60), model: str(id.model, 100), confidence },
    summary: str(raw.summary) ?? '',
    facts,
    estimated,
    sources,
  };
}

/** Set once Google refuses search for this key, so later requests don't pay for a refused try first. */
let searchRefused = false;
export const resetSearchMemo = () => { searchRefused = false; };

/** Ask Gemini about the photos. Throws VisionError with a message that can be shown to the user. */
export async function analyseCasePhotos(input: AnalyseInput, cfg: VisionConfig): Promise<CaseAnalysis> {
  const mode = cfg.search ?? 'auto';
  const useSearch = mode === 'on' || (mode === 'auto' && !searchRefused);
  try {
    return await callGemini(input, cfg, useSearch);
  } catch (err) {
    // Free-tier keys are refused search with a quota error (429) or a bad request (400). Try once without it.
    if (mode === 'auto' && useSearch && err instanceof SearchRefused) {
      searchRefused = true;
      return callGemini(input, cfg, false);
    }
    if (err instanceof SearchRefused) throw new VisionError(err.httpStatus === 429 ? 429 : 502, err.message);
    throw err;
  }
}

class SearchRefused extends VisionError {
  constructor(public httpStatus: number) {
    super(502, httpStatus === 429 ? 'The free AI allowance is used up for now. Try again later, or fill in the form yourself.' : `The AI service returned an error (${httpStatus}). Try again, or fill in the form yourself.`);
  }
}

async function callGemini(input: AnalyseInput, cfg: VisionConfig, search: boolean): Promise<CaseAnalysis> {
  const doFetch = cfg.fetchImpl ?? fetch;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt(input, search) }, ...input.photos.map((p) => ({ inline_data: { mime_type: p.mime, data: p.data } }))] }],
    ...(search ? { tools: [{ google_search: {} }] } : {}),
    // Without tools Gemini can be told to answer in JSON only. With search it can't, so the reply is parsed leniently.
    generationConfig: {
      temperature: 0.2,
      // Gemini 3 models think at length by default, which took over a minute per case in testing. Low is about 30 s.
      ...(/^gemini-3/.test(cfg.model) ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
      ...(search ? {} : { responseMimeType: 'application/json' }),
    },
  };
  let res: Response;
  try {
    res = await doFetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(100_000),
    });
  } catch {
    throw new VisionError(502, 'Could not reach the AI service. Try again in a minute.');
  }
  if (search && (res.status === 429 || res.status === 400)) throw new SearchRefused(res.status);
  if (res.status === 429) throw new VisionError(429, 'The free AI allowance is used up for now. Try again later, or fill in the form yourself.');
  if (res.status === 404) throw new VisionError(502, `The AI model "${cfg.model}" is not available to this key. Set GEMINI_MODEL to a current model.`);
  if (!res.ok) throw new VisionError(502, `The AI service returned an error (${res.status}). Try again, or fill in the form yourself.`);
  const data = (await res.json()) as any;
  const cand = data?.candidates?.[0];
  const text: string = (cand?.content?.parts ?? []).map((p: any) => (typeof p?.text === 'string' && !p.thought ? p.text : '')).join('');
  if (!text) throw new VisionError(502, cand?.finishReason === 'SAFETY' ? 'The AI would not read these photos. Try different ones.' : 'The AI gave no answer. Try again, or fill in the form yourself.');
  const sources: { title: string; url: string }[] = [];
  for (const ch of cand?.groundingMetadata?.groundingChunks ?? []) {
    const u = ch?.web?.uri;
    if (typeof u === 'string' && /^https:\/\//.test(u) && sources.length < 6) sources.push({ title: String(ch.web.title ?? u).slice(0, 120), url: u });
  }
  return parseAnalysis(text, sources);
}
