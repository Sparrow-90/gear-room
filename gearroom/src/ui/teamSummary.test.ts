import { describe, expect, it } from 'vitest';
import type { PendingInvitation } from '../data/loadTeamAdmin';
import { createSeed } from '../domain/seed';
import type { GearState, Loan } from '../domain/types';
import { FORMER_MEMBER, DELETED_USER } from './actorName';
import { invitationsPreview, longestLoans, teamCounts } from './teamSummary';

const loan = (id: string, assetId: string, borrowerId: string | null, checkedOutAt: string, returnedAt?: string): Loan =>
  ({ id, assetId, borrowerId, checkedOutAt, ...(returnedAt ? { returnedAt } : {}) });

function state(loans: Loan[], archived: string[] = []): GearState {
  const s = createSeed();
  const out = new Set(loans.filter((l) => !l.returnedAt).map((l) => l.assetId));
  return {
    ...s,
    loans,
    assets: s.assets.map((a) => (archived.includes(a.id) ? { ...a, status: 'ARCHIVED' } : out.has(a.id) ? { ...a, status: 'CHECKED_OUT' } : a)),
  };
}
const nameOf = (id: string) => createSeed().assets.find((a) => a.id === id)!.name;

describe('teamCounts', () => {
  it('osoby, osoby ze sprzętem (bez byłych i usuniętych), sztuki poza magazynem (bez wycofanych i zwróconych)', () => {
    const d = state([
      loan('l1', 'GR-0001', 'u-member', '2026-12-01T10:00:00Z'),
      loan('l2', 'GR-0002', 'u-member', '2026-12-02T10:00:00Z'),
      loan('l3', 'GR-0003', 'u-gone', '2026-12-03T10:00:00Z'),
      loan('l4', 'GR-0004', null, '2026-12-03T10:00:00Z'),
      loan('l5', 'GR-0004', 'u-admin', '2026-11-01T10:00:00Z', '2026-11-02T10:00:00Z'),
    ]);
    expect(teamCounts(d)).toEqual({ people: d.users.length, holding: 1, itemsOut: 4 });
  });

  it('wycofany sprzęt się nie liczy', () => {
    const d = state([loan('l1', 'GR-0001', 'u-admin', '2026-12-01T10:00:00Z')], ['GR-0001']);
    expect(teamCounts(d)).toMatchObject({ holding: 0, itemsOut: 0 });
  });
});

describe('longestLoans', () => {
  it('najstarsze pobrania pierwsze, najwyżej n; osoba po imieniu, była i usunięta po etykiecie', () => {
    const d = state([
      loan('l1', 'GR-0001', 'u-member', '2026-12-05T10:00:00Z'),
      loan('l2', 'GR-0002', 'u-gone', '2026-12-01T10:00:00Z'),
      loan('l3', 'GR-0003', null, '2026-12-03T10:00:00+00:00'),
      loan('l4', 'GR-0004', 'u-admin', '2026-12-06T10:00:00Z'),
    ]);
    expect(longestLoans(d)).toEqual([
      { assetId: 'GR-0002', name: nameOf('GR-0002'), category: expect.any(String), person: FORMER_MEMBER, since: '2026-12-01T10:00:00Z' },
      { assetId: 'GR-0003', name: nameOf('GR-0003'), category: expect.any(String), person: DELETED_USER, since: '2026-12-03T10:00:00+00:00' },
      { assetId: 'GR-0001', name: nameOf('GR-0001'), category: 'camera', person: 'Kuba', since: '2026-12-05T10:00:00Z' },
    ]);
    expect(longestLoans(d, 1)).toHaveLength(1);
  });

  it('bez zwróconych i wycofanych; nic poza magazynem → pusto', () => {
    const d = state([
      loan('l1', 'GR-0001', 'u-member', '2026-12-01T10:00:00Z', '2026-12-02T10:00:00Z'),
      loan('l2', 'GR-0002', 'u-member', '2026-12-01T10:00:00Z'),
    ], ['GR-0002']);
    expect(longestLoans(d)).toEqual([]);
  });
});

describe('invitationsPreview', () => {
  const inv = (id: string, expiresAt: string): PendingInvitation => ({ id, email: `${id}@x.pl`, role: 'member', expiresAt });

  it('najszybciej wygasające pierwsze, najwyżej 3 i reszta jako liczba', () => {
    const r = invitationsPreview([inv('d', '2026-12-20T00:00:00Z'), inv('a', '2026-12-14T00:00:00Z'), inv('c', '2026-12-18T00:00:00Z'), inv('b', '2026-12-15T00:00:00Z')]);
    expect(r.shown.map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(r.more).toBe(1);
  });

  it('pusto → nic i 0', () => {
    expect(invitationsPreview([])).toEqual({ shown: [], more: 0 });
  });
});
