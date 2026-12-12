import { describe, expect, it } from 'vitest';
import { createSeed } from '../domain/seed';
import type { ActivityEvent, Asset, GearState, Loan } from '../domain/types';
import { DELETED_USER, FORMER_MEMBER } from './actorName';
import { eventSentence, gearHolders, recentEvents, stockCounts } from './stockOverview';

const withStatus = (s: GearState, statuses: Record<string, Asset['status']>): GearState => ({
  ...s,
  assets: s.assets.map((a) => (statuses[a.id] ? { ...a, status: statuses[a.id] } : a)),
});
const loan = (id: string, assetId: string, borrowerId: string | null, checkedOutAt: string, returnedAt?: string): Loan =>
  ({ id, assetId, borrowerId, checkedOutAt, ...(returnedAt ? { returnedAt } : {}) });
const ev = (id: string, action: ActivityEvent['action'], occurredAt: string, actorId: string | null, assetId?: string, payload?: Record<string, unknown>): ActivityEvent =>
  ({ id, action, occurredAt, actorId, operationId: id, ...(assetId ? { assetId } : {}), ...(payload ? { payload } : {}) });

describe('stockCounts', () => {
  it('liczy dostępne / pobrane / wymaga uwagi, bez wycofanych', () => {
    const s = createSeed();
    const [a, b, c] = s.assets;
    const counted = withStatus(s, { [a.id]: 'CHECKED_OUT', [b.id]: 'NEEDS_ATTENTION', [c.id]: 'ARCHIVED' });
    const total = s.assets.length;
    expect(stockCounts(counted)).toEqual({ available: total - 3, out: 1, attention: 1, total: total - 1 });
  });

  it('pusty magazyn (albo sam wycofany sprzęt): total 0', () => {
    const s = createSeed();
    expect(stockCounts({ ...s, assets: [] }).total).toBe(0);
    expect(stockCounts(withStatus(s, Object.fromEntries(s.assets.map((a) => [a.id, 'ARCHIVED'])))).total).toBe(0);
  });
});

describe('gearHolders', () => {
  const base = (): GearState => {
    const s = createSeed();
    return {
      ...withStatus(s, { 'GR-0001': 'CHECKED_OUT', 'GR-0002': 'CHECKED_OUT', 'GR-0003': 'CHECKED_OUT' }),
      users: [...s.users, { id: 'u-pio', name: 'Piotrek', role: 'member' }],
      loans: [
        loan('l1', 'GR-0001', 'u-member', '2026-12-08T10:00:00.000Z'),
        loan('l2', 'GR-0002', 'u-pio', '2026-12-07T10:00:00.000Z'),
        loan('l3', 'GR-0003', 'u-member', '2026-12-06T10:00:00.000Z'),
        loan('l0', 'GR-0002', 'u-member', '2026-12-01T10:00:00.000Z', '2026-12-02T10:00:00.000Z'),
      ],
    };
  };

  it('osoby z aktywnymi pożyczkami, najdłużej trzymający pierwsi; ich sprzęt od najstarszego', () => {
    const holders = gearHolders(base());
    expect(holders.map((h) => [h.name, h.since, h.items.map((i) => i.assetId)])).toEqual([
      ['Kuba', '2026-12-06T10:00:00.000Z', ['GR-0003', 'GR-0001']],
      ['Piotrek', '2026-12-07T10:00:00.000Z', ['GR-0002']],
    ]);
    expect(holders[0]).toMatchObject({ userId: 'u-member', known: true, items: [{ category: 'microphone' }, { category: 'camera' }] });
  });

  it('osoba usunięta i spoza zespołu też trzyma sprzęt (suma = pobrane)', () => {
    const s = base();
    s.loans = [loan('l1', 'GR-0001', null, '2026-12-08T10:00:00.000Z'), loan('l2', 'GR-0002', 'u-gone', '2026-12-07T10:00:00.000Z'), loan('l3', 'GR-0003', 'u-member', '2026-12-06T10:00:00.000Z')];
    const holders = gearHolders(s);
    expect(holders.map((h) => [h.name, h.known])).toEqual([['Kuba', true], [FORMER_MEMBER, false], [DELETED_USER, false]]);
    expect(holders.reduce((n, h) => n + h.items.length, 0)).toBe(stockCounts(s).out);
  });

  it('wszystkie usunięte konta (borrowerId null) to jeden wiersz', () => {
    const s = base();
    s.loans = [loan('l1', 'GR-0001', null, '2026-12-08T10:00:00.000Z'), loan('l2', 'GR-0002', null, '2026-12-07T10:00:00.000Z')];
    expect(gearHolders(s)).toEqual([expect.objectContaining({ userId: null, name: DELETED_USER, items: [expect.objectContaining({ assetId: 'GR-0002' }), expect.objectContaining({ assetId: 'GR-0001' })] })]);
  });

  it('nikt nic nie ma → pusta lista', () => {
    expect(gearHolders(createSeed())).toEqual([]);
  });
});

describe('eventSentence', () => {
  const s = createSeed();
  it.each([
    ['CHECKOUT', 'pobranie'],
    ['RETURN', 'zwrot'],
    ['ISSUE_REPORTED', 'zgłoszenie usterki'],
    ['ISSUE_RESOLVED', 'zamknięcie zgłoszenia'],
    ['ASSET_CREATED', 'dodanie sprzętu'],
    ['ASSET_ARCHIVED', 'wycofanie z użytku'],
  ] as const)('%s: osoba · %s · sprzęt (bez form rodzajowych)', (action, what) => {
    expect(eventSentence(s, ev('e', action, '2026-12-09T10:00:00.000Z', 'u-member', 'GR-0003'))).toEqual({
      actor: 'Kuba', what, assetName: 'Rode NTG5', assetId: 'GR-0003',
    });
  });

  it('notatka: dodanie / usunięcie', () => {
    expect(eventSentence(s, ev('e', 'LOAN_NOTE_UPDATED', '2026-12-09T10:00:00.000Z', 'u-member', 'GR-0003', { before: null, after: 'x' })).what).toBe('dodanie notatki');
    expect(eventSentence(s, ev('e', 'LOAN_NOTE_UPDATED', '2026-12-09T10:00:00.000Z', 'u-member', 'GR-0003', { before: 'x', after: null })).what).toBe('usunięcie notatki');
  });

  it('zapis układu: bez sprzętu; nieznany sprzęt: bez nazwy i bez id', () => {
    expect(eventSentence(s, ev('e', 'LAYOUT_SAVED', '2026-12-09T10:00:00.000Z', 'u-admin'))).toEqual({ actor: 'Ola', what: 'zapis układu' });
    expect(eventSentence(s, ev('e', 'CHECKOUT', '2026-12-09T10:00:00.000Z', null, 'GR-9999'))).toEqual({ actor: DELETED_USER, what: 'pobranie' });
  });
});

describe('kolejność po czasie, nie po tekście ISO', () => {
  it('recentEvents i gearHolders: „+00:00” vs „.500Z”', () => {
    const s = withStatus(createSeed(), { 'GR-0001': 'CHECKED_OUT', 'GR-0002': 'CHECKED_OUT' });
    const events = [ev('early', 'CHECKOUT', '2026-12-09T13:30:00+00:00', 'u-member', 'GR-0001'), ev('late', 'CHECKOUT', '2026-12-09T13:30:00.500Z', 'u-member', 'GR-0002')];
    expect(recentEvents({ ...s, events }).map((e) => e.id)).toEqual(['late', 'early']);
    const loans = [loan('l1', 'GR-0001', 'u-member', '2026-12-09T13:30:00.500Z'), loan('l2', 'GR-0002', 'u-admin', '2026-12-09T13:30:00+00:00')];
    expect(gearHolders({ ...s, loans }).map((h) => h.name)).toEqual(['Ola', 'Kuba']);
  });
});

describe('recentEvents', () => {
  it('5 najnowszych, od najnowszego', () => {
    const events = Array.from({ length: 7 }, (_, i) => ev(`e${i}`, 'CHECKOUT', `2026-12-0${i + 1}T10:00:00.000Z`, 'u-member', 'GR-0001'));
    expect(recentEvents({ ...createSeed(), events }).map((e) => e.id)).toEqual(['e6', 'e5', 'e4', 'e3', 'e2']);
  });
});
