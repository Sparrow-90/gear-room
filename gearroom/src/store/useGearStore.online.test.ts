import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createShelfSeed } from '../domain/seed';
import type { GearState } from '../domain/types';
import { callRpc } from '../data/rpc';
import { loadWorkspace } from '../data/loadWorkspace';
import { errorMessage, useGearStore } from './useGearStore';

vi.mock('../data/rpc', () => ({ callRpc: vi.fn() }));
vi.mock('../data/loadWorkspace', () => ({ loadWorkspace: vi.fn() }));

const rpc = vi.mocked(callRpc);
const load = vi.mocked(loadWorkspace);

const USER = 'u-admin';
const WS = 'ws-1';

/** Server state: the seed, with GR-0001 checked out by someone else (as after a concurrent checkout). */
function serverState(patch: (s: GearState) => GearState = (s) => s): GearState {
  return patch(createShelfSeed());
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

async function goOnline(state = serverState()) {
  load.mockResolvedValueOnce({ ok: true, state });
  await useGearStore.getState().startOnline(USER, WS);
  load.mockClear();
}

beforeEach(() => {
  localStorage.clear();
  rpc.mockReset();
  load.mockReset();
  useGearStore.setState({ ...useGearStore.getInitialState(), data: createShelfSeed() });
});

describe('useGearStore — tryb online', () => {
  it('startOnline wczytuje workspace i ustawia tryb, użytkownika i status', async () => {
    await goOnline();
    const s = useGearStore.getState();
    expect(s.mode).toBe('online');
    expect(s.workspaceId).toBe(WS);
    expect(s.currentUserId).toBe(USER);
    expect(s.dataStatus).toBe('ready');
    expect(s.data.assets).toHaveLength(3);
  });

  it('startOnline czyści poprzednie dane, wybór, build i błąd przed wczytaniem', async () => {
    useGearStore.setState({ selection: { kind: 'asset', id: 'GR-0001' }, lastError: 'NOT_AVAILABLE' });
    useGearStore.getState().setCurrentUser('u-admin');
    useGearStore.getState().enterBuild();
    const d = deferred<Awaited<ReturnType<typeof loadWorkspace>>>();
    load.mockReturnValueOnce(d.promise);
    const p = useGearStore.getState().startOnline(USER, WS);
    let s = useGearStore.getState();
    expect(s.dataStatus).toBe('loading');
    expect(s.data.assets).toEqual([]);
    expect(s.data.users).toEqual([]);
    expect(s.selection).toBeNull();
    expect(s.build).toBeNull();
    expect(s.lastError).toBeNull();
    d.resolve({ ok: true, state: serverState() });
    await p;
    s = useGearStore.getState();
    expect(s.dataStatus).toBe('ready');
    expect(s.data.assets).toHaveLength(3);
  });

  it('startOnline z błędem sieci daje dataStatus error', async () => {
    load.mockResolvedValueOnce({ ok: false, error: 'NETWORK' });
    await useGearStore.getState().startOnline(USER, WS);
    expect(useGearStore.getState().dataStatus).toBe('error');
    expect(useGearStore.getState().data.assets).toEqual([]);
  });

  it('wczytanie, które skończyło się po stopOnline, nie wraca do store', async () => {
    const d = deferred<Awaited<ReturnType<typeof loadWorkspace>>>();
    load.mockReturnValueOnce(d.promise);
    const p = useGearStore.getState().startOnline(USER, WS);
    useGearStore.getState().stopOnline();
    d.resolve({ ok: true, state: serverState((s) => ({ ...s, assets: s.assets.slice(0, 1) })) });
    await p;
    const s = useGearStore.getState();
    expect(s.mode).toBe('demo');
    expect(s.data.assets).not.toHaveLength(1);
  });

  it('stopOnline czyści dane i wraca do demo', async () => {
    await goOnline();
    useGearStore.getState().select({ kind: 'asset', id: 'GR-0001' });
    useGearStore.getState().stopOnline();
    const s = useGearStore.getState();
    expect(s.mode).toBe('demo');
    expect(s.workspaceId).toBeNull();
    expect(s.dataStatus).toBe('idle');
    expect(s.selection).toBeNull();
    expect(s.build).toBeNull();
    expect(s.lastError).toBeNull();
    expect(s.layoutIssues).toBeNull();
  });

  it('partialize w online zwraca {}, w demo dane', async () => {
    const partialize = useGearStore.persist.getOptions().partialize!;
    expect(partialize(useGearStore.getState())).toHaveProperty('data');
    await goOnline();
    expect(partialize(useGearStore.getState())).toEqual({});
    const saved = JSON.parse(localStorage.getItem('gearroom-poc') ?? '{}') as { state?: unknown };
    expect(saved.state).toEqual({});
  });

  it('checkoutAsset w online wywołuje checkout_asset, przeładowuje i zwraca true', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: true, data: { ok: true } });
    load.mockResolvedValueOnce({ ok: true, state: serverState() });
    const ok = await useGearStore.getState().checkoutAsset('GR-0001', undefined, 'op-1');
    expect(ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith('checkout_asset', { p_asset_id: 'GR-0001', p_operation_id: 'op-1' });
    expect(load).toHaveBeenCalledWith(WS);
    expect(rpc.mock.invocationCallOrder[0]).toBeLessThan(load.mock.invocationCallOrder[0]);
    expect(useGearStore.getState().lastError).toBeNull();
  });

  it('pozostałe akcje wysyłają argumenty jak w migracjach (null zamiast undefined)', async () => {
    await goOnline();
    rpc.mockResolvedValue({ ok: true, data: { ok: true } });
    load.mockResolvedValue({ ok: true, state: serverState() });
    const s = useGearStore.getState();
    await s.returnAsset('GR-0001', { condition: 'OK' }, 'op-r');
    await s.returnAsset('GR-0001', { condition: 'NEEDS_ATTENTION', note: 'rysa', slotId: 'A-1-2' }, 'op-r2');
    await s.reportIssue('GR-0001', 'nie działa', 'op-i');
    await s.resolveIssue('iss-1', 'op-ri');
    await s.createAsset({ name: 'Mikser', category: 'microphone', serial: '', homeSlotId: 'A-1-3' }, 'op-c');
    await s.updateAsset('GR-0001', { name: 'FX3', homeSlotId: 'A-1-2' }, 'op-u');
    await s.archiveAsset('GR-0001', 'op-a');
    expect(rpc.mock.calls).toEqual([
      ['return_asset', { p_asset_id: 'GR-0001', p_condition: 'OK', p_note: null, p_slot_id: null, p_operation_id: 'op-r' }],
      ['return_asset', { p_asset_id: 'GR-0001', p_condition: 'NEEDS_ATTENTION', p_note: 'rysa', p_slot_id: 'A-1-2', p_operation_id: 'op-r2' }],
      ['report_issue', { p_asset_id: 'GR-0001', p_description: 'nie działa', p_operation_id: 'op-i' }],
      ['resolve_issue', { p_issue_id: 'iss-1', p_operation_id: 'op-ri' }],
      ['create_asset', { p_name: 'Mikser', p_category: 'microphone', p_serial: '', p_home_slot_id: 'A-1-3', p_operation_id: 'op-c' }],
      ['update_asset', { p_asset_id: 'GR-0001', p_patch: { name: 'FX3', homeSlotId: 'A-1-2' }, p_operation_id: 'op-u' }],
      ['archive_asset', { p_asset_id: 'GR-0001', p_operation_id: 'op-a' }],
    ]);
    expect(load).toHaveBeenCalledTimes(7);
  });

  it('NOT_AVAILABLE: false, lastError i przeładowanie (dwie osoby, ten sam sprzęt)', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: false, error: 'NOT_AVAILABLE' });
    const taken = serverState((s) => ({
      ...s,
      assets: s.assets.map((a) => (a.id === 'GR-0001' ? { ...a, status: 'CHECKED_OUT' as const } : a)),
    }));
    load.mockResolvedValueOnce({ ok: true, state: taken });
    const ok = await useGearStore.getState().checkoutAsset('GR-0001', undefined, 'op-1');
    expect(ok).toBe(false);
    expect(useGearStore.getState().lastError).toBe('NOT_AVAILABLE');
    expect(load).toHaveBeenCalledTimes(1);
    expect(useGearStore.getState().data.assets.find((a) => a.id === 'GR-0001')?.status).toBe('CHECKED_OUT');
  });

  it.each([
    'LAYOUT_CONFLICT', 'ACTIVE_LOAN', 'UNKNOWN_ASSET', 'UNKNOWN_ISSUE', 'UNKNOWN_SLOT', 'NO_ACTIVE_LOAN',
    'OPEN_ISSUE', 'ISSUE_ALREADY_OPEN', 'SLOT_OCCUPIED', 'SLOT_MOUNT_MISMATCH', 'NOT_BORROWER',
  ])('%s (nieaktualny widok) przeładowuje dane', async (code) => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: false, error: code });
    load.mockResolvedValueOnce({ ok: true, state: serverState() });
    expect(await useGearStore.getState().archiveAsset('GR-0001', 'op')).toBe(false);
    expect(useGearStore.getState().lastError).toBe(code);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('NETWORK: false, lastError NETWORK, bez przeładowania; tekst komunikatu', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: false, error: 'NETWORK' });
    const ok = await useGearStore.getState().reportIssue('GR-0001', 'opis', 'op');
    expect(ok).toBe(false);
    expect(useGearStore.getState().lastError).toBe('NETWORK');
    expect(load).not.toHaveBeenCalled();
    expect(errorMessage.NETWORK).toBe('Brak połączenia z serwerem. Spróbuj ponownie.');
  });

  it('SERVER_ERROR (e.g. 40P01 from callRpc): generic text, not "Nieprawidłowe dane", no reload', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: false, error: 'SERVER_ERROR' });
    expect(await useGearStore.getState().reportIssue('GR-0001', 'opis', 'op')).toBe(false);
    expect(useGearStore.getState().lastError).toBe('SERVER_ERROR');
    expect(load).not.toHaveBeenCalled();
    expect(errorMessage.SERVER_ERROR).toBe('Coś poszło nie tak. Spróbuj ponownie.');
    expect(errorMessage.SERVER_ERROR).not.toBe(errorMessage.INVALID_INPUT);
  });

  it.each(['EMPTY_NAME', 'INVALID_INPUT', 'INVALID_LAYOUT'])('%s nie przeładowuje danych', async (code) => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: false, error: code });
    expect(await useGearStore.getState().archiveAsset('GR-0001', 'op')).toBe(false);
    expect(useGearStore.getState().lastError).toBe(code);
    expect(load).not.toHaveBeenCalled();
  });

  it('NOT_MEMBER ma własny tekst', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: false, error: 'NOT_MEMBER' });
    expect(await useGearStore.getState().checkoutAsset('GR-0001', undefined, 'op')).toBe(false);
    expect(useGearStore.getState().lastError).toBe('NOT_MEMBER');
    expect(errorMessage.NOT_MEMBER).toBe('Nie należysz już do tej organizacji.');
  });

  it('saveBuild wysyła draft w kształcie Fixture, przy sukcesie kończy build', async () => {
    await goOnline();
    useGearStore.getState().enterBuild();
    useGearStore.getState().renameDraftFixture('F-A', 'Regał główny');
    const { draft, baseVersion } = useGearStore.getState().build!;
    rpc.mockResolvedValueOnce({ ok: true, data: { ok: true } });
    load.mockResolvedValueOnce({ ok: true, state: serverState((s) => ({ ...s, layoutVersion: baseVersion + 1 })) });
    expect(await useGearStore.getState().saveBuild('op-s')).toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('save_layout', { p_fixtures: draft, p_expected_version: baseVersion, p_operation_id: 'op-s' });
    expect(useGearStore.getState().build).toBeNull();
  });

  it('saveBuild: gdy przeładowanie po zapisie zostało wyprzedzone (Realtime), build nie kończy się na starym układzie', async () => {
    await goOnline();
    useGearStore.getState().enterBuild();
    useGearStore.getState().renameDraftFixture('F-A', 'Regał główny');
    const { baseVersion } = useGearStore.getState().build!;
    const saved = serverState((s) => ({
      ...s,
      layoutVersion: baseVersion + 1,
      fixtures: s.fixtures.map((f) => (f.id === 'F-A' ? { ...f, label: 'Regał główny' } : f)),
    }));
    // The save's own reload (seq 1) is overtaken by a Realtime reload (seq 2) that is still loading when seq 1 ends.
    const own = deferred<Awaited<ReturnType<typeof loadWorkspace>>>();
    const live = deferred<Awaited<ReturnType<typeof loadWorkspace>>>();
    rpc.mockResolvedValueOnce({ ok: true, data: { ok: true } });
    load.mockReturnValueOnce(own.promise).mockReturnValueOnce(live.promise).mockResolvedValue({ ok: true, state: saved });
    // Whenever build mode ends, the saved world must already show the saved layout (no frame with the old one).
    const stale: string[] = [];
    const unsub = useGearStore.subscribe((s, prev) => {
      if (prev.build && !s.build && s.data.layoutVersion <= baseVersion) stale.push('build ended on the old layout');
    });
    const p = useGearStore.getState().saveBuild('op-s');
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    void useGearStore.getState().reloadWorkspace();
    own.resolve({ ok: true, state: saved });
    expect(await p).toBe(true);
    live.resolve({ ok: true, state: saved });
    await vi.waitFor(() => expect(useGearStore.getState().data.layoutVersion).toBe(baseVersion + 1));
    unsub();
    expect(stale).toEqual([]);
    expect(useGearStore.getState().build).toBeNull();
    expect(useGearStore.getState().data.fixtures.find((f) => f.id === 'F-A')?.label).toBe('Regał główny');
  });

  it('saveBuild w trakcie zapisu: drugie wywołanie zwraca false bez RPC; porażka zdejmuje saving', async () => {
    await goOnline();
    useGearStore.getState().enterBuild();
    useGearStore.getState().renameDraftFixture('F-A', 'Mój regał');
    const call = deferred<Awaited<ReturnType<typeof callRpc>>>();
    rpc.mockReturnValueOnce(call.promise);
    const first = useGearStore.getState().saveBuild('op-1');
    expect(useGearStore.getState().build!.saving).toBe(true);
    expect(useGearStore.getState().build!.attempt).toEqual({ draft: useGearStore.getState().build!.draft, n: 1 });
    expect(await useGearStore.getState().saveBuild('op-2')).toBe(false);
    expect(rpc).toHaveBeenCalledTimes(1);
    call.resolve({ ok: false, error: 'NETWORK' });
    expect(await first).toBe(false);
    expect(useGearStore.getState().build!.saving).toBe(false);
    expect(useGearStore.getState().build!.attempt!.n).toBe(1);
  });

  it('spóźniona porażka starego zapisu nie zdejmuje saving z nowego trybu budowy', async () => {
    await goOnline();
    const st = () => useGearStore.getState();
    st().enterBuild();
    st().renameDraftFixture('F-A', 'Pierwszy');
    const first = deferred<Awaited<ReturnType<typeof callRpc>>>();
    rpc.mockReturnValueOnce(first.promise);
    const p1 = st().saveBuild('op-1');
    st().exitBuild();
    st().enterBuild();
    st().renameDraftFixture('F-A', 'Drugi');
    const second = deferred<Awaited<ReturnType<typeof callRpc>>>();
    rpc.mockReturnValueOnce(second.promise);
    const p2 = st().saveBuild('op-2');
    expect(st().build!.saving).toBe(true);
    first.resolve({ ok: false, error: 'NETWORK' });
    expect(await p1).toBe(false);
    expect(st().build!.saving).toBe(true);
    expect(st().build!.attempt!.n).toBe(1);
    second.resolve({ ok: false, error: 'NETWORK' });
    expect(await p2).toBe(false);
    expect(st().build!.saving).toBe(false);
  });

  it('spóźniony sukces starego zapisu nie zamyka nowego trybu budowy', async () => {
    await goOnline();
    const st = () => useGearStore.getState();
    st().enterBuild();
    st().renameDraftFixture('F-A', 'Pierwszy');
    const first = deferred<Awaited<ReturnType<typeof callRpc>>>();
    rpc.mockReturnValueOnce(first.promise);
    load.mockResolvedValue({ ok: true, state: serverState() });
    const p1 = st().saveBuild('op-1');
    st().exitBuild();
    st().enterBuild();
    st().renameDraftFixture('F-A', 'Drugi');
    const reentered = st().build;
    first.resolve({ ok: true, data: { ok: true } });
    expect(await p1).toBe(true);
    expect(st().build).toBe(reentered);
  });

  it('saveBuild, którego RPC rzuca wyjątek, zdejmuje saving', async () => {
    await goOnline();
    useGearStore.getState().enterBuild();
    useGearStore.getState().renameDraftFixture('F-A', 'Mój regał');
    rpc.mockRejectedValueOnce(new Error('x'));
    await expect(useGearStore.getState().saveBuild('op-1')).rejects.toThrow('x');
    expect(useGearStore.getState().build!.saving).toBe(false);
  });

  it('saveBuild z LAYOUT_CONFLICT: draft zostaje, dane się przeładowują', async () => {
    await goOnline();
    useGearStore.getState().enterBuild();
    useGearStore.getState().renameDraftFixture('F-A', 'Mój regał');
    const build = useGearStore.getState().build!;
    rpc.mockResolvedValueOnce({ ok: false, error: 'LAYOUT_CONFLICT' });
    load.mockResolvedValueOnce({ ok: true, state: serverState((s) => ({ ...s, layoutVersion: s.layoutVersion + 1 })) });
    expect(await useGearStore.getState().saveBuild('op-s')).toBe(false);
    const s = useGearStore.getState();
    expect(s.build).toMatchObject({ baseVersion: build.baseVersion, dirty: true, saving: false });
    expect(s.build!.draft).toBe(build.draft);
    expect(s.lastError).toBe('LAYOUT_CONFLICT');
    expect(load).toHaveBeenCalledTimes(1);
    expect(s.data.layoutVersion).toBe(build.baseVersion + 1);
  });

  it('INVALID_LAYOUT z issues ustawia layoutIssues; zmiana draftu i wyjście je czyszczą', async () => {
    await goOnline();
    useGearStore.getState().enterBuild();
    useGearStore.getState().renameDraftFixture('F-A', 'X');
    const issues = [{ code: 'EMPTY_NAME', fixtureId: 'F-A' }];
    rpc.mockResolvedValueOnce({ ok: false, error: 'INVALID_LAYOUT', issues });
    expect(await useGearStore.getState().saveBuild('op-s')).toBe(false);
    expect(useGearStore.getState().lastError).toBe('INVALID_LAYOUT');
    expect(useGearStore.getState().layoutIssues).toEqual(issues);
    expect(useGearStore.getState().build).not.toBeNull();
    useGearStore.getState().renameDraftFixture('F-A', 'Y');
    expect(useGearStore.getState().layoutIssues).toBeNull();
    rpc.mockResolvedValueOnce({ ok: false, error: 'INVALID_LAYOUT', issues });
    await useGearStore.getState().saveBuild('op-s2');
    useGearStore.getState().exitBuild();
    expect(useGearStore.getState().layoutIssues).toBeNull();
  });

  it('zaznaczony asset, którego nie ma po przeładowaniu, daje selection null', async () => {
    await goOnline();
    useGearStore.getState().focusAsset('GR-0002');
    rpc.mockResolvedValueOnce({ ok: true, data: { ok: true } });
    load.mockResolvedValueOnce({ ok: true, state: serverState((s) => ({ ...s, assets: s.assets.filter((a) => a.id !== 'GR-0002') })) });
    await useGearStore.getState().checkoutAsset('GR-0001', undefined, 'op');
    expect(useGearStore.getState().selection).toBeNull();
    expect(useGearStore.getState().focus).toBeNull();
  });

  it('zaznaczony regał i slot usunięte z układu czyszczą zaznaczenie; istniejące zostaje', async () => {
    await goOnline();
    const without = serverState((s) => ({
      ...s,
      fixtures: s.fixtures.slice(1),
      slots: s.slots.filter((sl) => sl.fixtureId !== s.fixtures[0].id),
    }));
    const removed = serverState().fixtures[0].id;
    useGearStore.getState().select({ kind: 'fixture', id: removed });
    load.mockResolvedValueOnce({ ok: true, state: without });
    await useGearStore.getState().reloadWorkspace();
    expect(useGearStore.getState().selection).toBeNull();

    const slot = serverState().slots.find((sl) => sl.fixtureId === removed)!.id;
    await goOnline();
    useGearStore.getState().select({ kind: 'slot', id: slot });
    load.mockResolvedValueOnce({ ok: true, state: without });
    await useGearStore.getState().reloadWorkspace();
    expect(useGearStore.getState().selection).toBeNull();

    useGearStore.getState().select({ kind: 'asset', id: 'GR-0001' });
    load.mockResolvedValueOnce({ ok: true, state: without });
    expect(await useGearStore.getState().reloadWorkspace()).toBe(true);
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0001' });
  });

  it('nieudane przeładowanie zostawia dane i status ready', async () => {
    await goOnline();
    load.mockResolvedValueOnce({ ok: false, error: 'NETWORK' });
    expect(await useGearStore.getState().reloadWorkspace()).toBe(false);
    expect(useGearStore.getState().dataStatus).toBe('ready');
    expect(useGearStore.getState().data.assets).toHaveLength(3);
  });

  it('createAsset w online zwraca true, a kod pochodzi z przeładowania', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: true, data: { ok: true, asset_id: 'new-id', asset_code: 'GR-0042' } });
    load.mockResolvedValueOnce({
      ok: true,
      state: serverState((s) => ({
        ...s,
        assets: [...s.assets, { id: 'new-id', assetCode: 'GR-0042', name: 'Mikser', category: 'microphone', status: 'AVAILABLE', homeSlotId: 'A-1-3', lastSlotId: 'A-1-3', version: 1 }],
      })),
    });
    expect(await useGearStore.getState().createAsset({ name: 'Mikser', category: 'microphone', serial: '', homeSlotId: 'A-1-3' }, 'op-c')).toBe(true);
    const codes = useGearStore.getState().data.assets.map((a) => a.assetCode);
    expect(codes).toContain('GR-0042');
    expect(codes).not.toContain('GR-0004');
  });
  it('resetDemo i setCurrentUser nic nie robią w trybie online', async () => {
    await goOnline();
    useGearStore.getState().select({ kind: 'asset', id: 'GR-0001' });
    const before = useGearStore.getState();
    useGearStore.getState().resetDemo();
    useGearStore.getState().setCurrentUser('u-member');
    const s = useGearStore.getState();
    expect(s.data).toBe(before.data);
    expect(s.currentUserId).toBe(USER);
    expect(s.selection).toEqual({ kind: 'asset', id: 'GR-0001' });
    expect(s.mode).toBe('online');
  });

  it('startOnline(B) w trakcie wczytywania A: dane A nigdy nie trafiają do store', async () => {
    const a = deferred<Awaited<ReturnType<typeof loadWorkspace>>>();
    const b = deferred<Awaited<ReturnType<typeof loadWorkspace>>>();
    load.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    const pa = useGearStore.getState().startOnline('user-a', 'ws-a');
    const pb = useGearStore.getState().startOnline('user-b', 'ws-b');
    expect(load).toHaveBeenNthCalledWith(1, 'ws-a');
    expect(load).toHaveBeenNthCalledWith(2, 'ws-b');
    const stateB = serverState((s) => ({ ...s, assets: s.assets.slice(0, 1) }));
    b.resolve({ ok: true, state: stateB });
    await pb;
    a.resolve({ ok: true, state: serverState() });
    await pa;
    const s = useGearStore.getState();
    expect(s.workspaceId).toBe('ws-b');
    expect(s.currentUserId).toBe('user-b');
    expect(s.data).toBe(stateB);
  });

  it('starsze przeładowanie zakończone później nie nadpisuje nowszego', async () => {
    await goOnline();
    const older = deferred<Awaited<ReturnType<typeof loadWorkspace>>>();
    const newer = deferred<Awaited<ReturnType<typeof loadWorkspace>>>();
    load.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    const p1 = useGearStore.getState().reloadWorkspace();
    const p2 = useGearStore.getState().reloadWorkspace();
    const fresh = serverState((s) => ({ ...s, layoutVersion: 7 }));
    newer.resolve({ ok: true, state: fresh });
    expect(await p2).toBe(true);
    older.resolve({ ok: true, state: serverState((s) => ({ ...s, layoutVersion: 6 })) });
    expect(await p1).toBe(false);
    expect(useGearStore.getState().data).toBe(fresh);
  });

  it('checkoutAsset z notatką wysyła p_note; bez notatki (też pustej) bez p_note', async () => {
    await goOnline();
    rpc.mockResolvedValue({ ok: true, data: { ok: true } });
    load.mockResolvedValue({ ok: true, state: serverState() });
    await useGearStore.getState().checkoutAsset('GR-0001', { note: 'dla Piotrka' }, 'op-1');
    expect(rpc).toHaveBeenLastCalledWith('checkout_asset', { p_asset_id: 'GR-0001', p_operation_id: 'op-1', p_note: 'dla Piotrka' });
    await useGearStore.getState().checkoutAsset('GR-0001', { note: '  ' }, 'op-2');
    expect(rpc).toHaveBeenLastCalledWith('checkout_asset', { p_asset_id: 'GR-0001', p_operation_id: 'op-2' });
    await useGearStore.getState().checkoutAsset('GR-0001', {}, 'op-3');
    expect(rpc).toHaveBeenLastCalledWith('checkout_asset', { p_asset_id: 'GR-0001', p_operation_id: 'op-3' });
  });

  it('setLoanNote w online wywołuje set_loan_note z parametrami i przeładowuje', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: true, data: { ok: true } });
    load.mockResolvedValueOnce({ ok: true, state: serverState() });
    expect(await useGearStore.getState().setLoanNote('GR-0001', 'nowa', 'op-9')).toBe(true);
    expect(rpc).toHaveBeenCalledWith('set_loan_note', { p_asset_id: 'GR-0001', p_note: 'nowa', p_operation_id: 'op-9' });
    expect(load).toHaveBeenCalledWith(WS);
  });
});
