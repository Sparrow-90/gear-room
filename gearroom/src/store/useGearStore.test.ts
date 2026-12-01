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
