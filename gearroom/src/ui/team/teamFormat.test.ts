import { describe, expect, it } from 'vitest';
import { dayMonth, invitationsWaiting, peopleCount, relDays } from './teamFormat';

describe('peopleCount', () => {
  it.each([
    [1, '1 osoba'],
    [2, '2 osoby'],
    [4, '4 osoby'],
    [5, '5 osób'],
    [12, '12 osób'],
    [22, '22 osoby'],
  ])('%i -> %s', (n, text) => expect(peopleCount(n)).toBe(text));
});

describe('invitationsWaiting', () => {
  it.each([
    [1, '1 zaproszenie czeka'],
    [2, '2 zaproszenia czekają'],
    [5, '5 zaproszeń czeka'],
  ])('%i -> %s', (n, text) => expect(invitationsWaiting(n)).toBe(text));
});

describe('relDays (local calendar days, fixed clock)', () => {
  const now = new Date(2026, 11, 4, 9, 30);
  it('today, also earlier the same day', () => {
    expect(relDays(new Date(2026, 11, 4, 0, 5).toISOString(), now)).toBe('dziś');
  });
  it('yesterday, also late yesterday (under 24 h ago)', () => {
    expect(relDays(new Date(2026, 11, 3, 23, 50).toISOString(), now)).toBe('wczoraj');
  });
  it('3 days', () => {
    expect(relDays(new Date(2026, 11, 1, 12, 0).toISOString(), now)).toBe('3 dni');
  });
  it('a future date (clock skew) counts as today', () => {
    expect(relDays(new Date(2026, 11, 5, 8, 0).toISOString(), now)).toBe('dziś');
  });
});

describe('dayMonth', () => {
  it('dd.mm', () => expect(dayMonth(new Date(2026, 11, 9, 12).toISOString())).toBe('09.12'));
});
