export const NOTE_MAX = 200;

/** Trims ASCII whitespace only (same class `[ \t\n\r\f\v]` as the server's regexp_replace); empty → undefined. */
export function normalizeNote(raw: string | null | undefined): string | undefined {
  const t = (raw ?? '').replace(/^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$/g, '');
  return t === '' ? undefined : t;
}

/** Length in code points (matches PG `char_length`). */
export const noteLength = (s: string): number => [...s].length;
