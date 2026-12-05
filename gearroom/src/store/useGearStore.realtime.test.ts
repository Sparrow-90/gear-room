import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSeed } from '../domain/seed';
import type { GearState } from '../domain/types';
import { callRpc } from '../data/rpc';
import { loadWorkspace } from '../data/loadWorkspace';
import { loadTeamAdmin } from '../data/loadTeamAdmin';
import { useGearStore } from './useGearStore';

/** Fake supabase client (only the Realtime part is used: data loading and RPCs are mocked below). */
const h = vi.hoisted(() => {
  type FakeChannel = {
    topic: string;
    bindings: { table: string; cb: (payload: unknown) => void }[];
    status: ((s: string) => void) | null;
    on: (type: string, filter: { table: string }, cb: (payload: unknown) => void) => FakeChannel;
    subscribe: (cb: (s: string) => void) => FakeChannel;
  };
  const all: FakeChannel[] = [];
  const open: FakeChannel[] = [];
  const client = {
    channel: vi.fn((topic: string) => {
      const ch: FakeChannel = {
        topic: `realtime:${topic}`,
        bindings: [],
        status: null,
        on: (_t, filter, cb) => { ch.bindings.push({ table: filter.table, cb }); return ch; },
        subscribe: (cb) => { ch.status = cb; return ch; },
      };
      all.push(ch);
      open.push(ch);
      return ch;
    }),
    removeChannel: vi.fn(async (ch: FakeChannel) => {
      const i = open.indexOf(ch);
      if (i >= 0) open.splice(i, 1);
      return 'ok';
    }),
    getChannels: vi.fn(() => [...open]),
    realtime: { disconnect: vi.fn(async () => undefined) },
  };
  return { all, open, client };
});
vi.mock('../auth/supabaseClient', () => ({ supabase: h.client, isDemoMode: () => false }));
vi.mock('../data/rpc', () => ({ callRpc: vi.fn() }));
vi.mock('../data/loadWorkspace', () => ({ loadWorkspace: vi.fn() }));
vi.mock('../data/loadTeamAdmin', () => ({ loadTeamAdmin: vi.fn() }));

const rpc = vi.mocked(callRpc);
const load = vi.mocked(loadWorkspace);
const loadTeam = vi.mocked(loadTeamAdmin);

const WS = 'ws-1';
const ADMIN = 'u-admin';
const MEMBER = 'u-member';

const state = (patch: Partial<GearState> = {}): GearState => ({ ...createSeed(), ...patch });

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

/** Lets pending promises (the async channel setup, reloads) settle without moving the fake clock. */
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

const channel = () => h.all.at(-1)!;
/** A signal (the table argument only labels the change the test simulates: every change arrives as a signal). */
const emit = (_change = 'assets', ch = channel()) => ch.bindings[0].cb({});
/** A channel status; SUBSCRIBED includes the server's postgres_changes ack (the `system` message that makes it live). */
const status = (s: string, ch = channel()) => {
  ch.status!(s);
  if (s === 'SUBSCRIBED') ch.bindings.filter((b) => b.table === undefined).forEach((b) => b.cb({ extension: 'postgres_changes', status: 'ok' }));
};

/** Online and subscribed (the first SUBSCRIBED reload already flushed); mocks cleared. */
async function goLive(userId = ADMIN, ws = WS) {
  load.mockResolvedValue({ ok: true, state: state() });
  loadTeam.mockResolvedValue({ ok: true, invitations: [], link: null });
  await useGearStore.getState().startOnline(userId, ws);
  await settle();
  status('SUBSCRIBED');
  await settle();
  load.mockClear();
  loadTeam.mockClear();
  h.client.removeChannel.mockClear();
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  rpc.mockReset();
  load.mockReset();
  loadTeam.mockReset();
  loadTeam.mockResolvedValue({ ok: true, invitations: [], link: null });
  h.all.length = 0;
  h.open.length = 0;
  h.client.channel.mockClear();
  useGearStore.getState().stopOnline();
  useGearStore.setState(useGearStore.getInitialState());
  h.client.removeChannel.mockClear();
});

afterEach(() => {
  useGearStore.getState().stopOnline();
  vi.useRealTimers();
});

describe('useGearStore — Realtime', () => {
  it('demo: live = off i brak kanału', () => {
    expect(useGearStore.getState().live).toBe('off');
    expect(h.client.channel).not.toHaveBeenCalled();
  });

  it('startOnline: connecting, kanał po wczytaniu danych, SUBSCRIBED → live z cichym przeładowaniem', async () => {
    const d = deferred<Awaited<ReturnType<typeof loadWorkspace>>>();
    load.mockReturnValueOnce(d.promise);
    const p = useGearStore.getState().startOnline(ADMIN, WS);
    expect(useGearStore.getState().live).toBe('connecting');
    await settle();
    expect(h.client.channel).not.toHaveBeenCalled();
    d.resolve({ ok: true, state: state() });
    await p;
    await settle();
    expect(h.client.channel).toHaveBeenCalledTimes(1);
    expect(h.client.channel).toHaveBeenCalledWith(`workspace:${WS}`);
    load.mockResolvedValue({ ok: true, state: state() });
    status('SUBSCRIBED');
    expect(useGearStore.getState().live).toBe('live');
    await settle();
    // Closes the gap between the first load and the join.
    expect(load).toHaveBeenCalledTimes(2);
    expect(useGearStore.getState().dataStatus).toBe('ready');
  });

  it('nieudane pierwsze wczytanie nie otwiera kanału; udane ponowienie go otwiera (jeden)', async () => {
    load.mockResolvedValueOnce({ ok: false, error: 'NETWORK' });
    await useGearStore.getState().startOnline(ADMIN, WS);
    await settle();
    expect(h.client.channel).not.toHaveBeenCalled();
    load.mockResolvedValue({ ok: true, state: state() });
    await useGearStore.getState().reloadWorkspace();
    await useGearStore.getState().reloadWorkspace();
    await settle();
    expect(h.client.channel).toHaveBeenCalledTimes(1);
  });

  it('20 zdarzeń w 100 ms daje jedno reloadWorkspace po 300 ms od ostatniego (Review Focus 1)', async () => {
    await goLive();
    // 20 events spread over ~100 ms.
    for (let i = 0; i < 20; i++) {
      if (i) vi.advanceTimersByTime(5);
      emit(i % 2 ? 'slots' : 'fixtures');
    }
    expect(load).not.toHaveBeenCalled();
    vi.advanceTimersByTime(299);
    expect(load).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith(WS);
    vi.advanceTimersByTime(1000);
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('ciągła seria zdarzeń (co 200 ms przez 5 s): przeładowanie najpóźniej 2 s po pierwszym zdarzeniu serii', async () => {
    await goLive();
    const t0 = Date.now();
    const loadsAt: number[] = [];
    load.mockImplementation(async () => {
      loadsAt.push(Date.now() - t0);
      return { ok: true, state: state() };
    });
    emit();
    for (let t = 200; t < 5000; t += 200) {
      await vi.advanceTimersByTimeAsync(200);
      emit();
    }
    await vi.advanceTimersByTimeAsync(1000);
    // Bursts start at 0, 2000 and 4000 ms: two max-wait reloads, then the trailing one 300 ms after the last event.
    expect(loadsAt).toEqual([2000, 4000, 5100]);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('pojedyncze zdarzenie po serii: znów zwykłe 300 ms', async () => {
    await goLive();
    for (let i = 0; i < 12; i++) {
      emit();
      await vi.advanceTimersByTimeAsync(200);
    }
    await vi.advanceTimersByTimeAsync(2000);
    load.mockClear();
    emit();
    await vi.advanceTimersByTimeAsync(299);
    expect(load).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('nieudane pierwsze wczytanie: live = offline; udane ponowienie: connecting, potem SUBSCRIBED → live', async () => {
    load.mockResolvedValueOnce({ ok: false, error: 'NETWORK' });
    await useGearStore.getState().startOnline(ADMIN, WS);
    expect(useGearStore.getState().dataStatus).toBe('error');
    expect(useGearStore.getState().live).toBe('offline');
    load.mockResolvedValue({ ok: true, state: state() });
    await useGearStore.getState().reloadWorkspace();
    expect(useGearStore.getState().live).toBe('connecting');
    await settle();
    status('SUBSCRIBED');
    expect(useGearStore.getState().live).toBe('live');
  });

  it('nieudane przeładowanie w tle nie zmienia statusu połączenia', async () => {
    await goLive();
    load.mockResolvedValueOnce({ ok: false, error: 'NETWORK' });
    await useGearStore.getState().reloadWorkspace();
    expect(useGearStore.getState().live).toBe('live');
    expect(useGearStore.getState().dataStatus).toBe('ready');
  });

  it('admin dostaje po zdarzeniu także reloadTeam (loadTeamAdmin); member nie', async () => {
    await goLive(ADMIN);
    emit('invitations');
    await vi.advanceTimersByTimeAsync(300);
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(loadTeam).toHaveBeenCalledTimes(1);

    useGearStore.getState().stopOnline();
    await goLive(MEMBER);
    emit('memberships');
    await vi.advanceTimersByTimeAsync(300);
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(loadTeam).not.toHaveBeenCalled();
  });

  it('SUBSCRIBED → CHANNEL_ERROR → SUBSCRIBED: live, offline, live i natychmiastowe przeładowanie (Review Focus 3)', async () => {
    await goLive();
    expect(useGearStore.getState().live).toBe('live');
    const failed = channel();
    status('CHANNEL_ERROR');
    expect(useGearStore.getState().live).toBe('offline');
    await settle();
    expect(load).not.toHaveBeenCalled();
    // The failed channel is replaced after the backoff; its rejoin is the new channel's SUBSCRIBED.
    await vi.advanceTimersByTimeAsync(1000);
    expect(channel()).not.toBe(failed);
    expect(useGearStore.getState().live).toBe('offline');
    status('SUBSCRIBED');
    expect(useGearStore.getState().live).toBe('live');
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(useGearStore.getState().dataStatus).toBe('ready');
  });

  it.each(['TIMED_OUT', 'CLOSED'])('%s → offline', async (s) => {
    await goLive();
    status(s);
    expect(useGearStore.getState().live).toBe('offline');
  });

  it('utrata połączenia anuluje oczekujące przeładowanie z debounce; powrót przeładowuje raz (jedno, nie dwa)', async () => {
    await goLive();
    emit();
    status('CHANNEL_ERROR');
    // Offline the pending reload is dropped (no request while the channel is down): the rejoin reloads instead.
    await vi.advanceTimersByTimeAsync(1000);
    expect(load).not.toHaveBeenCalled();
    status('SUBSCRIBED');
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('stopOnline woła removeChannel; zdarzenie i status po nim nic nie robią (Review Focus 2)', async () => {
    await goLive();
    const old = channel();
    emit('assets', old);
    useGearStore.getState().stopOnline();
    expect(h.client.removeChannel).toHaveBeenCalledWith(old);
    expect(useGearStore.getState().live).toBe('off');
    emit('assets', old);
    status('SUBSCRIBED', old);
    await vi.advanceTimersByTimeAsync(1000);
    expect(load).not.toHaveBeenCalled();
    expect(useGearStore.getState().live).toBe('off');
    expect(useGearStore.getState().mode).toBe('demo');
  });

  it('zmiana konta (startOnline innego usera/organizacji) zamyka stary kanał; jego zdarzenia nie przeładowują nowej sesji (Review Focus 2)', async () => {
    await goLive(ADMIN, WS);
    const old = channel();
    emit('assets', old);
    load.mockResolvedValue({ ok: true, state: state() });
    await useGearStore.getState().startOnline(MEMBER, 'ws-2');
    expect(h.client.removeChannel).toHaveBeenCalledWith(old);
    await settle();
    expect(h.client.channel).toHaveBeenLastCalledWith('workspace:ws-2');
    load.mockClear();
    emit('assets', old);
    status('CHANNEL_ERROR', old);
    status('SUBSCRIBED', old);
    await vi.advanceTimersByTimeAsync(1000);
    expect(load).not.toHaveBeenCalled();
    expect(useGearStore.getState().live).toBe('connecting');
    expect(useGearStore.getState().workspaceId).toBe('ws-2');
  });

  it('w trybie budowy przeładowanie z wyższą wersją układu ustawia layoutChangedRemotely; exitBuild je czyści', async () => {
    await goLive();
    useGearStore.getState().enterBuild();
    expect(useGearStore.getState().build?.baseVersion).toBe(1);
    expect(useGearStore.getState().layoutChangedRemotely).toBe(false);
    // Same version: no flag.
    emit('assets');
    await vi.advanceTimersByTimeAsync(300);
    expect(useGearStore.getState().layoutChangedRemotely).toBe(false);
    load.mockResolvedValue({ ok: true, state: state({ layoutVersion: 2 }) });
    emit('rooms');
    await vi.advanceTimersByTimeAsync(300);
    expect(useGearStore.getState().layoutChangedRemotely).toBe(true);
    // The draft stays.
    expect(useGearStore.getState().build).not.toBeNull();
    useGearStore.getState().exitBuild();
    expect(useGearStore.getState().layoutChangedRemotely).toBe(false);
  });

  it('wyższa wersja poza trybem budowy nie ustawia flagi; enterBuild startuje bez flagi', async () => {
    await goLive();
    load.mockResolvedValue({ ok: true, state: state({ layoutVersion: 5 }) });
    emit('rooms');
    await vi.advanceTimersByTimeAsync(300);
    expect(useGearStore.getState().layoutChangedRemotely).toBe(false);
    useGearStore.getState().enterBuild();
    expect(useGearStore.getState().layoutChangedRemotely).toBe(false);
  });

  it('własny zapis układu nie ustawia flagi (ani na chwilę)', async () => {
    await goLive();
    useGearStore.getState().enterBuild();
    const seen: boolean[] = [];
    const unsub = useGearStore.subscribe((s) => seen.push(s.layoutChangedRemotely));
    rpc.mockResolvedValueOnce({ ok: true, data: { ok: true, layout_version: 2 } });
    load.mockResolvedValue({ ok: true, state: state({ layoutVersion: 2 }) });
    expect(await useGearStore.getState().saveBuild('op-1')).toBe(true);
    // Own save's own events arrive afterwards.
    emit('rooms');
    await vi.advanceTimersByTimeAsync(300);
    unsub();
    expect(seen).not.toContain(true);
    expect(useGearStore.getState().layoutChangedRemotely).toBe(false);
  });

  it('LAYOUT_CONFLICT przy zapisie ustawia flagę (ktoś zmienił układ), szkic zostaje', async () => {
    await goLive();
    useGearStore.getState().enterBuild();
    rpc.mockResolvedValueOnce({ ok: false, error: 'LAYOUT_CONFLICT' });
    load.mockResolvedValue({ ok: true, state: state({ layoutVersion: 2 }) });
    expect(await useGearStore.getState().saveBuild('op-1')).toBe(false);
    expect(useGearStore.getState().build).not.toBeNull();
    expect(useGearStore.getState().layoutChangedRemotely).toBe(true);
  });

  it('stopOnline i startOnline czyszczą flagę', async () => {
    await goLive();
    useGearStore.setState({ layoutChangedRemotely: true });
    useGearStore.getState().stopOnline();
    expect(useGearStore.getState().layoutChangedRemotely).toBe(false);
    useGearStore.setState({ layoutChangedRemotely: true });
    await goLive();
    expect(useGearStore.getState().layoutChangedRemotely).toBe(false);
  });

  it('własna akcja i zdarzenie w tym samym oknie czasowym: dataStatus cały czas ready (Review Focus 4)', async () => {
    await goLive();
    const seen: string[] = [];
    const unsub = useGearStore.subscribe((s) => seen.push(s.dataStatus));
    const slow = deferred<Awaited<ReturnType<typeof loadWorkspace>>>();
    rpc.mockResolvedValueOnce({ ok: true, data: { ok: true } });
    load.mockReturnValueOnce(slow.promise);
    load.mockResolvedValue({ ok: true, state: state() });
    const action = useGearStore.getState().checkoutAsset('GR-0001', undefined, 'op-1');
    emit('loans');
    emit('assets');
    await vi.advanceTimersByTimeAsync(300);
    slow.resolve({ ok: true, state: state() });
    expect(await action).toBe(true);
    await settle();
    unsub();
    expect(load).toHaveBeenCalledTimes(2);
    expect(seen.every((s) => s === 'ready')).toBe(true);
    expect(useGearStore.getState().dataStatus).toBe('ready');
  });
});
