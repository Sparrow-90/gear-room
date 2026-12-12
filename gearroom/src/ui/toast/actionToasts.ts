import type { GearState } from '../../domain/types';
import type { ToastInput } from './toastStore';

/**
 * Toast texts after a successful action, read from the data the action produced. Impersonal forms („Pobrano…”,
 * „Zwrócono…”): a Polish past-tense verb with a subject would carry the person's gender, which the app does not know.
 * Only the fault report gets the accent edge („wymaga uwagi”). An asset gone from the data gives a text without a name.
 */
const nameOf = (d: GearState, assetId: string) => d.assets.find((a) => a.id === assetId)?.name;
const slotLabel = (d: GearState, slotId: string | null | undefined) =>
  slotId ? d.slots.find((s) => s.id === slotId)?.label : undefined;

const named = (text: string, name: string | undefined, after?: string, bare = text.trimEnd()): ToastInput =>
  name ? { text, strong: name, ...(after ? { after } : {}) } : { text: bare };

export const checkoutToast = (d: GearState, assetId: string): ToastInput => named('Pobrano ', nameOf(d, assetId), undefined, 'Pobrano sprzęt');

/**
 * „Zwrócono X na A·2·1”: the slot it went back to. `slotId` is the one the return asked for (an admin may pick another
 * than its home); without it, the asset's last slot, then its home.
 */
export function returnToast(d: GearState, assetId: string, slotId?: string): ToastInput {
  const asset = d.assets.find((a) => a.id === assetId);
  const slot = slotLabel(d, slotId || asset?.lastSlotId || asset?.homeSlotId);
  return named('Zwrócono ', asset?.name, slot ? ` na ${slot}` : undefined, 'Zwrócono sprzęt');
}

export const reportToast = (d: GearState, assetId: string): ToastInput =>
  ({ ...named('Zgłoszono usterkę: ', nameOf(d, assetId), undefined, 'Zgłoszono usterkę'), tone: 'attention' });

export const resolveToast = (d: GearState, assetId: string): ToastInput =>
  named('Zamknięto zgłoszenie: ', nameOf(d, assetId), undefined, 'Zamknięto zgłoszenie');

/** An emptied note is a removal. */
export const noteToast = (note: string): ToastInput => ({ text: note ? 'Zapisano notatkę' : 'Usunięto notatkę' });

/** „Dodano X na A·2·3” (without the slot when it is unknown). */
export function createdToast(d: GearState, assetId: string): ToastInput {
  const asset = d.assets.find((a) => a.id === assetId);
  const slot = slotLabel(d, asset?.homeSlotId);
  return named('Dodano ', asset?.name, slot ? ` na ${slot}` : undefined, 'Dodano sprzęt');
}

export const editedToast = (d: GearState, assetId: string): ToastInput =>
  named('Zapisano zmiany: ', nameOf(d, assetId), undefined, 'Zapisano zmiany');

export const archivedToast = (d: GearState, assetId: string): ToastInput =>
  named('Wycofano z użytku: ', nameOf(d, assetId), undefined, 'Wycofano z użytku');

export const LAYOUT_TOAST: ToastInput = { text: 'Zapisano układ pokoju' };

export const invitationToast = (email: string): ToastInput => ({ text: 'Utworzono zaproszenie: ', strong: email });

export const LINK_TOAST: ToastInput = { text: 'Utworzono link do dołączenia' };
