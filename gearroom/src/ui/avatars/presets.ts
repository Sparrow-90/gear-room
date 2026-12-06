import grids from './presets90.json';

export const AVATAR_KEYS = [
  'op90', 'sound90', 'dir90', 'prod90', 'edit90',
  // P5: five men, then five women — appended so stored choices keep their keys.
  'bald90', 'curly90', 'beanie90', 'spiky90', 'headset90',
  'pony90', 'locks90', 'bob90', 'buns90', 'cap90',
] as const;
export type AvatarKey = (typeof AVATAR_KEYS)[number];

export const AVATAR_LABELS: Record<AvatarKey, string> = {
  op90: 'Daszek do tyłu i flanela',
  sound90: 'Słuchawki na szyi',
  dir90: 'Kapelusz i okulary',
  prod90: 'Marynarka z poduszkami',
  edit90: 'Frotka i duże okulary',
  bald90: 'Łysy z brodą',
  curly90: 'Kręcone włosy i okulary',
  beanie90: 'Czapka z pomponem i wąsy',
  spiky90: 'Jeżyk i kolczyk',
  headset90: 'Słuchawka z mikrofonem',
  pony90: 'Kucyk',
  locks90: 'Długie falowane włosy',
  bob90: 'Grzywka na prosto',
  buns90: 'Dwa koczki',
  cap90: 'Czapka z daszkiem i kółka',
};

export function isAvatarKey(v: unknown): v is AvatarKey {
  return typeof v === 'string' && (AVATAR_KEYS as readonly string[]).includes(v);
}

const cache = new Map<AvatarKey, string>();

/** One SVG path `d` for a 24x24 grid: each horizontal run of '#' becomes a single `M x y h n v1 h-n z` rectangle. */
export function pathFor(key: AvatarKey): string {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const rows = (grids as Record<string, string[]>)[key];
  const parts: string[] = [];
  rows.forEach((row, y) => {
    for (const m of row.matchAll(/#+/g)) parts.push(`M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`);
  });
  const d = parts.join('');
  cache.set(key, d);
  return d;
}
