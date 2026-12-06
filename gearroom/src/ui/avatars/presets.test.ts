import { describe, expect, it } from 'vitest';
import grids from './presets90.json';
import { AVATAR_KEYS, AVATAR_LABELS, isAvatarKey, pathFor } from './presets';

describe('avatar presets', () => {
  it('keeps the five original keys first and appends ten new ones (15, unique)', () => {
    expect(AVATAR_KEYS.slice(0, 5)).toEqual(['op90', 'sound90', 'dir90', 'prod90', 'edit90']);
    expect(AVATAR_KEYS).toEqual([
      'op90', 'sound90', 'dir90', 'prod90', 'edit90',
      'bald90', 'curly90', 'beanie90', 'spiky90', 'headset90',
      'pony90', 'locks90', 'bob90', 'buns90', 'cap90',
    ]);
    expect(new Set(AVATAR_KEYS).size).toBe(15);
    expect(Object.keys(grids).sort()).toEqual([...AVATAR_KEYS].sort());
  });
  it('labels every key descriptively (appearance, not a job title), all distinct', () => {
    const roles = ['Operator', 'Dźwiękowiec', 'Reżyser', 'Producentka', 'Montażystka'];
    const labels = AVATAR_KEYS.map((k) => AVATAR_LABELS[k]);
    for (const l of labels) {
      expect(typeof l).toBe('string');
      expect(l.trim().length).toBeGreaterThan(0);
      expect(roles).not.toContain(l);
    }
    expect(new Set(labels).size).toBe(labels.length);
  });
  it('every grid is distinct from all the others', () => {
    const flat = AVATAR_KEYS.map((k) => (grids as Record<string, string[]>)[k].join(''));
    expect(new Set(flat).size).toBe(AVATAR_KEYS.length);
  });
  it.each(AVATAR_KEYS)('%s is a 24x24 grid', (key) => {
    const g = (grids as Record<string, string[]>)[key];
    expect(g).toHaveLength(24);
    for (const row of g) expect(row).toMatch(/^[.#]{24}$/);
    expect(g.join('')).toContain('#');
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
  it.each(AVATAR_KEYS)('pathFor(%s) rasterises back to exactly the source grid', (key) => {
    const cells = Array.from({ length: 24 }, () => Array<string>(24).fill('.'));
    const cmds = [...pathFor(key).matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)];
    expect(cmds.map((m) => m[0]).join('')).toBe(pathFor(key));
    for (const m of cmds) {
      expect(m[3]).toBe(m[4]);
      for (let i = 0; i < Number(m[3]); i++) cells[Number(m[2])][Number(m[1]) + i] = '#';
    }
    expect(cells.map((r) => r.join(''))).toEqual((grids as Record<string, string[]>)[key]);
  });
  it('isAvatarKey guards unknown values', () => {
    expect(isAvatarKey('dir90')).toBe(true);
    expect(isAvatarKey('../x')).toBe(false);
    expect(isAvatarKey(null)).toBe(false);
  });
});
