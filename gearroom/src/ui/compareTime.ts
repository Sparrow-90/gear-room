/**
 * Timestamps compared as instants, not as text: the server and the client spell ISO times differently
 * (`…13:30:00+00:00` vs `…13:30:00.500Z`), so `localeCompare` can order them wrongly. Unreadable ones sort last.
 */
const time = (iso: string): number => Date.parse(iso);

/** Oldest first (for `Array.sort`); an unreadable timestamp goes last. */
export function compareIso(a: string, b: string): number {
  const ta = time(a);
  const tb = time(b);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return Number(Number.isNaN(ta)) - Number(Number.isNaN(tb));
  return ta - tb;
}

/** Newest `occurredAt` first (events); an unreadable timestamp goes last. */
export function byTimeDesc(a: { occurredAt: string }, b: { occurredAt: string }): number {
  const ta = time(a.occurredAt);
  const tb = time(b.occurredAt);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return Number(Number.isNaN(ta)) - Number(Number.isNaN(tb));
  return tb - ta;
}
