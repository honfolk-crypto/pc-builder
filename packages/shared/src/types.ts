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
/** Length of a PCIe x16 slot connector on the board (PCI Express CEM spec). */
export const PCIE_X16_MM = 89;
export const SLOT1_MM = 165;
/**
 * A Mini-ITX board's one slot sits about 15 mm above its bottom edge (155 mm below its top). In an ATX case that slot
 * lines up with the case's first slot opening, so the board sits SLOT1_MM - ITX_SLOT_MM below the ATX top edge.
 */
export const ITX_SLOT_MM = 155;
/** Distance from a board's top edge to its first x16 slot position. */
export const slotFromTop = (ff: FormFactor) => (ff === 'ITX' ? ITX_SLOT_MM : SLOT1_MM);
/**
 * Typical socket-centre to first-x16-slot distance (mm) on current boards whose first x16 slot is at position 1:
 * HWCooling measured 80 to 105 mm (most 89 to 96) on AM5, LGA 1700 and LGA 1851 boards, ITX included.
 */
export const SOCKET_TO_SLOT_MM = 92;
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
  /**
   * Thickest radiator plus fans (mm) the maker lists for this position, keyed by fan size ("120" or "140"),
   * because some cases allow more with 120 mm radiators than with 140 mm ones.
   */
  th?: Record<string, number>;
  /** Tallest memory (mm) that clears a radiator of this length here, keyed by radiator length, where the maker says. */
  rh?: Record<string, number>;
  /** 1 for side-panel mounts behind the motherboard tray (the far side, not the glass). Only used with ax 'fh'/'fv'. */
  back?: 1;
  /**
   * 1 for a face-on bracket on the motherboard-tray plane beside the board, facing the glass (the "side" mount of an
   * O11-style dual-chamber case, or the right-side intake of the Montech XR). Fans there sit in the main chamber and
   * breathe through the vented panel on the far side. Only used with ax 'fv'.
   */
  tray?: 1;
  /** The side panel this position needs, when it only exists with that panel (the North's side bracket: mesh). */
  need?: 'mesh';
  /** 1 where the maker says this position can't be used with a vertically mounted graphics card (NR200P left side). */
  nv?: 1;
}

/**
 * How a graphics card sits. 'flat': in the board's x16 slot as usual, fans facing down. 'vertical': on a riser, turned
 * so its fans face the glass, running front to back low in the case. 'upright': on a riser, standing on its end with
 * its length running up the case, as at the front of the Lian Li SUP 01.
 */
export type GpuMountKind = 'flat' | 'vertical' | 'upright';

/** A way to mount the graphics card other than straight into the board's slot. */
export interface GpuMountSpec {
  kind: Exclude<GpuMountKind, 'flat'>;
  /** Longest card that fits this way (mm). Defaults to the case's gp. */
  len?: number;
  /** Thickest card that fits this way (mm), where the maker lists one. */
  th?: number;
  /** 1 if the riser cable and bracket come with the case, 0 if they are bought separately. */
  riser: 0 | 1;
  /** What to buy when riser is 0, e.g. "Lian Li O11D EVO Vertical GPU Kit (O11DE-1X)". */
  kit?: string;
  /** Tallest CPU air cooler that still fits with the card mounted this way (mm), when lower than the case's usual limit. */
  cc?: number;
  /** 1 to show the card this way unless the user picks another (the NR200P comes with its riser and shows the card on edge). */
  def?: 1;
  /** Upright cards: the rear face of the card (x) and its lower end (y), case mm. Vertical cards: the top edge (y). */
  x?: number;
  y?: number;
}

/** What a case's outside panels are made of, for drawing it. */
export type CasePanel = 'mesh' | 'glass' | 'solid' | 'wood';

/**
 * How a case looks from outside, so the 3D model can resemble the real one. Read from the maker's product photos and
 * reviews. Cases without it are drawn the generic way (mesh front, or glass front on dual-chamber cases).
 */
export interface CaseLook {
  /**
   * Colours: [name, panel colour, wood colour where the front has wood]. Catalogue cases list only their own colour
   * (each colour is its own item, see colourItems.ts); cases added from photos may list several, the first shown first.
   */
  col: [string, string, string?][];
  /**
   * Which of col the part's picture shows (index), when it isn't the first. The 3D view starts in this colour so the
   * picture and the model agree.
   */
  pic?: number;
  /** Front panel. 'wood': wooden slats over mesh. 'solid': a closed panel (see gap). */
  fr: CasePanel;
  /** Side panels sold for the main (window) side, the usual one first. */
  sd: ('glass' | 'mesh' | 'solid')[];
  /** Top panel. */
  tp: 'mesh' | 'solid' | 'glass';
  /** 'mesh' when the far side panel (behind the motherboard tray) is perforated for fans mounted there (SUP 01). */
  bk?: 'mesh';
  /**
   * Where a glass front meets the glass side: 'pano' with no pillar, 'angle' with a narrow 45° glass strip (HYTE),
   * 'curve' with bent glass. Left out when there is a normal frame corner.
   */
  cn?: 'pano' | 'angle' | 'curve';
  /** 1 if a closed front breathes through slots down its edges (Define, NR200). */
  gap?: 1;
  /** 1 if the mesh front is folded into angled facets (Meshify). */
  fold?: 1;
  /** Wood trim round the front and top edges, in the colours from col. */
  trim?: 1;
  /** Built-in lighting: strips down the front edges, or along the base. */
  led?: 'edges' | 'base';
  /** Height (mm) of a closed band across the bottom of the front and side (SUP 01). */
  base?: number;
  /**
   * Front details measured from the maker's straight-on front photo, drawn over a closed front (retro cases): drive
   * bays, a floppy drive, slatted vents, the I/O strip. Left out for ordinary fronts.
   */
  face?: FrontPart[];
  /** Height (mm) of a closed band along the bottom of the main side, under the glass, with a slatted vent at its rear end (Thermaltake Retro). */
  sb?: number;
  /** 1 if the front's edges are ribbed and the ribs wrap round onto the side panels (SilverStone FLP02). */
  rib?: 1;
  /** Where this was checked. */
  ref: string;
}

/**
 * One detail on a case front, in mm: u across from the glass-side edge (the left as you face the front), y down from
 * the top, w wide, h tall.
 * 'plate': a raised plain panel. 'odd': an optical-drive style bay with an eject button. 'fdd': a 3.5" floppy drive.
 * 'bay': a 5.25" bay cover with a floppy slot and lever. 'slats': a vent of slats over a dark backing, running across
 * ('h', the default) or up and down ('v'). 'io': the strip of buttons and ports. 'ctl': a grey control panel with a red
 * power switch, round buttons and a two-digit display.
 */
export interface FrontPart {
  k: 'plate' | 'odd' | 'fdd' | 'bay' | 'slats' | 'io' | 'ctl';
  u: number;
  y: number;
  w: number;
  h: number;
  /** Slat direction for 'slats'. */
  d?: 'h' | 'v';
}

export interface CaseSpecs {
  /** Outside appearance, for the 3D model. */
  look?: CaseLook;
  D: number;
  W: number;
  H: number;
  ff: FormFactor[];
  /** Max GPU length (mm). */
  gp: number;
  /** Lower GPU limits when a radiator is fitted: key "zoneId:radiatorLength". */
  gpRad?: Record<string, number>;
  /** Other ways the graphics card can be mounted (vertical bracket, upright front mount). */
  gm?: GpuMountSpec[];
  /** 1 if the card can't plug straight into the board and must use one of the mounts in gm. */
  noFlat?: 1;
  /** Max CPU air cooler height (mm). */
  cc: number;
  psu: {
    t: string[];
    len: number;
    sfx?: number;
    pos: string;
    /**
     * Where the preview draws the power supply when it isn't at the bottom rear (under a shroud or behind the tray):
     * 'front' lies flat at the bottom front with no shroud (ASUS AP201); 'front-up' stands against the front panel,
     * above the graphics card (Lian Li A3-mATX).
     */
    at?: 'front' | 'front-up';
    /** For 'front-up': how far below the case top the power supply starts (mm); 60 when left out. */
    y?: number;
  };
  lay: 'std' | 'dual' | 'itx';
  bd: { x: number; y: number };
  /**
   * Depth (mm) of the space behind the motherboard tray, from the far side panel, where the case puts fans or a
   * radiator there (SUP 01: about 100 mm). Left out: the usual cable space, or the dual-chamber rear chamber.
   */
  tz?: number;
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
  /**
   * Measured distance (mm) from the centre of the CPU socket to the centre of the first x16 slot, from a review that
   * measured it. Slots sit at fixed ATX positions, so the preview moves the socket to match. Leave it out when unknown.
   */
  sd?: number;
  /**
   * How the board looks, from the maker's product pictures, for the 3D view: the circuit board colour and the colour
   * of the heatsinks and covers (VRM, rear I/O, chipset, M.2). Left out when not checked; the 3D view then draws black.
   */
  look?: MoboLook;
}
export interface MoboLook {
  pcb: 'black' | 'white';
  hs: 'black' | 'grey' | 'silver' | 'white';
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
  /**
   * AIO radiator's real length (mm) from the maker, end tanks included: about 35 to 42 mm more than r (a "360" is
   * 394 to 402 mm). Left out when the maker doesn't publish it; the preview then draws typical 18 mm tanks.
   */
  rl?: number;
  /** AIO radiator thickness (mm), from the maker. Most are 27 mm; left out when not checked. */
  t?: number;
  /** Thickness of the AIO's own fans (mm) when not the usual 25 mm. */
  ft?: number;
  /** Heat the maker says it can handle, in watts. Left out when the maker doesn't publish one. */
  tdp?: number;
  /** CPU sockets the maker lists. LGA1851 uses the same mounting as LGA1700. Left out if not checked. */
  sk?: string[];
  /**
   * Air coolers whose front fan hangs over the memory slots: the tallest memory (mm) it clears in its standard
   * position. Taller memory means sliding the fan up, which makes the cooler taller by the difference. Left out when
   * the maker says it never covers the memory, or hasn't been checked.
   */
  rc?: number;
  /** AIOs with a screen on the pump: its shape, size and pixels, from the maker. Left out when there is no screen. */
  lcd?: PumpScreen;
  /** The AIO pump block as seen from the glass side, from the maker's dimensions. Left out when not checked. */
  pump?: PumpBlock;
  /** Air coolers: how the cooler looks, for the 3D view. Left out when not checked (drawn as a plain single tower). */
  air?: AirLook;
  /** AIOs sold in white: 'white' draws the pump, radiator and tube sleeves white. Left out for black. */
  fin?: 'white';
}

/**
 * How an air cooler looks. tw: towers of fins (1 or 2), or 'down' for a top-down cooler whose fan blows onto the
 * board. fans: the size (mm) of each fan in the box: on a single tower the first sits at the front and the second at
 * the back; on a dual tower the first sits between the towers and the second at the front. col: fins and top cover,
 * 'alu' (bare aluminium, as Noctua), 'alu-black' (aluminium fins under a black top cover), 'black' or 'white'.
 * fc: fan look, 'noctua' (beige frame, brown blades), 'black', 'white', 'grey' or 'argb' (black with a lit ring).
 * scr: 1 when the top cover has a temperature display.
 */
export interface AirLook {
  tw: 1 | 2 | 'down';
  fans: number[];
  col: 'alu' | 'alu-black' | 'black' | 'white';
  fc: 'noctua' | 'black' | 'white' | 'grey' | 'argb';
  scr?: 1;
}

/**
 * A screen on an AIO pump. sh: 'round' (NZXT Kraken, HydroShift LCD-C), 'square' (Galahad II LCD, HydroShift LCD-S) or
 * 'rect' (a wider-than-tall panel, as on the Thermalright Frozen Warframe). in: the size the maker quotes in inches,
 * which is the diameter of a round screen and the diagonal of a square or rectangular one. px: [width, height] pixels.
 */
export interface PumpScreen {
  sh: 'round' | 'square' | 'rect';
  in: number;
  px: [number, number];
  /**
   * 1 for a curved panel that wraps round a rounded corner of the block, from the face towards the glass onto a side
   * (TRYX Panorama, Thermalright Wonder Vision, Lian Li HydroShift II OLED Curved, Thermaltake MAGCurve). in and px are
   * for the whole panel; about half of it faces the glass.
   */
  curve?: 1;
  /** 2 for two panels side by side (TRYX Stage). in and px are for each panel. */
  n?: 2;
}

/**
 * An AIO pump block: round or square, w mm across (and d mm the other way on a square block), h mm tall off the CPU.
 * On screen AIOs whose head is bigger than the pump (a screen on a bracket or stand) it is the whole head. est: 1 when
 * the maker doesn't publish the size and it was read off the maker's photos.
 */
export interface PumpBlock {
  sh: 'round' | 'square';
  w: number;
  d?: number;
  h?: number;
  est?: 1;
}

/** What the pump screen shows in the preview. Saved with the build. */
export interface LcdChoice {
  /** stock: the cooler's own default screen (screen AIOs drawn in their own look; the default for them). */
  show: 'stock' | 'temp' | 'image' | 'text' | 'off';
  /** Accent colour for the temperature gauge and text. */
  color: string;
  /** A small picture (JPEG data URL) when show is 'image'. */
  image?: string;
  /** Up to 14 characters when show is 'text'. */
  text?: string;
  /**
   * Builds saved before colours were separate items: which of the cooler's colours was picked (index). Read once when
   * the build is opened (see withColourItems) and not saved again.
   */
  finish?: number;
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
  /** Height of a stick off the board (mm), from the maker or a measured review. Matters under top radiators and big air coolers. */
  ht?: number;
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
  /** Thickness in mm (the card's cooler, front to back of the slot covers), where the maker lists it. */
  th?: number;
  /** Height in mm across the slot (from the slot to the top of the cooler), where the maker lists it. */
  h?: number;
  /** Fans on the cooler, from the maker's pictures. Left out when not checked (the 3D view guesses from the length). */
  fans?: number;
  /** Lighting the card has: 'rgb' (an RGB bar or logo) or 'white' (a white-lit logo or bar). Left out when it has none. */
  led?: 'rgb' | 'white';
  /** 1 for NVIDIA Founders Edition cards: two fans at the ends blowing straight through the card. */
  fe?: 1;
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
  /**
   * One-piece frames (TRYX FOBR 360, Formula V Air Fusion 3): the number of fans the single frame holds. It only fits a
   * position that takes exactly that many fans of its size in a row.
   */
  uni?: number;
  /** Top speed in rpm. */
  rpm?: number;
  /** Top airflow in CFM. */
  cfm?: number;
  /** Lighting: "ARGB" (addressable, 5 V 3-pin) or "RGB". Absent means no lighting. */
  led?: 'ARGB' | 'RGB';
  /** How it connects, e.g. "4-pin PWM". */
  conn?: string;
  /**
   * 1 for reverse-blade fans: air goes in at the strut side and out at the open blade side, the opposite of a standard
   * fan, so the good-looking blade side can face into the case on a bottom or side intake.
   */
  rev?: 1;
  /**
   * Frame colours the maker sells this fan in, as the fan editor offers them (Lian Li's "B" and "W" codes, TRYX's
   * black and white pages...). Left out when not checked: the fan editor then offers no colour choice.
   */
  col?: ('Black' | 'White' | 'Red' | 'Grey')[];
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
  /** What to change to sort it out, in plain words. */
  fix?: string;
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
export interface SavedFanSlot { on: boolean; color: 'Black' | 'White' | 'Red' | 'Grey'; rgb: 'none' | 'static' | 'rainbow'; glow: string }
export interface SavedFanZone { size: number; dir: 'in' | 'out'; slots: SavedFanSlot[]; shift?: number; model?: string }

/** The document stored for a saved build. */
export interface BuildData {
  parts: Partial<Record<Category, string | null>>;
  /** Extra storage drives beyond parts.stor. Older saved builds don't have it. */
  extraStor?: string[];
  radPos: string | null;
  /** Which end of the radiator the tubes come out of. Older saved builds don't have it. */
  radTubes?: TubeEnd | null;
  /** How the graphics card is mounted. Older saved builds don't have it (the case's default is used). */
  gpuMount?: GpuMountKind | null;
  fans: Record<string, SavedFanZone>;
  /** What the AIO pump screen shows. Older saved builds don't have it. */
  lcd?: LcdChoice;
  /** Format version (BUILD_DATA_VERSION). Older saved builds don't have it. */
  v?: number;
}
