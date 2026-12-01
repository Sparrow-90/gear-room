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
});
