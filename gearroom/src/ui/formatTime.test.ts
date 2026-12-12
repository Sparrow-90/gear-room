import { describe, expect, it } from 'vitest';
import { formatAgo, formatRelative, formatShortTime, formatSince, formatTime } from './formatTime';

describe('formatTime', () => {
  it('formats in local time, not UTC', () => {
    const iso = '2026-01-01T23:45:00.000Z';
    const d = new Date(iso);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    expect(formatTime(iso)).toContain(`${hh}:${mm}`);
  });
});

describe('formatRelative / formatSince / formatAgo', () => {
  // Local-time dates: the calendar-day rules must not depend on the machine's time zone.
  const now = new Date(2026, 11, 9, 14, 30);
  const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
  const cases: [string, Date, string, string, string][] = [
    ['30 s temu', new Date(2026, 11, 9, 14, 29, 30), 'przed chwilą', 'od chwili', 'przed chwilą'],
    ['w przyszłości (zegar)', at(9, 14, 45), 'przed chwilą', 'od chwili', 'przed chwilą'],
    ['1 min', at(9, 14, 29), '1 min', 'od minuty', 'minutę temu'],
    ['12 min', at(9, 14, 18), '12 min', 'od 12 min', '12 min temu'],
    ['59 min', at(9, 13, 31), '59 min', 'od 59 min', '59 min temu'],
    ['1 godz.', at(9, 13, 30), '1 godz.', 'od godziny', 'godzinę temu'],
    ['2 godz.', at(9, 12, 30), '2 godz.', 'od 2 godz.', '2 godz. temu'],
    ['dziś rano', at(9, 0, 5), '14 godz.', 'od 14 godz.', '14 godz. temu'],
    ['wczoraj (ponad godzinę temu)', at(8, 23, 0), 'wczoraj', 'od wczoraj', 'wczoraj'],
    ['wczoraj rano', at(8, 8, 0), 'wczoraj', 'od wczoraj', 'wczoraj'],
    ['2 dni', at(7, 22, 40), '2 dni', 'od 2 dni', '2 dni temu'],
    ['5 dni', at(4, 9, 0), '5 dni', 'od 5 dni', '5 dni temu'],
    ['6 dni', at(3, 9, 0), '6 dni', 'od 6 dni', '6 dni temu'],
    ['tydzień', at(2, 9, 0), '1 tydz.', 'od tygodnia', 'tydzień temu'],
    ['13 dni = 1 tydz.', new Date(2026, 10, 26, 9), '1 tydz.', 'od tygodnia', 'tydzień temu'],
    ['2 tyg.', new Date(2026, 10, 25, 9), '2 tyg.', 'od 2 tyg.', '2 tyg. temu'],
    ['5 tyg.', new Date(2026, 10, 4, 9), '5 tyg.', 'od 5 tyg.', '5 tyg. temu'],
    ['3 mies.', new Date(2026, 8, 1, 9), '3 mies.', 'od 3 mies.', '3 mies. temu'],
    ['ponad rok', new Date(2025, 5, 1, 9), '18 mies.', 'od 18 mies.', '18 mies. temu'],
  ];
  it.each(cases)('%s', (_name, date, rel, since, ago) => {
    expect(formatRelative(date, now)).toBe(rel);
    expect(formatSince(date, now)).toBe(since);
    expect(formatAgo(date, now)).toBe(ago);
  });

  it('przyjmuje ISO', () => {
    expect(formatRelative(at(9, 14, 18).toISOString(), now)).toBe('12 min');
  });

  it('minuty wygrywają z „wczoraj” tuż po północy', () => {
    const midnight = new Date(2026, 11, 9, 0, 10);
    expect(formatRelative(new Date(2026, 11, 8, 23, 50), midnight)).toBe('20 min');
    expect(formatRelative(new Date(2026, 11, 8, 22, 50), midnight)).toBe('wczoraj');
  });
});

describe('formatShortTime', () => {
  const now = new Date(2026, 11, 9, 14, 30);
  it('ten rok: bez roku', () => expect(formatShortTime(new Date(2026, 11, 7, 22, 40), now)).toBe('7.12, 22:40'));
  it('inny rok: z rokiem', () => expect(formatShortTime(new Date(2025, 0, 3, 8, 5), now)).toBe('3.1.2025, 08:05'));
});

describe('nieprawidłowa data', () => {
  it.each(['', 'nie-data', 'NaN'])('%j → „—”', (bad) => {
    const now = new Date(2026, 11, 9, 14, 30);
    expect(formatRelative(bad, now)).toBe('—');
    expect(formatSince(bad, now)).toBe('—');
    expect(formatAgo(bad, now)).toBe('—');
    expect(formatShortTime(bad, now)).toBe('—');
    expect(formatTime(bad)).toBe('—');
  });
});
