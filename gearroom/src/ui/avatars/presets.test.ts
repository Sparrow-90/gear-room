import { describe, expect, it } from 'vitest';
import grids from './presets90.json';
import { AVATAR_KEYS, AVATAR_LABELS, isAvatarKey, pathFor } from './presets';

describe('avatar presets', () => {
  it('has the five keys in order with Polish labels', () => {
    expect(AVATAR_KEYS).toEqual(['op90', 'sound90', 'dir90', 'prod90', 'edit90']);
    expect(AVATAR_KEYS.map((k) => AVATAR_LABELS[k])).toEqual(['Operator', 'Dźwiękowiec', 'Reżyser', 'Producentka', 'Montażystka']);
  });
  it.each(AVATAR_KEYS)('%s is a 24x24 grid', (key) => {
    const g = (grids as Record<string, string[]>)[key];
    expect(g).toHaveLength(24);
    for (const row of g) expect(row).toHaveLength(24);
  });
  it.each(AVATAR_KEYS)('pathFor(%s) is a non-empty path of merged runs, memoised', (key) => {
    const d = pathFor(key);
    expect(d).toMatch(/^M/);
    const g = (grids as Record<string, string[]>)[key];
    const inkCount = g.join('').split('#').length - 1;
    const area = [...d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)].reduce((s, m) => s + Number(m[3]), 0);
    expect(area).toBe(inkCount);
    expect(pathFor(key)).toBe(d);
  });
  it('isAvatarKey guards unknown values', () => {
    expect(isAvatarKey('dir90')).toBe(true);
    expect(isAvatarKey('../x')).toBe(false);
    expect(isAvatarKey(null)).toBe(false);
  });
});
