import { describe, expect, it } from 'vitest';
import type { ActivityEvent } from '../domain/types';
import { activityDays, dayLabel, eventTime, hasNote, monthDay } from './activityFeed';

/** Local wall-clock time as ISO: the tests pass in any time zone. */
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const NOW = new Date(2026, 11, 12, 15, 0); // 12 grudnia 2026, 15:00

let n = 0;
const ev = (occurredAt: string, over: Partial<ActivityEvent> = {}): ActivityEvent => {
  n += 1;
  return { id: `e${n}`, assetId: 'GR-0001', actorId: 'u-a', action: 'CHECKOUT', occurredAt, operationId: `op${n}`, ...over };
};
const desc = (events: ActivityEvent[]) => [...events].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));

describe('monthDay', () => {
  it('uses Polish genitive month names', () => {
    const names = Array.from({ length: 12 }, (_, i) => monthDay(new Date(2026, i, 5), NOW));
    expect(names).toEqual([
      '5 stycznia', '5 lutego', '5 marca', '5 kwietnia', '5 maja', '5 czerwca',
      '5 lipca', '5 sierpnia', '5 września', '5 października', '5 listopada', '5 grudnia',
    ]);
  });

  it('adds the year when it is not the current one', () => {
    expect(monthDay(new Date(2025, 11, 31), NOW)).toBe('31 grudnia 2025');
  });
});

describe('dayLabel', () => {
  it('Dziś, Wczoraj, then the date', () => {
    expect(dayLabel(at(2026, 12, 12, 0, 1), NOW)).toBe('Dziś');
    expect(dayLabel(at(2026, 12, 11, 23, 59), NOW)).toBe('Wczoraj');
    expect(dayLabel(at(2026, 12, 5, 9), NOW)).toBe('5 grudnia');
    expect(dayLabel(at(2025, 12, 5, 9), NOW)).toBe('5 grudnia 2025');
  });

  it('a future timestamp (clock skew) is today; an unreadable one has no date', () => {
    expect(dayLabel(at(2026, 12, 12, 18), NOW)).toBe('Dziś');
    expect(dayLabel('nonsense', NOW)).toBe('Bez daty');
  });

  it('Wczoraj across a month and a year boundary', () => {
    expect(dayLabel(at(2026, 11, 30, 22), new Date(2026, 11, 1, 8))).toBe('Wczoraj');
    expect(dayLabel(at(2025, 12, 31, 22), new Date(2026, 0, 1, 8))).toBe('Wczoraj');
  });
});

describe('eventTime', () => {
  it('today: relative; older: the clock time', () => {
    expect(eventTime(at(2026, 12, 12, 14, 48), NOW)).toBe('12 min temu');
    expect(eventTime(at(2026, 12, 12, 9, 0), NOW)).toBe('6 godz. temu');
    expect(eventTime(at(2026, 12, 11, 22, 40), NOW)).toBe('22:40');
    expect(eventTime(at(2026, 12, 1, 7, 5), NOW)).toBe('07:05');
    expect(eventTime('nonsense', NOW)).toBe('—');
  });
});

describe('hasNote', () => {
  it('a checkout note, or either side of a note change', () => {
    expect(hasNote(ev(at(2026, 12, 1), { payload: { note: 'x' } }))).toBe(true);
    expect(hasNote(ev(at(2026, 12, 1), { payload: { note: '' } }))).toBe(false);
    expect(hasNote(ev(at(2026, 12, 1)))).toBe(false);
    expect(hasNote(ev(at(2026, 12, 1), { action: 'LOAN_NOTE_UPDATED', payload: { before: null, after: 'a' } }))).toBe(true);
    expect(hasNote(ev(at(2026, 12, 1), { action: 'LOAN_NOTE_UPDATED', payload: { before: 'a', after: null } }))).toBe(true);
    expect(hasNote(ev(at(2026, 12, 1), { action: 'ISSUE_REPORTED', payload: { note: 'x' } }))).toBe(false);
  });
});

describe('activityDays', () => {
  it('groups newest-first events by local calendar day, keeping the order', () => {
    const today = ev(at(2026, 12, 12, 10));
    const yest1 = ev(at(2026, 12, 11, 22, 40));
    const yest2 = ev(at(2026, 12, 11, 0, 5), { actorId: 'u-b' });
    const old = ev(at(2026, 12, 5, 9));
    const days = activityDays(desc([old, yest2, today, yest1]), NOW);
    expect(days.map((d) => d.label)).toEqual(['Dziś', 'Wczoraj', '5 grudnia']);
    expect(days[1].items.map((i) => i.events.map((e) => e.id))).toEqual([[yest1.id], [yest2.id]]);
    expect(days.every((d) => d.items.every((i) => i.kind === 'single'))).toBe(true);
  });

  it('a future event (clock skew) joins today instead of a second „Dziś” group', () => {
    const days = activityDays([ev(at(2026, 12, 13, 1)), ev(at(2026, 12, 12, 10))], NOW);
    expect(days.map((d) => d.label)).toEqual(['Dziś']);
  });

  it('unreadable timestamps go to a last „Bez daty” group without crashing', () => {
    const good = ev(at(2026, 12, 12, 10));
    const bad = ev('nonsense');
    const days = activityDays([good, bad], NOW);
    expect(days.map((d) => d.label)).toEqual(['Dziś', 'Bez daty']);
  });

  it('„N szt.” stays true: events without gear do not fold, and a repeated piece of gear ends the run', () => {
    const layout = [0, 1, 2].map((i) => ev(at(2026, 12, 11, 10 - i), { action: 'LAYOUT_SAVED', assetId: undefined }));
    expect(activityDays(desc(layout), NOW)[0].items.map((i) => i.kind)).toEqual(['single', 'single', 'single']);
    const edits = [0, 1, 2].map((i) => ev(at(2026, 12, 11, 10 - i), { action: 'ASSET_UPDATED', assetId: 'GR-0001' }));
    expect(activityDays(desc(edits), NOW)[0].items.map((i) => i.kind)).toEqual(['single', 'single', 'single']);
    const mixed = ['A', 'B', 'C', 'A', 'D', 'E'].map((a, i) => ev(at(2026, 12, 11, 10, 50 - i), { action: 'RETURN', assetId: a }));
    // Cut from the oldest: E D A C B fold, the newer repeat of A stands alone.
    expect(activityDays(desc(mixed), NOW)[0].items.map((i) => `${i.kind}:${i.events.length}`)).toEqual(['single:1', 'run:5']);
  });

  it('a repeated asset at the head neither splits an existing run nor collapses it', () => {
    const base = ['a1', 'a2', 'a3', 'a4'].map((a, i) => ev(at(2026, 12, 11, 10, i), { action: 'RETURN', assetId: a }));
    const before = activityDays(desc(base), NOW)[0].items;
    expect(before.map((i) => `${i.kind}:${i.key}:${i.events.length}`)).toEqual([`run:${base[0].id}:4`]);
    const head = ev(at(2026, 12, 11, 10, 9), { action: 'RETURN', assetId: 'a2' });
    const after = activityDays(desc([...base, head]), NOW)[0].items;
    // The old run keeps its key and its four pieces; the new event stands alone above it.
    expect(after.map((i) => `${i.kind}:${i.key}:${i.events.length}`)).toEqual([`single:${head.id}:1`, `run:${base[0].id}:4`]);
  });

  it('a new event of a fresh asset extends the newest run; a repeat of its first asset starts a new row', () => {
    const base = ['a1', 'a2', 'a3'].map((a, i) => ev(at(2026, 12, 11, 10, i), { action: 'RETURN', assetId: a }));
    const plus4 = ev(at(2026, 12, 11, 10, 5), { action: 'RETURN', assetId: 'a4' });
    const grown = activityDays(desc([...base, plus4]), NOW)[0].items;
    expect(grown.map((i) => `${i.kind}:${i.key}:${i.events.length}`)).toEqual([`run:${base[0].id}:4`]);
    expect(grown[0].newest).toBe(plus4);
    const again = ev(at(2026, 12, 11, 10, 6), { action: 'RETURN', assetId: 'a1' });
    const after = activityDays(desc([...base, plus4, again]), NOW)[0].items;
    expect(after.map((i) => `${i.kind}:${i.key}:${i.events.length}`)).toEqual([`single:${again.id}:1`, `run:${base[0].id}:4`]);
  });

  it('collapses a run of 3+ same events by the same person on the same day into one item', () => {
    const run = [0, 1, 2, 3].map((i) => ev(at(2026, 12, 11, 22, 31 - i), { action: 'ASSET_CREATED', assetId: `GR-00${i}`, actorId: 'u-m' }));
    const before = ev(at(2026, 12, 11, 23), { actorId: 'u-a' });
    const [day] = activityDays(desc([...run, before]), NOW);
    expect(day.items).toHaveLength(2);
    const item = day.items[1];
    expect(item.kind).toBe('run');
    expect(item.events.map((e) => e.id)).toEqual(run.map((e) => e.id));
    // Keyed by the oldest event (stable when a newer one joins), shown at the newest.
    expect(item.key).toBe(run[3].id);
    expect(item.newest).toBe(run[0]);
  });

  it('two in a row stay separate', () => {
    const two = [0, 1].map((i) => ev(at(2026, 12, 11, 22, 31 - i), { action: 'ASSET_CREATED', actorId: 'u-m' }));
    const [day] = activityDays(desc(two), NOW);
    expect(day.items.map((i) => i.kind)).toEqual(['single', 'single']);
  });

  it('a run is broken by another person, another kind of event or another day', () => {
    const e = (h: number, over: Partial<ActivityEvent> = {}) => ev(at(2026, 12, 11, h), { action: 'RETURN', actorId: 'u-m', assetId: `GR-${h}`, ...over });
    const list = desc([e(20), e(19), e(18, { actorId: 'u-x' }), e(17), e(16, { action: 'CHECKOUT' }), e(15)]);
    expect(activityDays(list, NOW)[0].items.every((i) => i.kind === 'single')).toBe(true);
    const split = desc([ev(at(2026, 12, 11, 1), { action: 'RETURN', assetId: 'A' }), ev(at(2026, 12, 11, 0, 30), { action: 'RETURN', assetId: 'B' }), ev(at(2026, 12, 10, 23, 50), { action: 'RETURN', assetId: 'C' })]);
    const days = activityDays(split, NOW);
    expect(days.map((d) => d.items.map((i) => i.kind))).toEqual([['single', 'single'], ['single']]);
  });

  it('a deleted author (actorId null) collapses with other null-author events', () => {
    const list = [0, 1, 2].map((i) => ev(at(2026, 12, 11, 10 - i), { action: 'RETURN', actorId: null, assetId: `GR-${i}` }));
    expect(activityDays(desc(list), NOW)[0].items.map((i) => i.kind)).toEqual(['run']);
  });

  it('note changes carry a note, so they never collapse', () => {
    const add = (h: number) => ev(at(2026, 12, 11, h), { action: 'LOAN_NOTE_UPDATED', payload: { before: 'x', after: 'y' } });
    expect(activityDays(desc([add(3), add(2), add(1)]), NOW)[0].items.map((i) => i.kind)).toEqual(['single', 'single', 'single']);
  });

  it('never collapses an event with a note; it splits the run', () => {
    const plain = (h: number) => ev(at(2026, 12, 11, h), { actorId: 'u-m', assetId: `GR-${h}` });
    const noted = ev(at(2026, 12, 11, 15), { actorId: 'u-m', payload: { note: 'Plener' } });
    const list = desc([plain(18), plain(17), plain(16), noted, plain(14), plain(13)]);
    expect(activityDays(list, NOW)[0].items.map((i) => `${i.kind}:${i.events.length}`)).toEqual(['run:3', 'single:1', 'single:1', 'single:1']);
  });
});
