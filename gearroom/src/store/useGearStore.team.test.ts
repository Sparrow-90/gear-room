import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSeed } from '../domain/seed';
import type { GearState } from '../domain/types';
import { callRpc } from '../data/rpc';
import { loadWorkspace } from '../data/loadWorkspace';
import { loadTeamAdmin } from '../data/loadTeamAdmin';
import { errorMessage, teamOf, useGearStore } from './useGearStore';

vi.mock('../data/rpc', () => ({ callRpc: vi.fn() }));
vi.mock('../data/loadWorkspace', () => ({ loadWorkspace: vi.fn() }));
vi.mock('../data/loadTeamAdmin', () => ({ loadTeamAdmin: vi.fn() }));

const rpc = vi.mocked(callRpc);
const load = vi.mocked(loadWorkspace);
const loadTeam = vi.mocked(loadTeamAdmin);

const WS = 'ws-1';
const SINCE = '2026-12-01T09:00:00.000Z';

/** Seed: Ola (admin), Kuba (member) with GR-0001 checked out. */
function state(): GearState {
  const s = createSeed();
  return { ...s, loans: [{ id: 'l1', assetId: 'GR-0001', borrowerId: 'u-member', checkedOutAt: SINCE }] };
}

const emptyTeam = { ok: true as const, invitations: [], link: null };

async function goOnline(userId = 'u-admin') {
  load.mockResolvedValueOnce({ ok: true, state: state() });
  loadTeam.mockResolvedValue(emptyTeam);
  await useGearStore.getState().startOnline(userId, WS);
  await useGearStore.getState().reloadTeam();
  load.mockReset();
  load.mockResolvedValue({ ok: true, state: state() });
  loadTeam.mockClear();
  rpc.mockReset();
}

beforeEach(() => {
  localStorage.clear();
  rpc.mockReset();
  load.mockReset();
  loadTeam.mockReset();
  useGearStore.setState(useGearStore.getInitialState());
});

describe('useGearStore — zespół', () => {
  it('reloadTeam jako admin ładuje zaproszenia i link', async () => {
    await goOnline();
    loadTeam.mockResolvedValueOnce({
      ok: true,
      invitations: [{ id: 'i1', email: 'a@x.pl', role: 'member', expiresAt: 'x' }],
      link: { token: 't', expiresAt: 'y' },
    });
    await useGearStore.getState().reloadTeam();
    const t = useGearStore.getState().team;
    expect(loadTeam).toHaveBeenCalledWith(WS);
    expect(t.status).toBe('ready');
    expect(t.invitations).toHaveLength(1);
    expect(t.link?.token).toBe('t');
  });

  it('reloadTeam jako członek nie robi zapytań', async () => {
    await goOnline('u-member');
    await useGearStore.getState().reloadTeam();
    expect(loadTeam).not.toHaveBeenCalled();
    expect(useGearStore.getState().team.invitations).toEqual([]);
  });

  it('reloadTeam w demo nic nie robi', async () => {
    await useGearStore.getState().reloadTeam();
    expect(loadTeam).not.toHaveBeenCalled();
  });

  it('reloadTeam z błędem sieci daje status error', async () => {
    await goOnline();
    useGearStore.setState({ team: { invitations: [], link: null, status: 'idle' } });
    loadTeam.mockResolvedValueOnce({ ok: false, error: 'NETWORK' });
    await useGearStore.getState().reloadTeam();
    expect(useGearStore.getState().team.status).toBe('error');
  });

  it('createInvitation woła create_invitation i przeładowuje oba stany', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: true, data: { ok: true } });
    const ok = await useGearStore.getState().createInvitation('a@x.pl', 'member');
    expect(ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith('create_invitation', { p_email: 'a@x.pl', p_role: 'member' });
    expect(load).toHaveBeenCalled();
    expect(loadTeam).toHaveBeenCalledWith(WS);
  });

  it('ALREADY_INVITED ustawia lastError i daje false', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: false, error: 'ALREADY_INVITED' });
    expect(await useGearStore.getState().createInvitation('a@x.pl', 'member')).toBe(false);
    expect(useGearStore.getState().lastError).toBe('ALREADY_INVITED');
    expect(errorMessage.ALREADY_INVITED).toBe('Ten adres ma już oczekujące zaproszenie.');
  });

  it('komunikaty błędów zespołu', () => {
    expect(errorMessage.LAST_ADMIN).toBe('Zespół musi mieć co najmniej jednego admina.');
    expect(errorMessage.ALREADY_MEMBER).toBe('Ta osoba już należy do zespołu.');
    // Generic on purpose: the Team view shows the e-mail wording for the invitation form itself.
    expect(errorMessage.INVALID_INPUT).toBe('Nieprawidłowe dane.');
    expect(errorMessage.INVITE_INVALID).toBe('Zaproszenie lub kod jest nieważny albo wygasł.');
    expect(errorMessage.HAS_LOANS).toBeTruthy();
    expect(errorMessage.MEMBER_GONE).toBe('Ta osoba nie należy już do zespołu.');
  });

  it('MEMBER_GONE (osoba już poza zespołem) nie udaje NOT_MEMBER', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: false, error: 'MEMBER_GONE' });
    expect(await useGearStore.getState().setMemberRole('u-member', 'admin')).toBe(false);
    expect(useGearStore.getState().lastError).toBe('MEMBER_GONE');
    expect(useGearStore.getState().mode).toBe('online');
  });

  it('revokeInvitation woła revoke_invitation', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: true, data: { ok: true } });
    expect(await useGearStore.getState().revokeInvitation('i1')).toBe(true);
    expect(rpc).toHaveBeenCalledWith('revoke_invitation', { p_invitation_id: 'i1' });
  });

  it('createInviteLink ustawia team.link po przeładowaniu, a nowy link zastępuje stary', async () => {
    await goOnline();
    loadTeam.mockResolvedValueOnce({ ok: true, invitations: [], link: { token: 'old', expiresAt: 'e' } });
    await useGearStore.getState().reloadTeam();
    expect(useGearStore.getState().team.link?.token).toBe('old');
    rpc.mockResolvedValueOnce({ ok: true, data: { ok: true, token: 'new' } });
    loadTeam.mockResolvedValueOnce({ ok: true, invitations: [], link: { token: 'new', expiresAt: 'e' } });
    expect(await useGearStore.getState().createInviteLink()).toBe(true);
    expect(rpc).toHaveBeenCalledWith('create_invite_link', {});
    expect(useGearStore.getState().team.link?.token).toBe('new');
  });

  it('revokeInviteLink woła revoke_invite_link i czyści link', async () => {
    await goOnline();
    useGearStore.setState({ team: { invitations: [], link: { token: 'old', expiresAt: 'e' }, status: 'ready' } });
    rpc.mockResolvedValueOnce({ ok: true, data: { ok: true } });
    loadTeam.mockResolvedValueOnce(emptyTeam);
    expect(await useGearStore.getState().revokeInviteLink()).toBe(true);
    expect(rpc).toHaveBeenCalledWith('revoke_invite_link', {});
    expect(useGearStore.getState().team.link).toBeNull();
  });

  it('setMemberRole woła set_member_role(p_user_id, p_role)', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: true, data: { ok: true } });
    expect(await useGearStore.getState().setMemberRole('u-member', 'admin')).toBe(true);
    expect(rpc).toHaveBeenCalledWith('set_member_role', { p_user_id: 'u-member', p_role: 'admin' });
  });

  it('LAST_ADMIN przy zmianie roli daje false i lastError', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: false, error: 'LAST_ADMIN' });
    expect(await useGearStore.getState().setMemberRole('u-admin', 'member')).toBe(false);
    expect(useGearStore.getState().lastError).toBe('LAST_ADMIN');
  });

  it('removeMember woła remove_member', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: true, data: { ok: true } });
    expect(await useGearStore.getState().removeMember('u-member')).toBe(true);
    expect(rpc).toHaveBeenCalledWith('remove_member', { p_user_id: 'u-member' });
  });

  it('removeMember z HAS_LOANS daje false i kod w lastError', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: false, error: 'HAS_LOANS' });
    expect(await useGearStore.getState().removeMember('u-member')).toBe(false);
    expect(useGearStore.getState().lastError).toBe('HAS_LOANS');
  });

  it('akcje zespołu w demo zwracają false i nie wołają RPC', async () => {
    expect(await useGearStore.getState().createInvitation('a@x.pl', 'member')).toBe(false);
    expect(await useGearStore.getState().removeMember('u-member')).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('stopOnline czyści zespół', async () => {
    await goOnline();
    useGearStore.setState({ team: { invitations: [], link: { token: 't', expiresAt: 'e' }, status: 'ready' } });
    useGearStore.getState().stopOnline();
    expect(useGearStore.getState().team).toEqual({ invitations: [], link: null, status: 'idle' });
  });

  it('teamOf: admini pierwsi, potem imię; sprzęt z since = checkedOutAt', async () => {
    await goOnline();
    const rows = teamOf(useGearStore.getState());
    expect(rows.map((r) => r.user.name)).toEqual(['Ola', 'Kuba']);
    expect(rows[0].loans).toEqual([]);
    expect(rows[1].loans).toEqual([{ assetId: 'GR-0001', name: 'Sony FX3', assetCode: 'GR-0001', category: 'camera', since: SINCE }]);
  });

  it('teamOf: pożyczka z borrowerId null nie trafia do nikogo', async () => {
    await goOnline();
    useGearStore.setState((s) => ({ data: { ...s.data, loans: s.data.loans.map((l) => ({ ...l, borrowerId: null })) } }));
    expect(teamOf(useGearStore.getState()).every((r) => r.loans.length === 0)).toBe(true);
  });

  it('revokeInvitation z INVITE_INVALID: kod w lastError i przeładowanie obu stanów', async () => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: false, error: 'INVITE_INVALID' });
    expect(await useGearStore.getState().revokeInvitation('i1')).toBe(false);
    expect(useGearStore.getState().lastError).toBe('INVITE_INVALID');
    expect(load).toHaveBeenCalled();
    expect(loadTeam).toHaveBeenCalled();
  });

  it.each(['HAS_LOANS', 'NOT_ADMIN', 'MEMBER_GONE'])('%s przeładowuje workspace i zespół', async (code) => {
    await goOnline();
    rpc.mockResolvedValueOnce({ ok: false, error: code });
    expect(await useGearStore.getState().removeMember('u-member')).toBe(false);
    expect(useGearStore.getState().lastError).toBe(code);
    expect(load).toHaveBeenCalled();
    expect(loadTeam).toHaveBeenCalled();
  });

  it('dane zespołu poprzedniego konta nie trafiają do nowej sesji', async () => {
    await goOnline();
    let resolve!: (v: Awaited<ReturnType<typeof loadTeamAdmin>>) => void;
    loadTeam.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
    const p = useGearStore.getState().reloadTeam();
    useGearStore.getState().stopOnline();
    resolve({ ok: true, invitations: [{ id: 'x', email: 'a@x.pl', role: 'member', expiresAt: 'e' }], link: null });
    await p;
    expect(useGearStore.getState().team).toEqual({ invitations: [], link: null, status: 'idle' });
  });

  it('akcja zespołu zakończona po zmianie konta nie przeładowuje zespołu', async () => {
    await goOnline();
    let resolve!: (v: Awaited<ReturnType<typeof callRpc>>) => void;
    rpc.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
    const p = useGearStore.getState().createInvitation('a@x.pl', 'member');
    useGearStore.getState().stopOnline();
    resolve({ ok: true, data: { ok: true } });
    expect(await p).toBe(false);
    expect(loadTeam).not.toHaveBeenCalled();
  });

  it('zdegradowany admin traci dane zespołu po przeładowaniu', async () => {
    await goOnline();
    useGearStore.setState({ team: { invitations: [], link: { token: 't', expiresAt: 'e' }, status: 'ready' } });
    const demoted = state();
    useGearStore.setState({
      data: { ...demoted, users: demoted.users.map((u) => (u.id === 'u-admin' ? { ...u, role: 'member' as const } : u)) },
    });
    await useGearStore.getState().reloadTeam();
    expect(loadTeam).not.toHaveBeenCalled();
    expect(useGearStore.getState().team).toEqual({ invitations: [], link: null, status: 'idle' });
  });
  describe('zaznaczenie zespołu', () => {
    it('wyjście z widoku team czyści zaznaczenie osoby, zaproszenia, formularza i linku', () => {
      for (const sel of [
        { kind: 'member', id: 'u-member' },
        { kind: 'invitation', id: 'i1' },
        { kind: 'team-invite' },
        { kind: 'team-link' },
      ] as const) {
        useGearStore.setState({ view: 'team', selection: sel });
        useGearStore.getState().setView('list');
        expect(useGearStore.getState().selection).toBeNull();
      }
    });

    it('Pokaż: focusAsset, potem setView(explore) zostawia zaznaczony sprzęt', () => {
      useGearStore.setState({ view: 'team', selection: { kind: 'member', id: 'u-member' } });
      useGearStore.getState().focusAsset('GR-0001');
      useGearStore.getState().setView('explore');
      expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0001' });
    });

    it('wejście do widoku team zaczyna bez zaznaczenia sprzętu', () => {
      useGearStore.setState({ view: 'list', selection: { kind: 'asset', id: 'GR-0001' } });
      useGearStore.getState().setView('team');
      expect(useGearStore.getState().selection).toBeNull();
    });

    it('osoba, która zniknęła po przeładowaniu, przestaje być zaznaczona', async () => {
      await goOnline();
      useGearStore.setState({ view: 'team', selection: { kind: 'member', id: 'u-member' } });
      const s = state();
      load.mockResolvedValueOnce({ ok: true, state: { ...s, loans: [], users: s.users.filter((u) => u.id !== 'u-member') } });
      await useGearStore.getState().reloadWorkspace();
      expect(useGearStore.getState().selection).toBeNull();
    });

    it('osoba, która została, zostaje zaznaczona po przeładowaniu', async () => {
      await goOnline();
      useGearStore.setState({ view: 'team', selection: { kind: 'member', id: 'u-member' } });
      await useGearStore.getState().reloadWorkspace();
      expect(useGearStore.getState().selection).toEqual({ kind: 'member', id: 'u-member' });
    });

    it('zaproszenie, którego nie ma po przeładowaniu zespołu, przestaje być zaznaczone', async () => {
      await goOnline();
      useGearStore.setState({ view: 'team', selection: { kind: 'invitation', id: 'i1' } });
      loadTeam.mockResolvedValueOnce({ ok: true, invitations: [{ id: 'i1', email: 'a@x.pl', role: 'member', expiresAt: 'x' }], link: null });
      await useGearStore.getState().reloadTeam();
      expect(useGearStore.getState().selection).toEqual({ kind: 'invitation', id: 'i1' });
      loadTeam.mockResolvedValueOnce(emptyTeam);
      await useGearStore.getState().reloadTeam();
      expect(useGearStore.getState().selection).toBeNull();
    });

    it.each([
      { kind: 'invitation', id: 'i1' },
      { kind: 'team-invite' },
      { kind: 'team-link' },
    ] as const)('zdegradowany admin traci kartę admina ($kind)', async (sel) => {
      await goOnline();
      useGearStore.setState({ view: 'team', selection: sel });
      const demoted = state();
      useGearStore.setState({
        data: { ...demoted, users: demoted.users.map((u) => (u.id === 'u-admin' ? { ...u, role: 'member' as const } : u)) },
      });
      await useGearStore.getState().reloadTeam();
      expect(useGearStore.getState().selection).toBeNull();
    });

    it('zmiana konta czyści zaznaczenie zespołu', async () => {
      await goOnline();
      useGearStore.setState({ view: 'team', selection: { kind: 'member', id: 'u-member' } });
      useGearStore.getState().stopOnline();
      expect(useGearStore.getState().selection).toBeNull();
    });
  });

  it('teamOf przenosi notatkę wypożyczenia', async () => {
    load.mockResolvedValueOnce({
      ok: true,
      state: { ...state(), loans: [{ id: 'l1', assetId: 'GR-0001', borrowerId: 'u-member', checkedOutAt: SINCE, note: 'dla Piotrka' }] },
    });
    loadTeam.mockResolvedValue(emptyTeam);
    await useGearStore.getState().startOnline('u-admin', WS);
    const rows = teamOf(useGearStore.getState());
    expect(rows[1].loans[0].note).toBe('dla Piotrka');
    expect('note' in rows[0]).toBe(false);
  });
});
