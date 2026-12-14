import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fetchWelcomed, markWelcomed } = vi.hoisted(() => ({
  fetchWelcomed: vi.fn(),
  markWelcomed: vi.fn(async () => {}),
}));
vi.mock('../data/welcome', () => ({ fetchWelcomed, markWelcomed }));

import { useOnboardingStore } from './useOnboardingStore';

describe('useOnboardingStore', () => {
  beforeEach(() => useOnboardingStore.getState().reset());

  it('openHelp sets helpOpen; closeHelp clears it', () => {
    useOnboardingStore.getState().openHelp();
    expect(useOnboardingStore.getState().helpOpen).toBe(true);
    useOnboardingStore.getState().closeHelp();
    expect(useOnboardingStore.getState().helpOpen).toBe(false);
  });

  it('openHelp clears the spotlight so Help never sits under its dim', () => {
    useOnboardingStore.setState({ spotlight: 'list' });
    useOnboardingStore.getState().openHelp();
    expect(useOnboardingStore.getState().spotlight).toBeNull();
    expect(useOnboardingStore.getState().helpOpen).toBe(true);
  });

  it('reset clears helpOpen', () => {
    useOnboardingStore.getState().openHelp();
    useOnboardingStore.getState().reset();
    expect(useOnboardingStore.getState().helpOpen).toBe(false);
  });
});

describe('useOnboardingStore dialog', () => {
  beforeEach(() => useOnboardingStore.getState().reset());

  it('startTutorial closes help and opens the cards; reset clears dialog', () => {
    useOnboardingStore.getState().openHelp();
    useOnboardingStore.getState().startTutorial();
    expect(useOnboardingStore.getState().helpOpen).toBe(false);
    expect(useOnboardingStore.getState().dialog).toBe('cards');
    useOnboardingStore.getState().reset();
    expect(useOnboardingStore.getState().dialog).toBeNull();
  });
});

describe('useOnboardingStore welcome', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    useOnboardingStore.getState().reset();
  });

  it('welcomed false -> show + dialog welcome', async () => {
    fetchWelcomed.mockResolvedValue(false);
    await useOnboardingStore.getState().loadWelcome('u1', 'w1');
    expect(useOnboardingStore.getState().welcome).toBe('show');
    expect(useOnboardingStore.getState().dialog).toBe('welcome');
  });

  it('welcomed true or null -> seen, no dialog', async () => {
    for (const v of [true, null]) {
      useOnboardingStore.getState().reset();
      fetchWelcomed.mockResolvedValue(v);
      await useOnboardingStore.getState().loadWelcome('u1', 'w1');
      expect(useOnboardingStore.getState().welcome).toBe('seen');
      expect(useOnboardingStore.getState().dialog).toBeNull();
    }
  });

  it('sessionStorage flag -> seen without RPC', async () => {
    sessionStorage.setItem('gearroom.welcomed.u1.w1', '1');
    await useOnboardingStore.getState().loadWelcome('u1', 'w1');
    expect(fetchWelcomed).not.toHaveBeenCalled();
    expect(useOnboardingStore.getState().welcome).toBe('seen');
  });

  it('dismissWelcome(cards) marks once, stores flag, opens cards', async () => {
    fetchWelcomed.mockResolvedValue(false);
    await useOnboardingStore.getState().loadWelcome('u1', 'w1');
    useOnboardingStore.getState().dismissWelcome('cards');
    expect(markWelcomed).toHaveBeenCalledTimes(1);
    expect(useOnboardingStore.getState().dialog).toBe('cards');
    expect(useOnboardingStore.getState().welcome).toBe('seen');
    expect(sessionStorage.getItem('gearroom.welcomed.u1.w1')).toBe('1');
  });

  it('dismissWelcome(null) closes the dialog', async () => {
    fetchWelcomed.mockResolvedValue(false);
    await useOnboardingStore.getState().loadWelcome('u1', 'w1');
    useOnboardingStore.getState().dismissWelcome(null);
    expect(useOnboardingStore.getState().dialog).toBeNull();
  });

  it('ignores a stale workspace result', async () => {
    let resolveA!: (v: boolean) => void;
    fetchWelcomed.mockReturnValueOnce(new Promise<boolean>((r) => (resolveA = r)));
    const a = useOnboardingStore.getState().loadWelcome('u1', 'wA');
    fetchWelcomed.mockResolvedValueOnce(true);
    await useOnboardingStore.getState().loadWelcome('u1', 'wB');
    resolveA(false);
    await a;
    expect(useOnboardingStore.getState().welcome).toBe('seen');
    expect(useOnboardingStore.getState().dialog).toBeNull();
  });

  it('a result arriving after reset() is ignored', async () => {
    let resolveA!: (v: boolean) => void;
    fetchWelcomed.mockReturnValueOnce(new Promise<boolean>((r) => (resolveA = r)));
    const a = useOnboardingStore.getState().loadWelcome('u1', 'wA');
    useOnboardingStore.getState().reset();
    resolveA(false);
    await a;
    expect(useOnboardingStore.getState().welcome).toBe('unknown');
    expect(useOnboardingStore.getState().dialog).toBeNull();
  });

  it('reset clears helpOpen, dialog and welcome', async () => {
    fetchWelcomed.mockResolvedValue(false);
    await useOnboardingStore.getState().loadWelcome('u1', 'w1');
    useOnboardingStore.getState().openHelp();
    useOnboardingStore.getState().reset();
    const s = useOnboardingStore.getState();
    expect([s.helpOpen, s.dialog, s.welcome]).toEqual([false, null, 'unknown']);
  });

  it('same workspace, other user: the first user\'s late answer is dropped', async () => {
    let resolveA!: (v: boolean) => void;
    fetchWelcomed.mockReturnValueOnce(new Promise<boolean>((r) => (resolveA = r)));
    const a = useOnboardingStore.getState().loadWelcome('uA', 'w1');
    useOnboardingStore.getState().reset();
    fetchWelcomed.mockResolvedValueOnce(true);
    await useOnboardingStore.getState().loadWelcome('uB', 'w1');
    resolveA(false);
    await a;
    expect(useOnboardingStore.getState().dialog).toBeNull();
    expect(useOnboardingStore.getState().welcome).toBe('seen');
  });

  it('load -> dismiss -> late result of an earlier load does not reopen', async () => {
    let resolveOld!: (v: boolean) => void;
    fetchWelcomed.mockReturnValueOnce(new Promise<boolean>((r) => (resolveOld = r)));
    const old = useOnboardingStore.getState().loadWelcome('u1', 'w1');
    fetchWelcomed.mockResolvedValueOnce(false);
    await useOnboardingStore.getState().loadWelcome('u1', 'w1');
    useOnboardingStore.getState().dismissWelcome(null);
    resolveOld(false);
    await old;
    expect(useOnboardingStore.getState().dialog).toBeNull();
    expect(useOnboardingStore.getState().welcome).toBe('seen');
  });

  it('the sessionStorage flag is per user', async () => {
    sessionStorage.setItem('gearroom.welcomed.uA.w1', '1');
    fetchWelcomed.mockResolvedValue(false);
    await useOnboardingStore.getState().loadWelcome('uB', 'w1');
    expect(useOnboardingStore.getState().dialog).toBe('welcome');
  });
});
