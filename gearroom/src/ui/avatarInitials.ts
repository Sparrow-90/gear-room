export const AVATAR_COLORS = 6;

/** Up to 2 letters: first-name + last-name (last word) initial; a single word gives its first 2 letters; blank gives "?". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const letters = words.length === 1 ? Array.from(words[0]).slice(0, 2) : [Array.from(words[0])[0], Array.from(words[words.length - 1])[0]];
  return letters.join('').toLocaleUpperCase('pl');
}

/** Deterministic palette slot (0-5) from an id (FNV-1a, so ids differing only in the last chars still spread). */
export function avatarColorIndex(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % AVATAR_COLORS;
}
