export const NOTE_MAX = 200;

/** Trims ASCII whitespace only (matches PG `\s` on the server); empty → undefined. */
export function normalizeNote(raw: string | null | undefined): string | undefined {
  const t = (raw ?? '').replace(/^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$/g, '');
  return t === '' ? undefined : t;
}

/** Length in code points (matches PG `char_length`). */
export const noteLength = (s: string): number => [...s].length;
