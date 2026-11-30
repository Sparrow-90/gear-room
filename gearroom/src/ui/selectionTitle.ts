import type { GearState } from '../domain/types';
import type { Selection } from '../store/useGearStore';

/** Heading for the selected object, used by the mobile bottom sheet. */
export function selectionTitle(data: GearState, selection: Selection): string {
  if (!selection) return '';
  if (selection.kind === 'asset') return data.assets.find((a) => a.id === selection.id)?.name ?? 'Sprzęt';
  if (selection.kind === 'fixture') return data.fixtures.find((f) => f.id === selection.id)?.label ?? 'Regał';
  return data.slots.find((s) => s.id === selection.id)?.label ?? 'Slot';
}
