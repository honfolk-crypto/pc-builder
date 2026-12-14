import type { SavedBuild } from '../api';
import type { BuilderState } from '../store';

/** The build on screen, kept while the visitor looks at other pages (products, gallery) in the same tab. */
export interface Draft {
  /** The builder address it belongs to, such as / or /b/abc123. */
  path: string;
  state: BuilderState;
  name: string;
  saved: { slug: string; owned: boolean } | null;
  savedBuild: SavedBuild | null;
}

let draft: Draft | null = null;

export const keepDraft = (d: Draft) => { draft = d; };
/** The kept build, if it was left at this address. */
export const draftFor = (path: string): Draft | null => (draft && draft.path === path ? draft : null);
/** Where the builder was last open, so "Add to build" on another page goes back to the same build. */
export const builderPath = () => draft?.path ?? '/';
