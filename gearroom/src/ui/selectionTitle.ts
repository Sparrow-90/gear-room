import { categoryLabel } from '../domain/categories';
import type { GearState } from '../domain/types';
import type { Selection } from '../store/useGearStore';
import { noBreakHyphen } from './displayName';

/** Heading for the selected object, used by the mobile bottom sheet. */
export function selectionTitle(data: GearState, selection: Selection): string {
  if (!selection) return '';
  if (selection.kind === 'asset') return noBreakHyphen(data.assets.find((a) => a.id === selection.id)?.name ?? 'Sprzęt');
  if (selection.kind === 'fixture') return data.fixtures.find((f) => f.id === selection.id)?.label ?? 'Regał';
  if (selection.kind === 'slot') return data.slots.find((s) => s.id === selection.id)?.label ?? 'Slot';
  if (selection.kind === 'member') return data.users.find((u) => u.id === selection.id)?.name ?? 'Osoba';
  if (selection.kind === 'invitation') return 'Zaproszenie';
  if (selection.kind === 'team-invite') return 'Zaproś osobę';
  return 'Link do dołączenia';
}

/** Quiet second line of the phone sheet header: what the card's own head shows on desktop (category, serial, code). */
export function selectionSubtitle(data: GearState, selection: Selection): string | undefined {
  if (selection?.kind !== 'asset') return undefined;
  const a = data.assets.find((x) => x.id === selection.id);
  if (!a) return undefined;
  return [categoryLabel(a.category), a.serial ? `SN ${a.serial}` : null, a.assetCode].filter(Boolean).join(' · ');
}
