import { describe, expect, it } from 'vitest';
import { createSeed } from './seed';
import { checkout, reportIssue } from './rules';
import { assetInSlot, selectAssetView, statusLabel } from './selectors';
import type { GearState, OpContext } from './types';

function ctx(actorId: string, opId: string): OpContext {
  let n = 0;
  return { actorId, now: '2026-01-01T10:00:00.000Z', operationId: opId, newId: () => `${opId}-id${++n}` };
}
function ok(r: ReturnType<typeof checkout>): GearState {
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`);
  return r.state;
}

describe('selectAssetView — usunięty pożyczający', () => {
  it('pożyczka z borrowerId null: brak borrower, bez wyjątku', () => {
    const s = ok(checkout(createSeed(), 'GR-0001', ctx('u-kuba', 'o1')));
    const nulled: GearState = { ...s, loans: s.loans.map((l) => ({ ...l, borrowerId: null })) };
    const view = selectAssetView(nulled, 'GR-0001');
    expect(view?.loan?.borrowerId).toBeNull();
    expect(view?.borrower).toBeUndefined();
  });
});

describe('selectAssetView', () => {
  it('zwraca widok z home slotem i regałem; bez wypożyczenia i zgłoszenia', () => {
    const view = selectAssetView(createSeed(), 'GR-0001');
    expect(view?.asset.id).toBe('GR-0001');
    expect(view?.homeSlot?.id).toBe('A-2-1');
    expect(view?.fixture?.id).toBe('F-A');
    expect(view?.loan).toBeUndefined();
    expect(view?.borrower).toBeUndefined();
    expect(view?.issue).toBeUndefined();
  });

  it('po checkoucie zawiera wypożyczenia i pożyczającego', () => {
    const s = ok(checkout(createSeed(), 'GR-0001', ctx('u-member', 'op-1')));
    const view = selectAssetView(s, 'GR-0001');
    expect(view?.borrower?.name).toBe('Kuba');
    expect(view?.loan?.borrowerId).toBe('u-member');
    expect(view?.homeSlot?.id).toBe('A-2-1');
  });

  it('zawiera otwarte zgłoszenie', () => {
    const s = ok(reportIssue(createSeed(), 'GR-0002', 'pęknięta soczewka', ctx('u-member', 'op-2')));
    expect(selectAssetView(s, 'GR-0002')?.issue?.description).toBe('pęknięta soczewka');
  });

  it('wycofany sprzęt bez slotu domowego → widok bez homeSlot i fixture', () => {
    const seed = createSeed();
    const s: GearState = {
      ...seed,
      assets: seed.assets.map((a) => (a.id === 'GR-0003' ? { ...a, status: 'ARCHIVED', homeSlotId: null, lastSlotId: null } : a)),
    };
    const view = selectAssetView(s, 'GR-0003');
    expect(view?.asset.id).toBe('GR-0003');
    expect(view?.homeSlot).toBeUndefined();
    expect(view?.fixture).toBeUndefined();
    expect(assetInSlot(s, 'A-1-3')).toBeUndefined();
  });

  it('nieznane id → undefined', () => {
    expect(selectAssetView(createSeed(), 'GR-9999')).toBeUndefined();
  });
});

describe('assetInSlot', () => {
  it('zwraca urządzenie po homeSlotId', () => {
    expect(assetInSlot(createSeed(), 'A-1-3')?.id).toBe('GR-0003');
  });

  it('pusty slot → undefined', () => {
    expect(assetInSlot(createSeed(), 'A-3-3')).toBeUndefined();
  });
});

describe('statusLabel', () => {
  it('mapuje statusy na polskie etykiety', () => {
    expect(statusLabel('AVAILABLE')).toBe('Dostępny');
    expect(statusLabel('CHECKED_OUT')).toBe('Pobrany');
    expect(statusLabel('NEEDS_ATTENTION')).toBe('Wymaga uwagi');
    expect(statusLabel('ARCHIVED')).toBe('Wycofany');
  });
});
