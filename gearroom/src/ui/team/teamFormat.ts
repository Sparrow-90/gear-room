/** Polish plural: 1 → `one`; 2–4, 22–24, … (not 12–14) → `few`; everything else → `many`. */
export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const few_ = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
  return few_ ? few : many;
}

/** „1 osoba” / „2 osoby” / „5 osób”. */
export const peopleCount = (n: number) => `${n} ${plural(n, 'osoba', 'osoby', 'osób')}`;

/** „1 zaproszenie czeka” / „2 zaproszenia czekają” / „5 zaproszeń czeka”. */
export const invitationsWaiting = (n: number) =>
  `${n} ${plural(n, 'zaproszenie czeka', 'zaproszenia czekają', 'zaproszeń czeka')}`;

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/**
 * How long ago `iso` was, in the viewer's local calendar days: `dziś`, `wczoraj`, `{d} dni`. A date in the future
 * (clock skew) counts as today.
 */
export function relDays(iso: string, now: Date = new Date()): string {
  const d = Math.round((dayStart(now) - dayStart(new Date(iso))) / 86_400_000);
  if (d <= 0) return 'dziś';
  if (d === 1) return 'wczoraj';
  return `${d} dni`;
}

/** `dd.mm` in the viewer's time zone. */
export const dayMonth = (iso: string) =>
  new Date(iso).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit' });
