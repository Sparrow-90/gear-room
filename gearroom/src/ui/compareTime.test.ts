import { describe, expect, it } from 'vitest';
import { compareIso, byTimeDesc } from './compareTime';

describe('compareIso / byTimeDesc', () => {
  // Same instant family, different ISO spellings (Postgres „+00:00” vs JS „Z” with millis): text order is wrong here.
  const a = '2026-12-09T13:30:00+00:00';
  const b = '2026-12-09T13:30:00.500Z';
  const c = '2026-12-09T14:30:00+01:00'; // = 13:30:00Z, the earliest together with `a`

  it('porównuje chwile, nie tekst', () => {
    expect(a.localeCompare(b)).toBeGreaterThan(0); // the bug: „+” sorts after „.”
    expect(compareIso(a, b)).toBeLessThan(0);
    expect(compareIso(c, a)).toBe(0);
    expect([b, a].sort(compareIso)).toEqual([a, b]);
  });

  it('byTimeDesc: najnowsze pierwsze po polu occurredAt', () => {
    const items = [{ occurredAt: a }, { occurredAt: b }, { occurredAt: '2026-12-08T10:00:00Z' }];
    expect([...items].sort(byTimeDesc).map((x) => x.occurredAt)).toEqual([b, a, '2026-12-08T10:00:00Z']);
  });

  it('nieczytelna data trafia na koniec (rosnąco i malejąco)', () => {
    expect(['zły', a].sort(compareIso)).toEqual([a, 'zły']);
    expect([{ occurredAt: 'zły' }, { occurredAt: a }].sort(byTimeDesc).map((x) => x.occurredAt)).toEqual([a, 'zły']);
  });
});
