import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../auth/useAuthStore';
import { callRpc } from '../data/rpc';
import { loadWorkspace } from '../data/loadWorkspace';
import { normalizePosition } from '../domain/position';
import { createSeed } from '../domain/seed';
import type { User } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { TopBar } from './TopBar';
import { MAT, PIO, online, stubMedia } from './team/testUtils';

vi.mock('../data/rpc', () => ({ callRpc: vi.fn() }));
vi.mock('../data/loadWorkspace', () => ({ loadWorkspace: vi.fn() }));

const rpc = vi.mocked(callRpc);
const load = vi.mocked(loadWorkspace);

/** Fake server: remembers the profile so every reload returns what the RPCs wrote. */
let server: { name: string; avatarKey?: string; position?: string };
/** Teammates of the current workspace with positions (one duplicate in other case). */
const ALB: User = { id: 'u-alb', name: 'Albert', role: 'member', position: 'Dźwiękowiec' };
const ALA: User = { id: 'u-ala', name: 'Ala', role: 'member', position: 'operator' };
const TEAM: User[] = [{ ...PIO, position: 'Operator' }, ALB, ALA];
function fakeServer() {
  server = { name: MAT.name };
  rpc.mockImplementation(async (name, args) => {
    if (name === 'set_avatar') server.avatarKey = (args.p_key as string | null) ?? undefined;
    if (name === 'update_profile') server.name = (args.p_display_name as string).trim();
    if (name === 'set_position') server.position = normalizePosition(args.p_position as string) ?? undefined;
    return { ok: true, data: { ok: true } };
  });
  load.mockImplementation(async () => ({
    ok: true,
    state: { ...createSeed(), users: [{ ...MAT, name: server.name, avatarKey: server.avatarKey, position: server.position }, ...TEAM], loans: [] },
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

async function openProfile(position?: string) {
  server.position = position;
  online(MAT.id, [{ ...MAT, position }, ...TEAM], []);
  const user = userEvent.setup();
  render(<TopBar />);
  await user.click(screen.getByRole('button', { name: 'Profil' }));
  await user.click(screen.getByRole('menuitem', { name: 'Edytuj profil' }));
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
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'PROFIL' })).not.toBeInTheDocument());
    expect(rpc).toHaveBeenCalledWith('update_profile', { p_display_name: 'Nowe' });
    expect(rpc).toHaveBeenCalledWith('set_avatar', { p_key: 'dir90' });
    expect(screen.getByRole('button', { name: 'Profil' })).toHaveTextContent('Nowe');
  });

  it('Enter w polu imienia zapisuje', async () => {
    const user = await openProfile();
    await rename(user, 'Nowe{Enter}');
    expect(rpc).toHaveBeenCalledWith('update_profile', { p_display_name: 'Nowe' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'PROFIL' })).not.toBeInTheDocument());
  });

  it('udany zapis zamyka okno', async () => {
    const user = await openProfile();
    await rename(user, 'Nowe');
    await user.click(saveBtn());
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'PROFIL' })).not.toBeInTheDocument());
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('nieudany zapis zostawia okno otwarte z błędem', async () => {
    const user = await openProfile();
    await rename(user, 'Nowe');
    rpc.mockResolvedValueOnce({ ok: false, error: 'NETWORK' });
    await user.click(saveBtn());
    expect(await within(dialog()).findByRole('alert')).toBeInTheDocument();
    expect(dialog()).toBeInTheDocument();
    expect(saveBtn()).toBeEnabled();
  });

  it('only changed fields are sent', async () => {
    const user = await openProfile();
    await rename(user, 'Nowe');
    await user.click(saveBtn());
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'PROFIL' })).not.toBeInTheDocument());
    expect(setCalls()).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Profil' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edytuj profil' }));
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

describe('ProfileDialog — Stanowisko', () => {
  const field = () => within(dialog()).getByLabelText('Stanowisko');
  const options = () => [...document.querySelectorAll(`datalist#${field().getAttribute('list')} option`)]
    .map((o) => (o as HTMLOptionElement).value);
  const posCalls = () => rpc.mock.calls.filter(([n]) => n === 'set_position');

  it('pole pokazuje obecne stanowisko i licznik', async () => {
    await openProfile('Reżyser');
    expect(field()).toHaveValue('Reżyser');
    expect(within(dialog()).getByText('7 / 40')).toBeInTheDocument();
    expect(field()).not.toHaveAttribute('maxLength');
  });

  it('podpowiedzi: stanowiska innych osób z zespołu, bez duplikatów i bez własnego, posortowane', async () => {
    await openProfile('Operator');
    expect(options()).toEqual(['Dźwiękowiec']);
  });

  it('podpowiedzi bez własnego stanowiska: wszystkie unikalne', async () => {
    await openProfile();
    expect(options()).toHaveLength(2);
    expect(options().map((o) => o.toLowerCase())).toEqual(['dźwiękowiec', 'operator']);
  });

  it('podpowiedzi tylko z bieżącego zespołu (idą za danymi workspace)', async () => {
    await openProfile();
    act(() => {
      useGearStore.setState((s) => ({ data: { ...s.data, users: [MAT, { ...PIO, position: 'Montażysta' }] } }));
    });
    expect(options()).toEqual(['Montażysta']);
  });

  it('zapis wysyła przycięte stanowisko; stopka wymienia stanowisko', async () => {
    const user = await openProfile();
    await user.type(field(), '  Kierownik produkcji ');
    expect(within(dialog()).getByText('Niezapisane zmiany: stanowisko')).toBeInTheDocument();
    await user.click(saveBtn());
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'PROFIL' })).not.toBeInTheDocument());
    expect(posCalls()).toEqual([['set_position', { p_position: 'Kierownik produkcji' }]]);
    await user.click(screen.getByRole('button', { name: 'Profil' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edytuj profil' }));
    expect(field()).toHaveValue('Kierownik produkcji');
    expect(saveBtn()).toBeDisabled();
  });

  it('same spacje to brak zmiany przy pustym stanowisku', async () => {
    const user = await openProfile();
    await user.type(field(), '   ');
    expect(saveBtn()).toBeDisabled();
  });

  it('puste pole usuwa stanowisko', async () => {
    const user = await openProfile('Reżyser');
    await user.clear(field());
    await user.click(saveBtn());
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'PROFIL' })).not.toBeInTheDocument());
    expect(posCalls()).toEqual([['set_position', { p_position: '' }]]);
  });

  it('limit 40 znaków liczony w code points (emoji, polskie znaki)', async () => {
    await openProfile();
    fireEvent.change(field(), { target: { value: '😀'.repeat(40) } });
    expect(within(dialog()).getByText('40 / 40')).toBeInTheDocument();
    expect(field()).toHaveAttribute('aria-invalid', 'false');
    expect(saveBtn()).toBeEnabled();
    fireEvent.change(field(), { target: { value: 'ż'.repeat(41) } });
    expect(within(dialog()).getByText(/41 \/ 40/)).toHaveTextContent('41 / 40 · za długie');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(saveBtn()).toBeDisabled();
  });

  it('błąd serwera INVALID_INPUT ma własny tekst', async () => {
    const user = await openProfile();
    await user.type(field(), 'X');
    rpc.mockResolvedValueOnce({ ok: false, error: 'INVALID_INPUT' });
    await user.click(saveBtn());
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Stanowisko może mieć najwyżej 40 znaków.');
    expect(saveBtn()).toBeEnabled();
  });

  it('błąd stanowiska łączy alert z polem (aria-errormessage)', async () => {
    const user = await openProfile();
    await user.type(field(), 'X');
    rpc.mockResolvedValueOnce({ ok: false, error: 'INVALID_INPUT' });
    await user.click(saveBtn());
    const alert = await within(dialog()).findByRole('alert');
    expect(field()).toHaveAttribute('aria-errormessage', alert.id);
    expect(field().getAttribute('aria-describedby')).toContain(alert.id);
  });

  it('stanowisko zapisane, avatar nie: pole pokazuje zapisaną (przyciętą) wartość', async () => {
    const user = await openProfile();
    await user.type(field(), '  Reżyser  ');
    await user.click(tile('Kapelusz i okulary'));
    const base = rpc.getMockImplementation()!;
    rpc.mockImplementation(async (name, args) =>
      name === 'set_avatar' ? { ok: false, error: 'NETWORK' } : base(name, args));
    await user.click(saveBtn());
    expect(await within(dialog()).findByRole('alert')).toBeInTheDocument();
    expect(field()).toHaveValue('Reżyser');
    expect(field()).not.toHaveAttribute('aria-errormessage');
    expect(within(dialog()).getByText('Niezapisane zmiany: avatar')).toBeInTheDocument();
  });

  it('kolejność zapisu: imię, stanowisko, avatar', async () => {
    const user = await openProfile();
    await rename(user, 'Nowe');
    await user.type(field(), 'Reżyser');
    await user.click(tile('Kucyk'));
    await user.click(saveBtn());
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'PROFIL' })).not.toBeInTheDocument());
    expect(rpc.mock.calls.map(([n]) => n)).toEqual(['update_profile', 'set_position', 'set_avatar']);
  });

  it('zewnętrzna zmiana: nieedytowane pole idzie za serwerem, edytowane zachowuje szkic', async () => {
    const user = await openProfile('A');
    const remote = (position: string) => act(() => {
      useGearStore.setState((s) => ({ data: { ...s.data, users: s.data.users.map((u) => (u.id === MAT.id ? { ...u, position } : u)) } }));
    });
    remote('B');
    expect(field()).toHaveValue('B');
    await user.type(field(), 'x');
    remote('C');
    expect(field()).toHaveValue('Bx');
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
