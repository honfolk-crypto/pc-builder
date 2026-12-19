/**
 * Power supply lines the 3D view draws in their own look: where the cable sockets are (end, glass-facing side, or the
 * step of an L-shaped case), see-through panels, lights and the casing colour. Every other unit gets the standard look
 * (black casing, fan grille underneath, vent and AC socket on the outer end, sockets or a cable bundle on the inner end).
 * Models in psuStyles.ts; sources in docs/PSU_LOOKS.md.
 */
import type { Part, PsuSpecs } from '@pcbuilder/shared';

export type PsuLookId = 'shift' | 'shift-crystal' | 'edge' | 'rog-aura' | 'white';

export interface PsuLook {
  /** Where the modular sockets are: the inner end (usual), the side facing the glass (SHIFT), or an L-shaped step (EDGE). */
  sockets: 'end' | 'side' | 'step';
  /** Clear panels showing the insides (SHIFT Crystal). */
  window?: 1;
  /** A light strip along the glass-facing side (ROG Strix Aura). */
  light?: 1;
  /** Casing colour, where not black. */
  colour?: string;
  /** Brushed aluminium casing. */
  alu?: 1;
}

export const PSU_LOOKS: Record<PsuLookId, PsuLook> = {
  shift: { sockets: 'side' },
  'shift-crystal': { sockets: 'side', window: 1 },
  edge: { sockets: 'step' },
  'rog-aura': { sockets: 'end', light: 1, alu: 1, colour: '#3a3e45' },
  white: { sockets: 'end', colour: '#e8e9ec' },
};

const RULES: [RegExp, PsuLookId][] = [
  [/Corsair .*Shift Crystal/i, 'shift-crystal'],
  [/Corsair .*Shift/i, 'shift'],
  [/Lian Li Edge/i, 'edge'],
  [/ASUS ROG Strix .*Aura/i, 'rog-aura'],
  [/\bWhite\b/i, 'white'],
];

export function psuLookFor(p: Pick<Part<PsuSpecs>, 'brand' | 'name'> | null | undefined): PsuLookId | null {
  if (!p) return null;
  const s = `${p.brand} ${p.name}`;
  return RULES.find(([re]) => re.test(s))?.[1] ?? null;
}
