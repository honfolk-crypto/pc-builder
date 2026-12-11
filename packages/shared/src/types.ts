export type Category = 'case' | 'mobo' | 'cpu' | 'cool' | 'ram' | 'gpu' | 'stor' | 'psu' | 'fan' | 'os' | 'mon';

export const CATEGORIES: { key: Category; label: string }[] = [
  { key: 'case', label: 'Case' },
  { key: 'mobo', label: 'Motherboard' },
  { key: 'cpu', label: 'CPU' },
  { key: 'cool', label: 'CPU Cooler' },
  { key: 'ram', label: 'Memory' },
  { key: 'gpu', label: 'Video Card' },
  { key: 'stor', label: 'Storage' },
  { key: 'psu', label: 'Power Supply' },
  { key: 'fan', label: 'Case Fans' },
  { key: 'os', label: 'Operating System' },
  { key: 'mon', label: 'Monitor' },
];

/** All category keys, in display order. */
export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key) as [Category, ...Category[]];

export type FormFactor = 'EATX' | 'ATX' | 'mATX' | 'ITX';
export const FORM_FACTOR_LABEL: Record<FormFactor, string> = {
  EATX: 'E-ATX',
  ATX: 'ATX',
  mATX: 'mATX',
  ITX: 'Mini-ITX',
};
/** Board footprint in mm as drawn from the glass side: [depth, height]. */
/**
 * Expansion slots sit at fixed ATX positions 20.32 mm (0.8 in) apart. microATX keeps positions 1-4 and Mini-ITX keeps
 * position 1, so a slot is at the same height on every board size. SLOT1_MM is the approximate distance from the
 * board's top edge to the position-1 slot.
 */
export const SLOT_PITCH_MM = 20.32;
export const SLOT1_MM = 165;
export const MAX_SLOTS: Record<FormFactor, number> = { EATX: 7, ATX: 7, mATX: 4, ITX: 1 };

export const BOARD_SIZE: Record<FormFactor, [number, number]> = {
  EATX: [277, 305],
  ATX: [244, 305],
  mATX: [244, 244],
  ITX: [170, 170],
};

/**
 * A fan or radiator mounting position. Coordinates are mm in the case's own frame:
 * x runs from the rear (0) to the front (depth), y from the top (0) to the bottom (height).
 * ax: 'v'/'h' = edge-on slab stack, 'fh'/'fv' = face-on row/column (side-panel mounts).
 */
/** The end of a radiator its tubes leave from: top or bottom on an upright radiator, front or rear on a flat one. */
export type TubeEnd = 'top' | 'bottom' | 'front' | 'rear';

export interface Zone {
  id: string;
  label: string;
  ax: 'v' | 'h' | 'fh' | 'fv';
  x: number;
  y: number;
  w?: number;
  h?: number;
  from: string;
  /** Unit vector pointing into the case. */
  inw: [number, number];
  /** Default airflow direction. */
  dir: 'in' | 'out';
  /** Fan size (mm) to number of fans that fit, e.g. {"120": 3, "140": 2}. */
  opts: Record<string, number>;
  /** Radiator lengths (mm) this position supports. */
  rad: number[];
  /** Per radiator length warnings, e.g. memory clearance. */
  rn?: Record<string, string>;
}

export interface CaseSpecs {
  D: number;
  W: number;
  H: number;
  ff: FormFactor[];
  /** Max GPU length (mm). */
  gp: number;
  /** Lower GPU limits when a radiator is fitted: key "zoneId:radiatorLength". */
  gpRad?: Record<string, number>;
  /** Max CPU air cooler height (mm). */
  cc: number;
  psu: { t: string[]; len: number; sfx?: number; pos: string };
  lay: 'std' | 'dual' | 'itx';
  bd: { x: number; y: number };
  zones: Zone[];
  /** Starter fans: [zoneId, count, size, style?]. */
  stock: [string, number, number, string?][];
  /** 1 if the starter layout is the fans verified as included in the box. */
  sv: 0 | 1;
  inc: string;
  notes: string[];
  src: [string, string];
}
export interface MoboSpecs {
  ff: FormFactor;
  sk: string;
  mem: string;
  /** Memory slots. */
  ram: number;
  /** Optional detail, shown in lists. */
  chipset?: string;
  /** M.2 slots for SSDs. */
  m2?: number;
  /** 1 if Wi-Fi is built in. */
  wifi?: 0 | 1;
  /**
   * Which ATX expansion-slot position (1 = closest to the CPU) holds the first full-length x16 slot, read from the
   * maker's board layout. Leave it out when not checked; the preview then assumes position 1.
   */
  pcie?: number;
}
/**
 * tdp: the power figure used for cooler and PSU checks. AMD: the rated TDP. Intel: Maximum Turbo Power (PL2),
 * because that is what the cooler really has to handle.
 */
export interface CpuSpecs {
  tdp: number;
  sk: string;
  cores?: number;
  threads?: number;
  /** Clock speeds in GHz (Intel: performance cores). */
  base?: number;
  boost?: number;
  /** L3 cache in MB. */
  l3?: number;
  /** 1 if the CPU has built-in graphics (so it can run without a video card). */
  igpu?: 0 | 1;
}
/** Air coolers set h (height mm); AIOs set r (radiator length mm). Part.type is 'Air' or 'AIO'. */
export interface CoolSpecs {
  h?: number;
  r?: number;
  /** Heat the maker says it can handle, in watts. Left out when the maker doesn't publish one. */
  tdp?: number;
  /** CPU sockets the maker lists. LGA1851 uses the same mounting as LGA1700. Left out if not checked. */
  sk?: string[];
}
export interface RamSpecs {
  gb: number;
  /** Number of sticks in the kit. */
  k: number;
  c: string;
  rgb: 0 | 1;
  mem: string;
  /** Rated speed in MT/s, e.g. 6000. */
  speed?: number;
  /** CAS latency, e.g. 30. */
  cas?: number;
}
export interface GpuSpecs {
  /** Length in mm. */
  l: number;
  /** Board power in watts (the card maker's figure where given, otherwise the chip's reference power). */
  tdp: number;
  c: string;
  /** Graphics chip, e.g. "GeForce RTX 5070". */
  chip?: string;
  /** Video memory in GB. */
  vram?: number;
  /** Power supply wattage the card's maker recommends. */
  psu?: number;
}
export interface StorSpecs {
  cap: string;
  /** 1 = M.2 NVMe, 0 = 2.5"/3.5" SATA. */
  m: 0 | 1;
  /** Interface, e.g. "PCIe 4.0" or "SATA". */
  if?: string;
}
export interface PsuSpecs {
  ff: 'ATX' | 'SFX' | 'SFX-L';
  w: number;
  /** Depth in mm (the dimension the case limit refers to). */
  len: number;
  /** 80 Plus rating, e.g. "Gold". */
  eff?: 'White' | 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Titanium';
  /** Cable style: "Full", "Semi" or "None" (fixed cables). */
  mod?: 'Full' | 'Semi' | 'None';
}

/** Case fans bought separately. Checked against the case's fan mounts. */
export interface FanSpecs {
  /** Fan size in mm (the mount it needs), e.g. 120 or 140. */
  size: number;
  /** Fans in the box. */
  n: number;
  /** Frame thickness in mm, when not the usual 25 mm. */
  t?: number;
  /** Top speed in rpm. */
  rpm?: number;
  /** Top airflow in CFM. */
  cfm?: number;
  /** Lighting: "ARGB" (addressable, 5 V 3-pin) or "RGB". Absent means no lighting. */
  led?: 'ARGB' | 'RGB';
  /** How it connects, e.g. "4-pin PWM". */
  conn?: string;
}

/** Operating systems don't affect compatibility; these fields are for display and filtering. */
export interface OsSpecs {
  /** "Windows" or "Linux". */
  fam: 'Windows' | 'Linux';
  /** Edition, e.g. "Home", "Pro" or "Desktop LTS". */
  ed: string;
  /** How it is sold, e.g. ["Download", "USB"]. */
  media?: string[];
}

/** Monitors don't affect compatibility; these fields are for display and filtering. */
export interface MonSpecs {
  /** Screen size in inches (diagonal). */
  in: number;
  /** Resolution as width and height in pixels. */
  res: [number, number];
  /** Highest refresh rate in Hz. */
  hz: number;
  panel: 'IPS' | 'VA' | 'TN' | 'OLED' | 'Mini-LED';
  /** 1 if the screen is curved. */
  curve?: 0 | 1;
}

export interface Part<S = Record<string, unknown>> {
  id?: number;
  slug: string;
  category: Category;
  name: string;
  brand: string;
  type: string | null;
  mpn?: string | null;
  specs: S;
  samplePriceCents: number | null;
  /** Product picture: a path such as /parts/<slug>.jpg (see `npm run images`) or an https URL. */
  image?: string | null;
  /** The maker's product or spec page. */
  makerUrl?: string | null;
  /** Barcode (EAN/UPC). Optional; used to look up pictures when there is no MPN. */
  gtin?: string | null;
  /**
   * 'live' for catalogue parts. Cases users add from photos start 'pending': only the person who added them sees
   * them in lists (anyone can still open a build that uses one) until someone approves them. Absent means live.
   */
  status?: PartStatus;
}

export type PartStatus = 'live' | 'pending' | 'rejected';

export type Stock = 'in' | 'out' | 'unknown';

export interface Offer {
  retailer: string;
  retailerSlug?: string;
  priceCents: number;
  shippingCents: number | null;
  stock: Stock;
  url: string | null;
  note: string | null;
  checkedAt: string;
}

export interface Problem {
  /** Categories involved, used to show the warning against the right rows. */
  categories: Category[];
  message: string;
}

export type BuildSelection = Partial<Record<Category, string | null>>;

/** Cheapest in-stock offer for a part (stock "unknown" counts as available). */
export interface BestOffer {
  priceCents: number;
  retailer: string;
  retailerSlug: string;
  url: string | null;
  checkedAt: string;
}

/** A part as returned by the API, with its best price. */
export interface PartDto extends Part {
  best: BestOffer | null;
  offerCount: number;
}

/** The fan layout stored with a saved build. */
export interface SavedFanSlot { on: boolean; color: 'Black' | 'White' | 'Red'; rgb: 'none' | 'static' | 'rainbow'; glow: string }
export interface SavedFanZone { size: number; dir: 'in' | 'out'; slots: SavedFanSlot[]; shift?: number }

/** The document stored for a saved build. */
export interface BuildData {
  parts: Partial<Record<Category, string | null>>;
  /** Extra storage drives beyond parts.stor. Older saved builds don't have it. */
  extraStor?: string[];
  radPos: string | null;
  /** Which end of the radiator the tubes come out of. Older saved builds don't have it. */
  radTubes?: TubeEnd | null;
  fans: Record<string, SavedFanZone>;
}
