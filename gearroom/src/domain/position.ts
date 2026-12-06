export const POSITION_MAX = 40;

/** Trims ASCII whitespace only (same class `[ \t\n\r\f\v]` as the server's regexp_replace); empty → null. */
export function normalizePosition(raw: string | null | undefined): string | null {
  const t = (raw ?? '').replace(/^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$/g, '');
  return t === '' ? null : t;
}

/** Length in code points (matches PG `char_length`). */
export const positionLength = (s: string): number => [...s].length;
