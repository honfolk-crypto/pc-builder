import type { BuildData } from '@pcbuilder/shared';
import type { SavedBuild } from '../api';
import { toBuildData, type BuilderState } from '../store';

/** The build on screen, kept while the visitor looks at other pages (products, gallery) in the same tab. */
export interface Draft {
  /** The builder address it belongs to, such as / or /b/abc123. */
  path: string;
  state: BuilderState;
  name: string;
  saved: { slug: string; owned: boolean } | null;
  savedBuild: SavedBuild | null;
}

/**
 * The same build as kept in this browser between visits, so parts picked and never saved are still there after the
 * tab is closed. Only part slugs are kept: prices and specs are looked up fresh when it is put back.
 */
export interface StoredDraft {
  v: 1;
  path: string;
  name: string;
  saved: { slug: string; owned: boolean } | null;
  data: BuildData;
  /** When the parts, fans or name last changed, in ms since 1970. */
  at: number;
}

const KEY = 'pmm-draft';
let draft: Draft | null = null;
/** The last thing written, so a click that only changes the selection or spin doesn't count as a change. */
let lastSig: string | null = null;

const hasParts = (d: BuildData) => Object.values(d.parts).some(Boolean) || !!d.extraStor?.length;

export function readStored(): StoredDraft | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as StoredDraft;
    if (d?.v !== 1 || typeof d.path !== 'string' || !d.data?.parts) return null;
    return d;
  } catch {
    return null;
  }
}

function store(d: Draft) {
  try {
    const data = toBuildData(d.state);
    if (!hasParts(data)) {
      // An empty builder (after "Clear all parts") leaves nothing to come back to.
      if (lastSig !== 'empty') localStorage.removeItem(KEY);
      lastSig = 'empty';
      return;
    }
    const sig = JSON.stringify([d.path, d.name, d.saved, data]);
    if (sig === lastSig) return;
    const prev = readStored();
    // Moving between / and /b/<slug> after saving isn't an edit, so it keeps the time of the last real change.
    const same = prev && JSON.stringify([prev.name, prev.data]) === JSON.stringify([d.name, data]);
    const out: StoredDraft = { v: 1, path: d.path, name: d.name, saved: d.saved, data, at: same ? prev.at : Date.now() };
    localStorage.setItem(KEY, JSON.stringify(out));
    lastSig = sig;
  } catch {
    /* Private mode or storage full: the build just isn't kept between visits. */
  }
}

export const keepDraft = (d: Draft) => { draft = d; store(d); };
/** The kept build, if it was left at this address. */
export const draftFor = (path: string): Draft | null => (draft && draft.path === path ? draft : null);
/** The build on screen in this tab, wherever it was left. */
export const currentDraft = (): Draft | null => draft;
/** Where the builder was last open, so "Add to build" on another page goes back to the same build. */
export const builderPath = () => draft?.path ?? readStored()?.path ?? '/';
