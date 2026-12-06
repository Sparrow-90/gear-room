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

const saveBtn = () => within(dialog()).getByRole('button', { name: 'Zapisz' });
const cancelBtn = () => within(dialog()).getByRole('button', { name: 'Anuluj' });
const setCalls = () => rpc.mock.calls.filter(([n]) => n === 'set_avatar');
const confirmDlg = () => screen.getByRole('dialog', { name: 'NIEZAPISANE ZMIANY' });
async function rename(user: Awaited<ReturnType<typeof openProfile>>, value: string) {
  const input = screen.getByLabelText('Imię');
  await user.clear(input);
  if (value) await user.type(input, value);
}

describe('ProfileDialog', () => {
  it('otwarcie z górnego paska daje fokus na polu Imię', async () => {
    await openProfile();
    expect(screen.getByLabelText('Imię')).toHaveFocus();
    expect(screen.getByLabelText('Imię')).toHaveValue(MAT.name);
  });

  it('pole Imię przyjmuje najwyżej 60 znaków (limit serwera)', async () => {
    const user = await openProfile();
    await rename(user, 'x'.repeat(70));
    expect(screen.getByLabelText('Imię')).toHaveValue('x'.repeat(60));
  });

  it('siatka ma 16 kafli (15 avatarów + inicjały), wybrany ma aria-pressed', async () => {
    await openProfile();
    const group = within(screen.getByRole('group', { name: 'AVATAR' }));
    expect(group.getAllByRole('button')).toHaveLength(16);
    expect(tile('Inicjały')).toHaveAttribute('aria-pressed', 'true');
    expect(tile('Kapelusz i okulary')).toHaveAttribute('aria-pressed', 'false');
  });

  it('preview changes at once: nagłówek pokazuje wybór, setAvatar nie jest wołany', async () => {
    const user = await openProfile();
    const head = dialog().querySelector('header')!;
    expect(head.querySelector('.avatar--64 svg')).toBeNull();
    await user.click(tile('Kapelusz i okulary'));
    expect(tile('Kapelusz i okulary')).toHaveAttribute('aria-pressed', 'true');
    expect(head.querySelector('.avatar--64 svg path')).not.toBeNull();
    expect(setCalls()).toHaveLength(0);
  });

  it('Zapisz jest nieaktywny, dopóki coś się nie zmieni; Anuluj ma ten sam rozmiar', async () => {
    const user = await openProfile();
    expect(saveBtn()).toBeDisabled();
    expect(cancelBtn()).toHaveClass('btn');
    expect(saveBtn()).toHaveClass('btn', 'btn--primary');
    expect(cancelBtn().className).toBe('btn');
    await user.click(tile('Kapelusz i okulary'));
    expect(saveBtn()).toBeEnabled();
    await user.click(tile('Inicjały'));
    expect(saveBtn()).toBeDisabled();
  });

  it('stopka wylicza niezapisane zmiany', async () => {
    const user = await openProfile();
    expect(within(dialog()).queryByText(/Niezapisane zmiany/)).not.toBeInTheDocument();
    await rename(user, 'Nowe');
    await user.click(tile('Kapelusz i okulary'));
    expect(within(dialog()).getByText('Niezapisane zmiany: imię, avatar')).toBeInTheDocument();
  });

  it('Zapisz zapisuje imię i avatar razem', async () => {
    const user = await openProfile();
    await rename(user, 'Nowe');
    await user.click(tile('Kapelusz i okulary'));
    await user.click(saveBtn());
    expect(await within(dialog()).findByRole('status')).toHaveTextContent('Zapisano.');
    expect(rpc).toHaveBeenCalledWith('update_profile', { p_display_name: 'Nowe' });
    expect(rpc).toHaveBeenCalledWith('set_avatar', { p_key: 'dir90' });
    await waitFor(() => expect(saveBtn()).toBeDisabled());
    expect(dialog()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Profil' })).toHaveTextContent('Nowe');
  });

  it('Enter w polu imienia zapisuje', async () => {
    const user = await openProfile();
    await rename(user, 'Nowe{Enter}');
    expect(rpc).toHaveBeenCalledWith('update_profile', { p_display_name: 'Nowe' });
    expect(await within(dialog()).findByRole('status')).toHaveTextContent('Zapisano.');
  });

  it('only changed fields are sent', async () => {
    const user = await openProfile();
    await rename(user, 'Nowe');
    await user.click(saveBtn());
    await within(dialog()).findByText('Zapisano.');
    expect(setCalls()).toHaveLength(0);
    await user.click(tile('Kapelusz i okulary'));
    await user.click(saveBtn());
    await waitFor(() => expect(setCalls()).toHaveLength(1));
    expect(rpc.mock.calls.filter(([n]) => n === 'update_profile')).toHaveLength(1);
  });

  it('częściowa porażka zostawia resztę niezapisaną', async () => {
    const user = await openProfile();
    await rename(user, 'Nowe');
    await user.click(tile('Kapelusz i okulary'));
    const base = rpc.getMockImplementation()!;
    rpc.mockImplementation(async (name, args) =>
      name === 'set_avatar' ? { ok: false, error: 'NETWORK' } : base(name, args));
    await user.click(saveBtn());
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Brak połączenia z serwerem. Spróbuj ponownie.');
    expect(within(dialog()).getByText('Niezapisane zmiany: avatar')).toBeInTheDocument();
    expect(saveBtn()).toBeEnabled();
    expect(tile('Kapelusz i okulary')).toHaveAttribute('aria-pressed', 'true');
  });

  it('błędy imienia: puste, za długie, sieć', async () => {
    const user = await openProfile();
    await rename(user, 'X');
    rpc.mockResolvedValueOnce({ ok: false, error: 'EMPTY_NAME' });
    await user.click(saveBtn());
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Podaj imię.');
    rpc.mockResolvedValueOnce({ ok: false, error: 'INVALID_INPUT' });
    await user.click(saveBtn());
    await waitFor(() => expect(within(dialog()).getByRole('alert')).toHaveTextContent('Imię może mieć najwyżej 60 znaków.'));
    rpc.mockResolvedValueOnce({ ok: false, error: 'NETWORK' });
    await user.click(saveBtn());
    await waitFor(() => expect(within(dialog()).getByRole('alert')).toHaveTextContent('Brak połączenia z serwerem. Spróbuj ponownie.'));
  });

  it('zewnętrzna zmiana: nieedytowane pola idą za serwerem', async () => {
    await openProfile();
    act(() => {
      useGearStore.setState((s) => ({
        data: { ...s.data, users: s.data.users.map((u) => (u.id === MAT.id ? { ...u, name: 'Zdalne', avatarKey: 'dir90' } : u)) },
      }));
    });
    expect(screen.getByLabelText('Imię')).toHaveValue('Zdalne');
    expect(tile('Kapelusz i okulary')).toHaveAttribute('aria-pressed', 'true');
    expect(saveBtn()).toBeDisabled();
  });

  it('zewnętrzna zmiana: edytowane pola zachowują szkic', async () => {
    const user = await openProfile();
    await rename(user, 'Moje');
    await user.click(tile('Daszek do tyłu i flanela'));
    act(() => {
      useGearStore.setState((s) => ({
        data: { ...s.data, users: s.data.users.map((u) => (u.id === MAT.id ? { ...u, name: 'Zdalne', avatarKey: 'dir90' } : u)) },
      }));
    });
    expect(screen.getByLabelText('Imię')).toHaveValue('Moje');
    expect(tile('Daszek do tyłu i flanela')).toHaveAttribute('aria-pressed', 'true');
    expect(saveBtn()).toBeEnabled();
  });

  it('wysyła przycięte imię', async () => {
    const user = await openProfile();
    await rename(user, '  Nowe  ');
    await user.click(saveBtn());
    expect(rpc).toHaveBeenCalledWith('update_profile', { p_display_name: 'Nowe' });
  });

  it('Anuluj bez zmian zamyka od razu', async () => {
    const user = await openProfile();
    await user.click(cancelBtn());
    expect(screen.queryByRole('dialog', { name: 'PROFIL' })).not.toBeInTheDocument();
  });

  it('Anuluj ze zmianami pyta; Wróć do edycji zostawia okno, Odrzuć zmiany zamyka', async () => {
    const user = await openProfile();
    await user.click(tile('Kapelusz i okulary'));
    await user.click(cancelBtn());
    expect(within(confirmDlg()).getByText('Odrzucić zmiany?')).toBeInTheDocument();
    await user.click(within(confirmDlg()).getByRole('button', { name: 'Wróć do edycji' }));
    expect(screen.queryByRole('dialog', { name: 'NIEZAPISANE ZMIANY' })).not.toBeInTheDocument();
    expect(dialog()).toBeInTheDocument();
    expect(tile('Kapelusz i okulary')).toHaveAttribute('aria-pressed', 'true');
    await user.click(cancelBtn());
    await user.click(within(confirmDlg()).getByRole('button', { name: 'Odrzuć zmiany' }));
    expect(screen.queryByRole('dialog', { name: 'PROFIL' })).not.toBeInTheDocument();
  });

  it('Escape ze zmianami pyta, a Escape w potwierdzeniu zamyka tylko potwierdzenie', async () => {
    const user = await openProfile();
    await user.click(tile('Kapelusz i okulary'));
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    expect(confirmDlg()).toBeInTheDocument();
    expect(dialog()).toBeInTheDocument();
    fireEvent(confirmDlg(), new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog', { name: 'NIEZAPISANE ZMIANY' })).not.toBeInTheDocument();
    expect(dialog()).toBeInTheDocument();
  });

  it('Escape bez zmian zamyka okno i oddaje fokus przyciskowi Profil', async () => {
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
