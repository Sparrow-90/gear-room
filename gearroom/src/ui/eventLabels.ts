import type { ActivityEvent, EventAction } from '../domain/types';

/** Polish names of activity events (asset history on the card, the activity log). */
export const ACTION_LABEL: Record<EventAction, string> = {
  CHECKOUT: 'Pobranie',
  RETURN: 'Zwrot',
  ISSUE_REPORTED: 'Zgłoszenie usterki',
  ISSUE_RESOLVED: 'Zamknięcie zgłoszenia',
  LAYOUT_SAVED: 'Zapis układu',
  ASSET_CREATED: 'Dodanie sprzętu',
  ASSET_UPDATED: 'Edycja sprzętu',
  ASSET_ARCHIVED: 'Wycofanie z użytku',
  LOAN_NOTE_UPDATED: 'Zmiana notatki',
};

/** Label of an event; note changes say whether the note was added, changed or removed. */
export function noteEventLabel(e: ActivityEvent): string {
  if (e.action !== 'LOAN_NOTE_UPDATED') return ACTION_LABEL[e.action];
  if (e.payload?.before == null) return 'Dodanie notatki';
  if (e.payload?.after == null) return 'Usunięcie notatki';
  return 'Zmiana notatki';
}
