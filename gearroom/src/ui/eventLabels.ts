import type { EventAction } from '../domain/types';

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
};
