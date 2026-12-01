import { beforeEach, describe, expect, it } from 'vitest';
import { useGearStore } from './useGearStore';

const first = () => useGearStore.getState().data.assets[0];

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
});

describe('useGearStore', () => {
  it('checkoutAsset zwraca true i zmienia status', () => {
    const id = first().id;
    expect(useGearStore.getState().checkoutAsset(id)).toBe(true);
    expect(useGearStore.getState().data.assets.find((a) => a.id === id)?.status).toBe('CHECKED_OUT');
    expect(useGearStore.getState().lastError).toBeNull();
  });

  it('błąd reguły ustawia lastError', () => {
    const id = first().id;
    expect(useGearStore.getState().checkoutAsset(id)).toBe(true);
    expect(useGearStore.getState().checkoutAsset(id)).toBe(false);
    expect(useGearStore.getState().lastError).toBe('NOT_AVAILABLE');
  });

  it('focusAsset zwiększa nonce przy kolejnym wywołaniu tego samego assetu', () => {
    const id = first().id;
    useGearStore.getState().focusAsset(id);
    const n1 = useGearStore.getState().focus!.nonce;
    useGearStore.getState().focusAsset(id);
    expect(useGearStore.getState().focus!.nonce).toBeGreaterThan(n1);
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id });
  });

  it('resetDemo przywraca seed', () => {
    const id = first().id;
    useGearStore.getState().checkoutAsset(id);
    useGearStore.getState().setCurrentUser('u-admin');
    useGearStore.getState().resetDemo();
    const s = useGearStore.getState();
    expect(s.data.loans).toHaveLength(0);
    expect(s.currentUserId).toBe('u-member');
    expect(s.view).toBe('explore');
    expect(s.selection).toBeNull();
    expect(s.focus).toBeNull();
  });

  it('uszkodzony localStorage → stan z seeda', async () => {
    localStorage.setItem('gearroom-poc', '{"state":{"data":{"assets":"x"}},"version":1}');
    await useGearStore.persist.rehydrate();
    expect(useGearStore.getState().data.assets.length).toBe(3);
  });
  it('migruje zapis v1 do v2 bez utraty wypożyczeń i zdarzeń', async () => {
    const slots = [1, 2, 3].flatMap((level) => [1, 2, 3].map((i) => (
      { id: `A-${level}-${i}`, fixtureId: 'F-A', label: `A·${level}·${i}`, level, slotIndex: i }
    )));
    const assets = [
      { id: 'GR-0001', assetCode: 'GR-0001', name: 'Sony FX3', category: 'camera', homeSlotId: 'A-2-1', lastSlotId: null, status: 'CHECKED_OUT', version: 2 },
      { id: 'GR-0002', assetCode: 'GR-0002', name: 'Sony FE 24-70 GM II', category: 'lens', homeSlotId: 'A-2-2', lastSlotId: 'A-2-2', status: 'AVAILABLE', version: 1 },
      { id: 'GR-0003', assetCode: 'GR-0003', name: 'Rode NTG5', category: 'microphone', homeSlotId: 'A-1-3', lastSlotId: 'A-1-3', status: 'AVAILABLE', version: 1 },
    ];
    const loan = { id: 'l-1', assetId: 'GR-0001', borrowerId: 'u-member', checkedOutAt: '2026-11-30T10:00:00.000Z' };
    const event = { id: 'e-1', assetId: 'GR-0001', actorId: 'u-member', action: 'CHECKOUT', occurredAt: '2026-11-30T10:00:00.000Z', operationId: 'op-1' };
    const v1 = {
      users: [{ id: 'u-admin', name: 'Ola', role: 'admin' }, { id: 'u-member', name: 'Kuba', role: 'member' }],
      fixtures: [{ id: 'F-A', type: 'shelf', label: 'REGAŁ A', x: -1, z: -2.6, rotation: 0, levels: 3, slotsPerLevel: 3 }],
      slots, assets, loans: [loan], issues: [], events: [event],
    };
    localStorage.setItem('gearroom-poc', JSON.stringify({ state: { data: v1, currentUserId: 'u-admin' }, version: 1 }));
    await useGearStore.persist.rehydrate();
    const s = useGearStore.getState();
    expect(s.currentUserId).toBe('u-admin');
    expect(s.data.loans).toEqual([loan]);
    expect(s.data.events).toEqual([event]);
    expect(s.data.assets).toEqual(assets);
    expect(s.data.slots).toEqual(slots);
    expect(s.data.fixtures).toEqual([{ id: 'F-A', type: 'shelf', prefix: 'A', label: 'REGAŁ A', x: -1, z: -2.75, rotation: 0 }]);
    expect(s.data.layoutVersion).toBe(1);
    expect(s.data.nextFixturePrefix).toBe('B');
  });

  it('zapis v2 wczytuje się bez zmian', async () => {
    const id = first().id;
    useGearStore.getState().checkoutAsset(id);
    const saved = useGearStore.getState().data;
    useGearStore.setState(useGearStore.getInitialState());
    localStorage.setItem('gearroom-poc', JSON.stringify({ state: { data: saved, currentUserId: 'u-member' }, version: 2 }));
    await useGearStore.persist.rehydrate();
    expect(useGearStore.getState().data).toEqual(saved);
    expect(useGearStore.getState().data.loans).toHaveLength(1);
  });

  it('seed v2 ma layoutVersion 1 i kolejny prefiks B', () => {
    const { data } = useGearStore.getState();
    expect(data.layoutVersion).toBe(1);
    expect(data.nextFixturePrefix).toBe('B');
    expect(data.fixtures[0]).toEqual({ id: 'F-A', type: 'shelf', prefix: 'A', label: 'REGAŁ A', x: -1, z: -2.75, rotation: 0 });
  });

  it('select i focusAsset czyszczą lastError z poprzedniej karty', () => {
    const id = first().id;
    useGearStore.getState().checkoutAsset(id);
    useGearStore.getState().checkoutAsset(id);
    expect(useGearStore.getState().lastError).toBe('NOT_AVAILABLE');
    useGearStore.getState().select({ kind: 'asset', id: 'GR-0002' });
    expect(useGearStore.getState().lastError).toBeNull();
    useGearStore.getState().checkoutAsset(id);
    useGearStore.getState().focusAsset('GR-0002');
    expect(useGearStore.getState().lastError).toBeNull();
  });
  it('returnAsset zwraca sprzęt i zamyka wypożyczenie', () => {
    const id = first().id;
    expect(useGearStore.getState().checkoutAsset(id)).toBe(true);
    expect(useGearStore.getState().returnAsset(id, { condition: 'OK' })).toBe(true);
    const s = useGearStore.getState();
    expect(s.lastError).toBeNull();
    expect(s.data.assets.find((a) => a.id === id)?.status).toBe('AVAILABLE');
    expect(s.data.loans.filter((l) => l.assetId === id && !l.returnedAt)).toHaveLength(0);
    expect(s.data.events.at(-1)?.action).toBe('RETURN');
  });

  it('returnAsset bez wypożyczenia ustawia lastError', () => {
    expect(useGearStore.getState().returnAsset(first().id, { condition: 'OK' })).toBe(false);
    expect(useGearStore.getState().lastError).toBe('NO_ACTIVE_LOAN');
  });

  it('reportIssue otwiera zgłoszenie i oznacza sprzęt', () => {
    const id = first().id;
    expect(useGearStore.getState().reportIssue(id, '  Pęknięty obiektyw ')).toBe(true);
    const s = useGearStore.getState();
    expect(s.lastError).toBeNull();
    expect(s.data.assets.find((a) => a.id === id)?.status).toBe('NEEDS_ATTENTION');
    expect(s.data.issues.filter((i) => i.assetId === id && i.status === 'OPEN').map((i) => i.description)).toEqual(['Pęknięty obiektyw']);
    expect(useGearStore.getState().reportIssue(id, 'Drugie')).toBe(false);
    expect(useGearStore.getState().lastError).toBe('ISSUE_ALREADY_OPEN');
  });

  it('resolveIssue: tylko admin zamyka zgłoszenie', () => {
    const id = first().id;
    useGearStore.getState().reportIssue(id, 'Usterka');
    const issueId = useGearStore.getState().data.issues.find((i) => i.assetId === id)!.id;
    expect(useGearStore.getState().resolveIssue(issueId)).toBe(false);
    expect(useGearStore.getState().lastError).toBe('NOT_ADMIN');
    useGearStore.getState().setCurrentUser('u-admin');
    expect(useGearStore.getState().resolveIssue(issueId)).toBe(true);
    const s = useGearStore.getState();
    expect(s.lastError).toBeNull();
    expect(s.data.issues.find((i) => i.id === issueId)?.status).toBe('RESOLVED');
    expect(s.data.assets.find((a) => a.id === id)?.status).toBe('AVAILABLE');
  });

  it('powtórzony operationId liczy się jako sukces bez drugiego wypożyczenia', () => {
    const id = first().id;
    expect(useGearStore.getState().checkoutAsset(id, 'op-1')).toBe(true);
    expect(useGearStore.getState().checkoutAsset(id, 'op-2')).toBe(false);
    expect(useGearStore.getState().lastError).toBe('NOT_AVAILABLE');
    const events = useGearStore.getState().data.events.length;
    expect(useGearStore.getState().checkoutAsset(id, 'op-1')).toBe(true);
    const s = useGearStore.getState();
    expect(s.lastError).toBeNull();
    expect(s.data.loans.filter((l) => l.assetId === id)).toHaveLength(1);
    expect(s.data.events).toHaveLength(events);
  });
});
