import type { Facility, FacilityKind } from '../core/types';
import { EXTRA_FACILITY, lvl } from '../core/catalog/facilities';

/** Space between neighbouring aquariums (on their cabinets) or ponds (grass in between), in metres. */
export const GAP: Record<FacilityKind, number> = { aquarium: 0.35, pond: 1.6 };

export interface Slot { id: string; x: number; W: number; H: number; D: number }
export interface Row { slots: Slot[]; ghost: Slot | null; minX: number; maxX: number; maxD: number; maxH: number }

/**
 * All facilities of one kind stand in a row, side by side, in the order they were bought.
 * The next one that can still be bought is shown as an empty "expansion plot" right after the last one.
 */
export function layoutRow(kind: FacilityKind, facilities: Facility[]): Row {
  const slots: Slot[] = []; let edge = 0;
  for (const f of facilities) {
    const [W, H, D] = lvl(kind, f.level).dims;
    const x = slots.length === 0 ? 0 : edge + GAP[kind] + W / 2;
    slots.push({ id: f.id, x, W, H, D }); edge = x + W / 2;
  }
  let ghost: Slot | null = null;
  if (EXTRA_FACILITY[kind][facilities.length]) {
    const [W, H, D] = lvl(kind, 1).dims;
    ghost = { id: 'ghost', x: slots.length ? edge + GAP[kind] + W / 2 : 0, W, H, D };
  }
  const all = ghost ? [...slots, ghost] : slots;
  return {
    slots, ghost,
    minX: Math.min(...all.map((s) => s.x - s.W / 2)), maxX: Math.max(...all.map((s) => s.x + s.W / 2)),
    maxD: Math.max(...all.map((s) => s.D)), maxH: Math.max(...all.map((s) => s.H))
  };
}
