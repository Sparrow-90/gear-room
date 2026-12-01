import type { GearState } from './types';

/** Slots held by non-ARCHIVED assets, counting both the home and the last slot (spec decision 1). */
export function occupiedSlotIds(s: GearState, exceptAssetId?: string): Set<string> {
  const ids = new Set<string>();
  for (const a of s.assets) {
    if (a.status === 'ARCHIVED' || a.id === exceptAssetId) continue;
    if (a.homeSlotId) ids.add(a.homeSlotId);
    if (a.lastSlotId) ids.add(a.lastSlotId);
  }
  return ids;
}
