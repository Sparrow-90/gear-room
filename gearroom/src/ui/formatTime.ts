/** Shown instead of a time that cannot be read (a malformed timestamp). */
const NO_TIME = '—';
const toDate = (date: Date | string) => (typeof date === 'string' ? new Date(date) : date);
const invalid = (d: Date) => Number.isNaN(d.getTime());

/** Event/loan timestamp in the viewer's local time zone (Polish short date + time); „—” when unreadable. */
export const formatTime = (iso: string) => {
  const d = new Date(iso);
  return invalid(d) ? NO_TIME : d.toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
};

/** `dd.mm.rrrr` in the viewer's time zone. */
export const fullDate = (iso: string) =>
  new Date(iso).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric' });

const MIN = 60_000;
const HOUR = 60 * MIN;
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

type Span =
  | { unit: 'invalid' }
  | { unit: 'now' }
  | { unit: 'min' | 'hour' | 'day' | 'week' | 'month'; n: number }
  | { unit: 'yesterday' };

/**
 * How long ago `date` was, in the viewer's local time: minutes and hours within the hour / the same calendar day,
 * then calendar days (1 = yesterday), weeks from 7 days, months from 60 days. A future date (clock skew) is now.
 */
function span(date: Date | string, now: Date): Span {
  const d = toDate(date);
  if (invalid(d)) return { unit: 'invalid' };
  const ms = now.getTime() - d.getTime();
  if (ms < MIN) return { unit: 'now' };
  if (ms < HOUR) return { unit: 'min', n: Math.floor(ms / MIN) };
  const days = Math.round((dayStart(now) - dayStart(d)) / 86_400_000);
  if (days <= 0) return { unit: 'hour', n: Math.floor(ms / HOUR) };
  if (days === 1) return { unit: 'yesterday' };
  if (days < 7) return { unit: 'day', n: days };
  if (days < 60) return { unit: 'week', n: Math.floor(days / 7) };
  const months = (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth() - (now.getDate() < d.getDate() ? 1 : 0);
  return { unit: 'month', n: Math.max(2, months) };
}

/** Short amount: „12 min”, „3 godz.”, „2 dni”, „1 tydz.”, „2 tyg.”, „3 mies.” (2–6 days are always „dni”). */
function amount(s: Exclude<Span, { unit: 'invalid' | 'now' | 'yesterday' }>): string {
  switch (s.unit) {
    case 'min': return `${s.n} min`;
    case 'hour': return `${s.n} godz.`;
    case 'day': return `${s.n} dni`;
    case 'week': return s.n === 1 ? '1 tydz.' : `${s.n} tyg.`;
    case 'month': return `${s.n} mies.`;
  }
}

/** Relative time for tight columns: „przed chwilą”, „12 min”, „3 godz.”, „wczoraj”, „2 dni”, „2 tyg.” (local time). */
export function formatRelative(date: Date | string, now: Date = new Date()): string {
  const s = span(date, now);
  if (s.unit === 'invalid') return NO_TIME;
  if (s.unit === 'now') return 'przed chwilą';
  if (s.unit === 'yesterday') return 'wczoraj';
  return amount(s);
}

/** A single minute / hour / week read as a word: „od minuty”, „od godziny”, „od tygodnia” (not „od 1 godz.”). */
const SINCE_ONE = { min: 'od minuty', hour: 'od godziny', week: 'od tygodnia' } as const;
const AGO_ONE = { min: 'minutę temu', hour: 'godzinę temu', week: 'tydzień temu' } as const;
const one = (s: Span): s is { unit: keyof typeof SINCE_ONE; n: 1 } => s.unit in SINCE_ONE && 'n' in s && s.n === 1;

/** Since when (e.g. someone has held gear): „od chwili”, „od 12 min”, „od godziny”, „od wczoraj”, „od 2 dni”. */
export function formatSince(date: Date | string, now: Date = new Date()): string {
  const s = span(date, now);
  if (s.unit === 'invalid') return NO_TIME;
  if (s.unit === 'now') return 'od chwili';
  if (s.unit === 'yesterday') return 'od wczoraj';
  if (one(s)) return SINCE_ONE[s.unit];
  return `od ${amount(s)}`;
}

/** How long ago, as a phrase: „przed chwilą”, „minutę temu”, „12 min temu”, „godzinę temu”, „wczoraj”, „2 dni temu”. */
export function formatAgo(date: Date | string, now: Date = new Date()): string {
  const s = span(date, now);
  if (s.unit === 'invalid') return NO_TIME;
  if (s.unit === 'now') return 'przed chwilą';
  if (s.unit === 'yesterday') return 'wczoraj';
  if (one(s)) return AGO_ONE[s.unit];
  return `${amount(s)} temu`;
}

/** Compact local date and time for a tight spot: „7.12, 22:40”, with the year only when it is not the current one. */
export function formatShortTime(date: Date | string, now: Date = new Date()): string {
  const d = toDate(date);
  if (invalid(d)) return NO_TIME;
  const day = d.getFullYear() === now.getFullYear() ? `${d.getDate()}.${d.getMonth() + 1}` : `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
  return `${day}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
