import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../auth/useAuthStore';
import { callRpc } from '../data/rpc';
import { loadWorkspace } from '../data/loadWorkspace';
import { createSeed } from '../domain/seed';
import { useGearStore } from '../store/useGearStore';
import { TopBar } from './TopBar';
import { MAT, PIO, online, stubMedia } from './team/testUtils';

vi.mock('../data/rpc', () => ({ callRpc: vi.fn() }));
vi.mock('../data/loadWorkspace', () => ({ loadWorkspace: vi.fn() }));

const rpc = vi.mocked(callRpc);
const load = vi.mocked(loadWorkspace);

/** Fake server: remembers the profile so every reload returns what the RPCs wrote. */
let server: { name: string; avatarKey?: string };
function fakeServer() {
  server = { name: MAT.name };
  rpc.mockImplementation(async (name, args) => {
    if (name === 'set_avatar') server.avatarKey = (args.p_key as string | null) ?? undefined;
    if (name === 'update_profile') server.name = (args.p_display_name as string).trim();
    return { ok: true, data: { ok: true } };
  });
  load.mockImplementation(async () => ({
    ok: true,
    state: { ...createSeed(), users: [{ ...MAT, name: server.name, avatarKey: server.avatarKey }, PIO], loans: [] },
  }));
}

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
  rpc.mockReset();
  load.mockReset();
  stubMedia(false);
  fakeServer();
});
afterEach(() => {
  useAuthStore.getState().reset();
  vi.unstubAllGlobals();
});

async function openProfile() {
  online(MAT.id);
  const user = userEvent.setup();
  render(<TopBar />);
  await user.click(screen.getByRole('button', { name: 'Profil' }));
  return user;
}
const dialog = () => screen.getByRole('dialog', { name: 'PROFIL' });
const tile = (name: string) => within(dialog()).getByRole('button', { name });

describe('ProfileDialog', () => {
  it('otwarcie z górnego paska daje fokus na polu Imię', async () => {
    await openProfile();
    expect(screen.getByLabelText('Imię')).toHaveFocus();
    expect(screen.getByLabelText('Imię')).toHaveValue(MAT.name);
  });

  it('Zapisz wysyła imię i daje "Zapisano."; pasek pokazuje nowe imię', async () => {
    const user = await openProfile();
    const input = screen.getByLabelText('Imię');
    await user.clear(input);
    await user.type(input, 'Mateusz W.');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(rpc).toHaveBeenCalledWith('update_profile', { p_display_name: 'Mateusz W.' });
    expect(await within(dialog()).findByRole('status')).toHaveTextContent('Zapisano.');
    expect(screen.getByRole('button', { name: 'Profil' })).toHaveTextContent('Mateusz W.');
  });

  it('EMPTY_NAME i INVALID_INPUT dają polskie komunikaty, NETWORK istniejący tekst', async () => {
    const user = await openProfile();
    rpc.mockResolvedValueOnce({ ok: false, error: 'EMPTY_NAME' });
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Podaj imię.');
    rpc.mockResolvedValueOnce({ ok: false, error: 'INVALID_INPUT' });
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    await waitFor(() => expect(within(dialog()).getByRole('alert')).toHaveTextContent('Imię może mieć najwyżej 60 znaków.'));
    rpc.mockResolvedValueOnce({ ok: false, error: 'NETWORK' });
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    await waitFor(() => expect(within(dialog()).getByRole('alert')).toHaveTextContent('Brak połączenia z serwerem. Spróbuj ponownie.'));
  });

  it('siatka ma 6 kafli, wybrany ma aria-pressed', async () => {
    await openProfile();
    const group = within(screen.getByRole('group', { name: 'AVATAR' }));
    expect(group.getAllByRole('button')).toHaveLength(6);
    for (const name of ['Operator', 'Dźwiękowiec', 'Reżyser', 'Producentka', 'Montażystka', 'Inicjały']) {
      expect(group.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(tile('Inicjały')).toHaveAttribute('aria-pressed', 'true');
    expect(tile('Reżyser')).toHaveAttribute('aria-pressed', 'false');
  });

  it('klik w avatar wywołuje set_avatar i daje "Avatar zmieniony."', async () => {
    const user = await openProfile();
    await user.click(tile('Reżyser'));
    expect(rpc).toHaveBeenCalledWith('set_avatar', { p_key: 'dir90' });
    expect(await within(dialog()).findByText('Avatar zmieniony.')).toHaveAttribute('role', 'status');
    expect(tile('Reżyser')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Profil' }).querySelector('svg path')).not.toBeNull();
  });

  it('Inicjały wysyłają set_avatar(null)', async () => {
    const user = await openProfile();
    await user.click(tile('Reżyser'));
    await screen.findByText('Avatar zmieniony.');
    await user.click(tile('Inicjały'));
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('set_avatar', { p_key: null }));
    await waitFor(() => expect(tile('Inicjały')).toHaveAttribute('aria-pressed', 'true'));
  });

  it('szybkie klikanie: jeden zapis naraz, ostatni wybór wygrywa', async () => {
    const user = await openProfile();
    const base = rpc.getMockImplementation()!;
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let inFlight = 0;
    let maxInFlight = 0;
    rpc.mockImplementation(async (name, args) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      if (name === 'set_avatar' && args.p_key === 'op90') await gate;
      const res = await base(name, args);
      inFlight--;
      return res;
    });
    await user.click(tile('Operator'));
    await user.click(tile('Reżyser'));
    await user.click(tile('Montażystka'));
    expect(rpc.mock.calls.filter(([n]) => n === 'set_avatar')).toHaveLength(1);
    expect(tile('Montażystka')).toHaveAttribute('aria-pressed', 'true');
    release();
    await waitFor(() => expect(server.avatarKey).toBe('edit90'));
    await waitFor(() => expect(tile('Montażystka')).toHaveAttribute('aria-pressed', 'true'));
    expect(maxInFlight).toBe(1);
    expect(rpc.mock.calls.filter(([n]) => n === 'set_avatar').map(([, a]) => a)).toEqual([{ p_key: 'op90' }, { p_key: 'edit90' }]);
    expect(tile('Operator')).toHaveAttribute('aria-pressed', 'false');
  });

  it('nieudany zapis nie gubi nowszego wyboru z kolejki', async () => {
    const user = await openProfile();
    const base = rpc.getMockImplementation()!;
    let fail!: () => void;
    const gate = new Promise<void>((r) => { fail = r; });
    rpc.mockImplementationOnce(async () => {
      await gate;
      return { ok: false, error: 'NETWORK' };
    });
    rpc.mockImplementation(base);
    await user.click(tile('Operator'));
    await user.click(tile('Reżyser'));
    fail();
    await waitFor(() => expect(server.avatarKey).toBe('dir90'));
    await waitFor(() => expect(tile('Reżyser')).toHaveAttribute('aria-pressed', 'true'));
  });

  it('błąd zapisu avatara cofa wybór i pokazuje komunikat', async () => {
    const user = await openProfile();
    rpc.mockResolvedValueOnce({ ok: false, error: 'NETWORK' });
    await user.click(tile('Reżyser'));
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Brak połączenia z serwerem. Spróbuj ponownie.');
    expect(tile('Inicjały')).toHaveAttribute('aria-pressed', 'true');
  });

  it('Escape zamyka okno i oddaje fokus przyciskowi Profil', async () => {
    await openProfile();
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog', { name: 'PROFIL' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Profil' })).toHaveFocus();
  });

  it('w demo nie ma przycisku Profil', () => {
    render(<TopBar />);
    expect(screen.queryByRole('button', { name: 'Profil' })).not.toBeInTheDocument();
  });
});

describe('store: updateProfile / setAvatar', () => {
  it('w demo zwracają false i nie wołają RPC', async () => {
    expect(await useGearStore.getState().updateProfile('X')).toBe(false);
    expect(await useGearStore.getState().setAvatar('op90')).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('online wołają RPC i przeładowują workspace; błąd ustawia lastError', async () => {
    online(MAT.id);
    expect(await useGearStore.getState().setAvatar(null)).toBe(true);
    expect(rpc).toHaveBeenCalledWith('set_avatar', { p_key: null });
    expect(load).toHaveBeenCalled();
    rpc.mockResolvedValueOnce({ ok: false, error: 'EMPTY_NAME' });
    expect(await useGearStore.getState().updateProfile(' ')).toBe(false);
    expect(useGearStore.getState().lastError).toBe('EMPTY_NAME');
    await act(async () => {});
  });
});
