export const POSITION_MAX = 40;

/** Trims ASCII whitespace only (same class `[ \t\n\r\f\v]` as the server's regexp_replace); empty → null. */
export function normalizePosition(raw: string | null | undefined): string | null {
  const t = (raw ?? '').replace(/^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$/g, '');
  return t === '' ? null : t;
}

/** Length in code points (matches PG `char_length`). */
export const positionLength = (s: string): number => [...s].length;

/**
 * Suggestions for the position field: the non-empty positions of the other members in `users` (the current
 * workspace), deduplicated case-insensitively (the first spelling wins), without the own value, sorted (pl).
 */
export function positionSuggestions(users: readonly { id: string; position?: string }[], selfId: string): string[] {
  const key = (s: string) => s.toLocaleLowerCase('pl');
  const own = normalizePosition(users.find((u) => u.id === selfId)?.position);
  const seen = new Map<string, string>();
  for (const u of users) {
    const p = u.id === selfId ? null : normalizePosition(u.position);
    if (p !== null && !seen.has(key(p))) seen.set(key(p), p);
  }
  if (own !== null) seen.delete(key(own));
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'pl'));
}
