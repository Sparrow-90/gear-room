import { assetInSlot } from '../domain/selectors';
import type { Asset, GearState } from '../domain/types';

/**
 * Who holds a slot, as the side panel shows it. Occupancy counts home and last slots (spec decision 1): with no asset
 * at home here, a non-ARCHIVED asset whose `lastSlotId` is this slot (returned here from elsewhere) holds it.
 */
export function slotHolder(data: GearState, slotId: string): { asset?: Asset; returnedHere?: Asset } {
  const asset = assetInSlot(data, slotId);
  if (asset) return { asset };
  const returnedHere = data.assets.find((a) => a.status !== 'ARCHIVED' && a.lastSlotId === slotId);
  return returnedHere ? { returnedHere } : {};
}

/** „Zajęte — <nazwa> (zwrócony tutaj)” for a slot held via `lastSlotId`. */
export const returnedHereText = (a: Asset) => `Zajęte — ${a.name} (zwrócony tutaj)`;
