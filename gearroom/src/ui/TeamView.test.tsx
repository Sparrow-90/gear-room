import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../auth/useAuthStore';
import { createSeed } from '../domain/seed';
import type { GearState, User } from '../domain/types';
import { useGearStore, type StoreError } from '../store/useGearStore';
import { TeamView } from './TeamView';

const hist = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('../data/loadMemberHistory', async (orig) => ({
  ...(await orig<typeof import('../data/loadMemberHistory')>()),
  loadMemberHistory: hist.load,
}));

const ORG = 'Studio A';
const SINCE = '2026-12-01T12:00:00.000Z';
const MAT: User = { id: 'u-mat', name: 'Mateusz Wróbel', role: 'admin', email: 'mateusz@studio-a.test' };
const PIO: User = { id: 'u-pio', name: 'Piotrek Nowak', role: 'member', email: 'piotrek@studio-a.test' };

function data(users: User[] = [MAT, PIO]): GearState {
  const s = createSeed();
  return { ...s, users, loans: [{ id: 'l1', assetId: 'GR-0001', borrowerId: PIO.id, checkedOutAt: SINCE }] };
}

/** Store action mock: resolves with `ok`, otherwise sets `lastError` = `code` (like the real store). */
const action = (code?: StoreError, effect?: () => void) =>
  vi.fn(async () => {
    if (code) {
      useGearStore.setState({ lastError: code });
      return false;
    }
    effect?.();
    useGearStore.setState({ lastError: null });
    return true;
  });

function online(userId: string, users?: User[]) {
  useGearStore.setState({
    mode: 'online',
    workspaceId: 'ws-1',
    dataStatus: 'ready',
    currentUserId: userId,
    data: data(users),
    view: 'team',
    team: { invitations: [], link: null, status: 'ready' },
  });
  useAuthStore.setState({
    phase: 'member',
    profile: { id: userId, email: 'x@y.pl', displayName: 'X' },
    session: null,
    membership: { workspaceId: 'ws-1', workspaceName: ORG, role: userId === MAT.id ? 'admin' : 'member' },
  });
}

const memberRow = (name: string) => screen.getByRole('listitem', { name });

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
});
afterEach(() => {
  useAuthStore.getState().reset();
  vi.restoreAllMocks();
});

describe('TeamView — członek', () => {
  beforeEach(() => online(PIO.id));

  it('widzi listę osób i sprzęt, bez akcji i sekcji admina', () => {
    render(<TeamView />);
    expect(screen.getByRole('heading', { name: 'CZŁONKOWIE' })).toBeInTheDocument();
    const pio = memberRow(PIO.name);
    expect(within(pio).getByText(PIO.email!)).toBeInTheDocument();
    expect(within(pio).getByText('członek')).toBeInTheDocument();
    expect(within(pio).getByRole('button', { name: 'Sony FX3 · GR-0001 · od 01.12' })).toBeInTheDocument();
    expect(within(pio).getByText('Pobrany sprzęt (1)')).toBeInTheDocument();
    expect(within(memberRow(MAT.name)).getByText('Brak pobranego sprzętu')).toBeInTheDocument();
    expect(within(pio).getByRole('button', { name: 'Historia pobrań' })).toHaveAttribute('aria-expanded', 'false');
    expect(within(memberRow(MAT.name)).getByText('admin')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'ZAPROSZENIA' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'LINK DO DOŁĄCZENIA' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Usuń z zespołu' })).not.toBeInTheDocument();
  });

  it('członek rozwija historię pobrań innej osoby', async () => {
    hist.load.mockResolvedValue({
      ok: true,
      entries: [{ id: 'h1', assetName: 'Sony FX3', assetCode: 'GR-0001', checkedOutAt: SINCE }],
    });
    render(<TeamView />);
    await userEvent.setup().click(within(memberRow(PIO.name)).getByRole('button', { name: 'Historia pobrań' }));
    expect(hist.load).toHaveBeenCalledWith('ws-1', PIO.id);
    expect(await within(memberRow(PIO.name)).findByText('Sony FX3 · GR-0001 · od 01.12.2026 (w użyciu)')).toBeInTheDocument();
  });

  it('klik w pobrany sprzęt pokazuje go w EXPLORE', async () => {
    const user = userEvent.setup();
    render(<TeamView />);
    await user.click(screen.getByRole('button', { name: /^Sony FX3 · GR-0001/ }));
    const s = useGearStore.getState();
    expect(s.view).toBe('explore');
    expect(s.selection).toEqual({ kind: 'asset', id: 'GR-0001' });
    expect(s.focus?.assetId).toBe('GR-0001');
  });
});

describe('TeamView — admin: członkowie', () => {
  beforeEach(() => online(MAT.id));

  it('zmiana roli wywołuje setMemberRole', async () => {
    const setMemberRole = action();
    useGearStore.setState({ setMemberRole });
    const user = userEvent.setup();
    render(<TeamView />);
    await user.selectOptions(within(memberRow(PIO.name)).getByRole('combobox', { name: 'Rola' }), 'admin');
    expect(setMemberRole).toHaveBeenCalledWith(PIO.id, 'admin');
  });

  it('degradacja siebie jako ostatni admin: alert i select zostaje na admin', async () => {
    useGearStore.setState({ setMemberRole: action('LAST_ADMIN') });
    const user = userEvent.setup();
    render(<TeamView />);
    const select = within(memberRow(MAT.name)).getByRole('combobox', { name: 'Rola' });
    await user.selectOptions(select, 'member');
    expect(await screen.findByRole('alert')).toHaveTextContent('Zespół musi mieć co najmniej jednego admina.');
    expect(select).toHaveValue('admin');
    // The error is shown here; it must not linger in the store (AssetCard would show it too).
    expect(useGearStore.getState().lastError).toBeNull();
  });

  it('degradacja siebie (nie ostatni admin) zabiera akcje admina po przeładowaniu', async () => {
    online(MAT.id, [MAT, { ...PIO, role: 'admin' }]);
    useGearStore.setState({
      setMemberRole: action(undefined, () =>
        useGearStore.setState({ data: data([{ ...MAT, role: 'member' }, { ...PIO, role: 'admin' }]) })),
    });
    const user = userEvent.setup();
    render(<TeamView />);
    await user.selectOptions(within(memberRow(MAT.name)).getByRole('combobox', { name: 'Rola' }), 'member');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Usuń z zespołu' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'ZAPROSZENIA' })).not.toBeInTheDocument();
  });

  it('MEMBER_GONE: komunikat przy osobie, bez wyjścia z organizacji', async () => {
    useGearStore.setState({ setMemberRole: action('MEMBER_GONE') });
    const user = userEvent.setup();
    render(<TeamView />);
    await user.selectOptions(within(memberRow(PIO.name)).getByRole('combobox', { name: 'Rola' }), 'admin');
    expect(await within(memberRow(PIO.name)).findByRole('alert')).toHaveTextContent('Ta osoba nie należy już do zespołu.');
    expect(useGearStore.getState().lastError).toBeNull();
  });

  it('MEMBER_GONE: osoba znika po przeładowaniu, a komunikat zostaje w sekcji', async () => {
    useGearStore.setState({
      setMemberRole: vi.fn(async () => {
        useGearStore.setState({ data: data([MAT]), lastError: 'MEMBER_GONE' });
        return false;
      }),
    });
    const user = userEvent.setup();
    render(<TeamView />);
    await user.selectOptions(within(memberRow(PIO.name)).getByRole('combobox', { name: 'Rola' }), 'admin');
    expect(screen.queryByRole('listitem', { name: PIO.name })).not.toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Ta osoba nie należy już do zespołu.');
  });

  it('po zmianie roli fokus zostaje na selekcie', async () => {
    useGearStore.setState({ setMemberRole: action() });
    const user = userEvent.setup();
    render(<TeamView />);
    const select = within(memberRow(PIO.name)).getByRole('combobox', { name: 'Rola' });
    await user.selectOptions(select, 'admin');
    expect(select).toHaveFocus();
  });

  it('po usunięciu osoby fokus trafia na nagłówek CZŁONKOWIE', async () => {
    useGearStore.setState({
      removeMember: action(undefined, () => useGearStore.setState({ data: data([MAT]) })),
    });
    const user = userEvent.setup();
    render(<TeamView />);
    await user.click(within(memberRow(PIO.name)).getByRole('button', { name: 'Usuń z zespołu' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Usuń z zespołu' }));
    expect(screen.queryByRole('listitem', { name: PIO.name })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'CZŁONKOWIE' })).toHaveFocus();
  });

  it('Usuń z zespołu pyta o potwierdzenie i wywołuje removeMember', async () => {
    const removeMember = action();
    useGearStore.setState({ removeMember });
    const user = userEvent.setup();
    render(<TeamView />);
    await user.click(within(memberRow(PIO.name)).getByRole('button', { name: 'Usuń z zespołu' }));
    const dialog = screen.getByRole('dialog', { name: `Usunąć ${PIO.name} z zespołu?` });
    expect(dialog).toHaveTextContent(`Ta osoba straci dostęp do magazynu ${ORG}.`);
    await user.click(within(dialog).getByRole('button', { name: 'Usuń z zespołu' }));
    expect(removeMember).toHaveBeenCalledWith(PIO.id);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('HAS_LOANS pokazuje listę pobranego sprzętu, a osoba zostaje', async () => {
    useGearStore.setState({ removeMember: action('HAS_LOANS') });
    const user = userEvent.setup();
    render(<TeamView />);
    await user.click(within(memberRow(PIO.name)).getByRole('button', { name: 'Usuń z zespołu' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Usuń z zespołu' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/^Najpierw zwróć sprzęt: Sony FX3\.$/);
    expect(memberRow(PIO.name)).toBeInTheDocument();
  });

  it('usunięcie siebie: inna treść potwierdzenia, potem onboarding (refreshMembership, stopOnline)', async () => {
    online(MAT.id, [MAT, { ...PIO, role: 'admin' }]);
    const order: string[] = [];
    const refreshMembership = vi.fn(async () => { order.push('refresh'); });
    useAuthStore.setState({ refreshMembership });
    const stopOnline = vi.fn(() => { order.push('stop'); });
    useGearStore.setState({ removeMember: action(), stopOnline });
    const user = userEvent.setup();
    render(<TeamView />);
    await user.click(within(memberRow(MAT.name)).getByRole('button', { name: 'Usuń z zespołu' }));
    const dialog = screen.getByRole('dialog', { name: `Usunąć ${MAT.name} z zespołu?` });
    expect(dialog).toHaveTextContent(`Stracisz dostęp do magazynu ${ORG}.`);
    await user.click(within(dialog).getByRole('button', { name: 'Usuń z zespołu' }));
    expect(order).toEqual(['refresh', 'stop']);
  });
});

describe('TeamView — admin: zaproszenia', () => {
  beforeEach(() => online(MAT.id));

  const invitationsSection = () => screen.getByRole('region', { name: 'ZAPROSZENIA' });

  it('po wysłaniu pokazuje tekst zaproszenia; Kopiuj daje Skopiowano.', async () => {
    const createInvitation = action();
    useGearStore.setState({ createInvitation });
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    render(<TeamView />);
    const section = invitationsSection();
    expect(within(section).getByRole('combobox', { name: 'Rola' })).toHaveValue('member');
    await user.type(within(section).getByRole('textbox', { name: 'E-mail' }), 'zosia@studio-a.test');
    await user.click(within(section).getByRole('button', { name: 'Zaproś' }));
    expect(createInvitation).toHaveBeenCalledWith('zosia@studio-a.test', 'member');
    const text = `Zapraszam Cię do ${ORG} w Gear Room. Załóż konto lub zaloguj się adresem zosia@studio-a.test na ${location.origin} — zaproszenie pojawi się od razu po zalogowaniu.`;
    const field = await within(section).findByDisplayValue(text);
    expect(field).toHaveAttribute('readonly');
    await user.click(within(section).getByRole('button', { name: 'Kopiuj' }));
    expect(writeText).toHaveBeenCalledWith(text);
    expect(within(section).getByRole('status')).toHaveTextContent('Skopiowano.');
  });

  it('INVALID_INPUT w formularzu: Podaj poprawny adres e-mail.', async () => {
    useGearStore.setState({ createInvitation: action('INVALID_INPUT') });
    const user = userEvent.setup();
    render(<TeamView />);
    const section = invitationsSection();
    await user.type(within(section).getByRole('textbox', { name: 'E-mail' }), 'zosia');
    await user.click(within(section).getByRole('button', { name: 'Zaproś' }));
    expect(await within(section).findByRole('alert')).toHaveTextContent('Podaj poprawny adres e-mail.');
    expect(within(section).getByRole('textbox', { name: 'E-mail' })).toHaveFocus();
  });

  it('status kopiowania jest w DOM przed kopiowaniem (live region)', async () => {
    useGearStore.setState({ createInvitation: action() });
    const user = userEvent.setup();
    render(<TeamView />);
    const section = invitationsSection();
    await user.type(within(section).getByRole('textbox', { name: 'E-mail' }), 'zosia@studio-a.test');
    await user.click(within(section).getByRole('button', { name: 'Zaproś' }));
    const status = await within(section).findByRole('status');
    expect(status).toBeEmptyDOMElement();
  });

  it('ALREADY_INVITED pokazuje komunikat', async () => {
    useGearStore.setState({ createInvitation: action('ALREADY_INVITED') });
    const user = userEvent.setup();
    render(<TeamView />);
    const section = invitationsSection();
    await user.type(within(section).getByRole('textbox', { name: 'E-mail' }), 'zosia@studio-a.test');
    await user.click(within(section).getByRole('button', { name: 'Zaproś' }));
    expect(await within(section).findByRole('alert')).toHaveTextContent('Ten adres ma już oczekujące zaproszenie.');
  });

  it('bez schowka zaznacza tekst i prosi o ręczne skopiowanie', async () => {
    useGearStore.setState({ createInvitation: action() });
    const user = userEvent.setup();
    // userEvent installs its own clipboard; make it fail after setup().
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    render(<TeamView />);
    const section = invitationsSection();
    await user.type(within(section).getByRole('textbox', { name: 'E-mail' }), 'zosia@studio-a.test');
    await user.click(within(section).getByRole('button', { name: 'Zaproś' }));
    await user.click(await within(section).findByRole('button', { name: 'Kopiuj' }));
    expect(within(section).getByRole('status')).toHaveTextContent('Zaznaczono — skopiuj ręcznie (Ctrl/Cmd+C).');
    const field = within(section).getByDisplayValue(/^Zapraszam Cię do/) as HTMLTextAreaElement;
    expect(field).toHaveFocus();
    expect(field.selectionStart).toBe(0);
    expect(field.selectionEnd).toBe(field.value.length);
  });

  it('lista oczekujących: Kopiuj i Cofnij', async () => {
    const revokeInvitation = action();
    useGearStore.setState({
      revokeInvitation,
      team: {
        invitations: [{ id: 'i1', email: 'ola@x.pl', role: 'admin', expiresAt: '2026-12-09T12:00:00.000Z' }],
        link: null,
        status: 'ready',
      },
    });
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    render(<TeamView />);
    const row = within(invitationsSection()).getByRole('listitem', { name: 'ola@x.pl' });
    expect(row).toHaveTextContent('admin');
    expect(row).toHaveTextContent('09.12.2026');
    await user.click(within(row).getByRole('button', { name: 'Kopiuj' }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('adresem ola@x.pl na'));
    expect(within(row).getByRole('status')).toHaveTextContent('Skopiowano.');
    await user.click(within(row).getByRole('button', { name: 'Cofnij' }));
    expect(revokeInvitation).toHaveBeenCalledWith('i1');
  });
});

describe('TeamView — admin: link', () => {
  beforeEach(() => online(MAT.id));

  const linkSection = () => screen.getByRole('region', { name: 'LINK DO DOŁĄCZENIA' });

  it('bez linku: Utwórz link', async () => {
    const createInviteLink = action();
    useGearStore.setState({ createInviteLink });
    const user = userEvent.setup();
    render(<TeamView />);
    await user.click(within(linkSection()).getByRole('button', { name: 'Utwórz link' }));
    expect(createInviteLink).toHaveBeenCalled();
  });

  it('z linkiem: adres, data ważności, Nowy link i Unieważnij', async () => {
    const createInviteLink = action();
    const revokeInviteLink = action();
    useGearStore.setState({
      createInviteLink,
      revokeInviteLink,
      team: { invitations: [], link: { token: 'tok123', expiresAt: '2026-12-16T12:00:00.000Z' }, status: 'ready' },
    });
    const user = userEvent.setup();
    render(<TeamView />);
    const section = linkSection();
    expect(within(section).getByDisplayValue(`${location.origin}/?join=tok123`)).toHaveAttribute('readonly');
    expect(section).toHaveTextContent('Ważny do 16.12.2026');
    expect(within(section).queryByRole('button', { name: 'Utwórz link' })).not.toBeInTheDocument();
    await user.click(within(section).getByRole('button', { name: 'Nowy link' }));
    expect(createInviteLink).toHaveBeenCalled();
    await user.click(within(section).getByRole('button', { name: 'Unieważnij' }));
    expect(revokeInviteLink).toHaveBeenCalled();
  });
});

describe('TeamView — wejście do widoku', () => {
  it('AppShell w widoku team woła reloadTeam', async () => {
    const { AppShell } = await import('./AppShell');
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {},
    }));
    online(MAT.id);
    const reloadTeam = vi.fn(async () => {});
    useGearStore.setState({ reloadTeam, reloadWorkspace: vi.fn(async () => true) });
    render(<AppShell scene={null} />);
    expect(reloadTeam).toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'CZŁONKOWIE' })).toBeInTheDocument();
    act(() => useGearStore.getState().setView('list'));
    expect(screen.queryByRole('heading', { name: 'CZŁONKOWIE' })).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('powrót do karty przeglądarki w widoku team odświeża też zespół', async () => {
    const { AppShell } = await import('./AppShell');
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {},
    }));
    online(MAT.id);
    const reloadTeam = vi.fn(async () => {});
    const reloadWorkspace = vi.fn(async () => true);
    useGearStore.setState({ reloadTeam, reloadWorkspace });
    render(<AppShell scene={null} />);
    reloadTeam.mockClear();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    delete (document as { visibilityState?: unknown }).visibilityState;
    expect(reloadWorkspace).toHaveBeenCalled();
    expect(reloadTeam).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('awans na admina przy otwartej zakładce ładuje zespół', async () => {
    const { AppShell } = await import('./AppShell');
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {},
    }));
    online(PIO.id);
    const reloadTeam = vi.fn(async () => {});
    useGearStore.setState({ reloadTeam, reloadWorkspace: vi.fn(async () => true) });
    render(<AppShell scene={null} />);
    reloadTeam.mockClear();
    act(() => useGearStore.setState({ data: data([MAT, { ...PIO, role: 'admin' }]) }));
    expect(reloadTeam).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
