import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../auth/useAuthStore';
import type { User } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { SidePanelContent } from './SidePanel';
import { TeamView } from './TeamView';
import { useTeamNotice } from './team/teamNotice';
import { action, data, INV, MAT, NOW, online, ORG, PIO, PIO_LOAN, stubMedia } from './team/testUtils';

const hist = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('../data/loadMemberHistory', async (orig) => ({
  ...(await orig<typeof import('../data/loadMemberHistory')>()),
  loadMemberHistory: hist.load,
}));

const ALB: User = { id: 'u-alb', name: 'Albert Zięba', role: 'member', email: 'albert@studio-a.test' };
const ALA: User = { id: 'u-ala', name: 'Ala Kot', role: 'member', email: 'ala@studio-a.test' };

const list = () => screen.getByRole('list', { name: 'Osoby' });
const rowNames = () =>
  within(list()).getAllByRole('listitem').map((li) => li.querySelector('.team-row__name')?.textContent);
const personRow = (name: string) => within(list()).getByRole('button', { name: new RegExp(`^${name}`) });

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
  useTeamNotice.setState({ notice: null });
  hist.load.mockReset();
  hist.load.mockResolvedValue({ ok: true, entries: [] });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  useAuthStore.getState().reset();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('TeamView — podsumowanie i lista (członek)', () => {
  beforeEach(() => online(PIO.id));

  it('nagłówek z nazwą organizacji i chipy', () => {
    render(<TeamView />);
    expect(screen.getByRole('heading', { name: ORG })).toBeInTheDocument();
    const chips = screen.getByRole('list', { name: 'Podsumowanie' });
    expect(within(chips).getByText('2 osoby')).toBeInTheDocument();
    expect(within(chips).getByText('1 szt. poza magazynem')).toHaveClass('team-chip--out');
    expect(within(chips).queryByText(/zaproszen/)).not.toBeInTheDocument();
  });

  it('bez pobranego sprzętu: Cały sprzęt w magazynie (bez akcentu)', () => {
    online(PIO.id, [MAT, PIO], []);
    render(<TeamView />);
    expect(screen.getByText('Cały sprzęt w magazynie')).not.toHaveClass('team-chip--out');
  });

  it('wiersz osoby ze sprzętem: licznik i najdłużej trzymany sprzęt; bez sprzętu: —', () => {
    render(<TeamView />);
    const pio = personRow(PIO.name);
    // The subline is the e-mail (the role shows as the admin tag only).
    expect(within(pio).getByText(PIO.email!)).toBeInTheDocument();
    expect(within(pio).queryByText('członek')).not.toBeInTheDocument();
    expect(within(pio).getByText('1 szt.')).toHaveClass('team-tag--out');
    expect(within(pio).getByText('Sony FX3 · od 2 dni')).toBeInTheDocument();
    const mat = personRow(MAT.name);
    expect(within(mat).getByText('—')).toBeInTheDocument();
    // Admin: a tag next to the name; the e-mail under it.
    expect(within(mat).getAllByText('admin')).toHaveLength(1);
    expect(within(mat).getByText(MAT.email!)).toBeInTheDocument();
  });

  it('stanowisko pod imieniem; bez stanowiska brak pustej linii', () => {
    online(PIO.id, [MAT, { ...PIO, position: 'Operator' }]);
    render(<TeamView />);
    const pio = personRow(PIO.name);
    expect(within(pio).getByText('Operator')).toHaveClass('team-row__position');
    expect(pio.querySelector('.team-row__name-line')?.nextElementSibling).toHaveTextContent('Operator');
    expect(personRow(MAT.name).querySelector('.team-row__position')).toBeNull();
  });

  it('osoba bez e-maila: pod imieniem rola', () => {
    online(PIO.id, [MAT, { ...PIO, email: undefined }]);
    render(<TeamView />);
    expect(within(personRow(PIO.name)).getByText('członek')).toBeInTheDocument();
  });

  it('członek: bez wierszy zaproszeń, przycisków admina, selecta i usuwania', () => {
    useGearStore.setState({ team: { invitations: [INV], link: null, status: 'ready' } });
    render(<TeamView />);
    expect(screen.queryByText(INV.email)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Zaproś osobę' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Link do dołączenia' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Usuń z zespołu' })).not.toBeInTheDocument();
  });

  it('kolejność: ze sprzętem najpierw (najstarsze pobranie), potem reszta alfabetycznie', () => {
    online(PIO.id, [MAT, PIO, ALB, ALA], [
      PIO_LOAN,
      { id: 'l2', assetId: 'GR-0002', borrowerId: ALB.id, checkedOutAt: '2026-11-28T12:00:00.000Z' },
      { id: 'l3', assetId: 'GR-0003', borrowerId: PIO.id, checkedOutAt: '2026-12-02T12:00:00.000Z' },
    ]);
    render(<TeamView />);
    expect(rowNames()).toEqual([ALB.name, PIO.name, ALA.name, MAT.name]);
    // The longest-held item of Piotrek: FX3 (01.12), not the later one.
    expect(within(personRow(PIO.name)).getByText('2 szt.')).toBeInTheDocument();
    expect(within(personRow(PIO.name)).getByText('Sony FX3 · od 2 dni')).toBeInTheDocument();
  });

  it('miniatury trzymanego sprzętu: najdłużej trzymany pierwszy, najwyżej 3 i „+N”; bez sprzętu brak', () => {
    const loan = (id: string, assetId: string, day: number) => ({ id, assetId, borrowerId: PIO.id, checkedOutAt: `2026-11-2${day}T12:00:00.000Z` });
    online(PIO.id, [MAT, PIO], [loan('a', 'GR-0003', 5), loan('b', 'GR-0001', 1), loan('c', 'GR-0002', 3), loan('d', 'GR-0004', 7)]);
    render(<TeamView />);
    const pio = personRow(PIO.name);
    const thumbs = pio.querySelector('.team-row__thumbs') as HTMLElement;
    expect(thumbs).toHaveAttribute('aria-hidden', 'true');
    const srcs = [...thumbs.querySelectorAll('img')].map((i) => i.getAttribute('src')?.replace(/^.*gear\//, ''));
    expect(srcs).toEqual(['camera.png', 'lens.png', 'microphone.png']);
    expect(thumbs).toHaveTextContent('+1');
    // Thumbnails come before the ink count tag.
    expect(thumbs.nextElementSibling).toHaveTextContent('4 szt.');
    expect(personRow(MAT.name).querySelector('.team-row__thumbs')).toBeNull();
  });

  it('kolejność porównuje chwile, nie tekst ISO (różny zapis serwera i klienta)', () => {
    online(PIO.id, [MAT, PIO, ALB], [
      // 13:30 UTC written with a -01:00 offset vs 13:00:00.500 UTC: as text the first sorts earlier, as instants it is later.
      { id: 'l1', assetId: 'GR-0001', borrowerId: PIO.id, checkedOutAt: '2026-12-01T12:30:00-01:00' },
      { id: 'l2', assetId: 'GR-0002', borrowerId: ALB.id, checkedOutAt: '2026-12-01T13:00:00.500Z' },
    ]);
    render(<TeamView />);
    expect(rowNames()).toEqual([ALB.name, PIO.name, MAT.name]);
  });

  it('filtr Mają sprzęt pokazuje tylko osoby ze sprzętem', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<TeamView />);
    const all = screen.getByRole('button', { name: 'Wszyscy' });
    const holders = screen.getByRole('button', { name: 'Mają sprzęt · 1' });
    expect(all).toHaveAttribute('aria-pressed', 'true');
    expect(holders).toHaveAttribute('aria-pressed', 'false');
    await user.click(holders);
    expect(holders).toHaveAttribute('aria-pressed', 'true');
    expect(rowNames()).toEqual([PIO.name]);
    await user.click(all);
    expect(rowNames()).toEqual([PIO.name, MAT.name]);
  });

  it('filtr Mają sprzęt przy 0 osób: Nikt nie ma teraz pobranego sprzętu.', async () => {
    online(PIO.id, [MAT, PIO], []);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<TeamView />);
    await user.click(screen.getByRole('button', { name: 'Mają sprzęt · 0' }));
    expect(screen.getByText('Nikt nie ma teraz pobranego sprzętu.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Osoby' })).not.toBeInTheDocument();
  });

  it('klik w wiersz zaznacza osobę (aria-current)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<TeamView />);
    await user.click(personRow(PIO.name));
    expect(useGearStore.getState().selection).toEqual({ kind: 'member', id: PIO.id });
    expect(personRow(PIO.name)).toHaveAttribute('aria-current', 'true');
    expect(personRow(MAT.name)).not.toHaveAttribute('aria-current');
  });

  it('komunikat zespołu (np. MEMBER_GONE po zniknięciu osoby) jest nad listą', () => {
    render(<TeamView />);
    act(() => useTeamNotice.getState().show('Ta osoba nie należy już do zespołu.'));
    expect(screen.getByRole('alert')).toHaveTextContent('Ta osoba nie należy już do zespołu.');
    expect(screen.getByRole('heading', { name: ORG })).toHaveFocus();
  });
});

describe('TeamView — admin', () => {
  beforeEach(() => online(MAT.id));

  it('chip zaproszeń i wiersze zaproszeń na końcu listy', () => {
    useGearStore.setState({
      team: { invitations: [INV, { ...INV, id: 'i2', email: 'jan@x.pl', role: 'member' }], link: null, status: 'ready' },
    });
    render(<TeamView />);
    expect(screen.getByText('2 zaproszenia czekają')).toBeInTheDocument();
    expect(rowNames()).toEqual([PIO.name, MAT.name, INV.email, 'jan@x.pl']);
    const row = within(list()).getByRole('button', { name: new RegExp(`^${INV.email}`) });
    expect(row).toHaveTextContent('zaproszenie · ważne do 09.12');
  });

  it('klik w wiersz zaproszenia otwiera kartę zaproszenia', async () => {
    useGearStore.setState({ team: { invitations: [INV], link: null, status: 'ready' } });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<TeamView />);
    await user.click(within(list()).getByRole('button', { name: new RegExp(`^${INV.email}`) }));
    expect(useGearStore.getState().selection).toEqual({ kind: 'invitation', id: INV.id });
  });

  it('Kopiuj tekst w wierszu kopiuje zaproszenie: Skopiowano.', async () => {
    useGearStore.setState({ team: { invitations: [INV], link: null, status: 'ready' } });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    render(<TeamView />);
    const li = within(list()).getAllByRole('listitem').at(-1)!;
    await user.click(within(li).getByRole('button', { name: 'Kopiuj tekst' }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining(`adresem ${INV.email} na`));
    expect(within(li).getByRole('status')).toHaveTextContent('Skopiowano.');
    expect(useGearStore.getState().selection).toBeNull();
  });

  it('Kopiuj tekst bez schowka otwiera kartę zaproszenia (tam tekst do ręcznego skopiowania)', async () => {
    useGearStore.setState({ team: { invitations: [INV], link: null, status: 'ready' } });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    render(<TeamView />);
    await user.click(within(list()).getByRole('button', { name: 'Kopiuj tekst' }));
    expect(useGearStore.getState().selection).toEqual({ kind: 'invitation', id: INV.id });
  });

  it('filtr Mają sprzęt ukrywa zaproszenia', async () => {
    useGearStore.setState({ team: { invitations: [INV], link: null, status: 'ready' } });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<TeamView />);
    await user.click(screen.getByRole('button', { name: 'Mają sprzęt · 1' }));
    expect(rowNames()).toEqual([PIO.name]);
  });

  it('przyciski pod listą otwierają formularz zaproszenia i link', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<TeamView />);
    await user.click(screen.getByRole('button', { name: '+ Zaproś osobę' }));
    expect(useGearStore.getState().selection).toEqual({ kind: 'team-invite' });
    await user.click(screen.getByRole('button', { name: 'Link do dołączenia' }));
    expect(useGearStore.getState().selection).toEqual({ kind: 'team-link' });
  });

  it('błąd wczytywania zespołu: komunikat sieci', () => {
    useGearStore.setState({ team: { invitations: [], link: null, status: 'error' } });
    render(<TeamView />);
    expect(screen.getByRole('alert')).toHaveTextContent('Brak połączenia z serwerem. Spróbuj ponownie.');
  });
});

describe('TeamView + panel boczny', () => {
  it('Enter na wierszu otwiera kartę z fokusem na jej nagłówku (desktop)', async () => {
    online(MAT.id);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<><TeamView /><SidePanelContent /></>);
    expect(screen.getByText('Wybierz osobę, aby zobaczyć jej sprzęt i historię.')).toBeInTheDocument();
    await user.tab();
    // Tab order: filter buttons first, then the rows.
    while (!(document.activeElement as HTMLElement).classList.contains('team-row')) await user.tab();
    expect(document.activeElement).toBe(personRow(PIO.name));
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { level: 2, name: PIO.name })).toHaveFocus();
  });

  it('usunięcie osoby z karty: karta się zamyka, fokus na nagłówku listy', async () => {
    online(MAT.id);
    useGearStore.setState({
      selection: { kind: 'member', id: PIO.id },
      removeMember: action(undefined, () => useGearStore.setState({ data: data([MAT], []), selection: null })),
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<><TeamView /><SidePanelContent /></>);
    await user.click(screen.getByRole('button', { name: 'Usuń z zespołu' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Usuń z zespołu' }));
    expect(screen.queryByRole('button', { name: new RegExp(`^${PIO.name}`) })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: ORG })).toHaveFocus();
  });

  it('MEMBER_GONE: osoba znika po przeładowaniu, karta się zamyka, komunikat nad listą', async () => {
    online(MAT.id);
    useGearStore.setState({
      selection: { kind: 'member', id: PIO.id },
      setMemberRole: action('MEMBER_GONE', () => useGearStore.setState({ data: data([MAT], []), selection: null })),
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<><TeamView /><SidePanelContent /></>);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Rola' }), 'admin');
    expect(screen.queryByRole('heading', { level: 2, name: PIO.name })).not.toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Ta osoba nie należy już do zespołu.');
    expect(useGearStore.getState().lastError).toBeNull();
    expect(screen.getByRole('heading', { name: ORG })).toHaveFocus();
  });
});

describe('TeamView w AppShell', () => {
  it('wejście do widoku woła reloadTeam; wyjście chowa widok i czyści zaznaczenie', async () => {
    const { AppShell } = await import('./AppShell');
    stubMedia(false);
    online(MAT.id);
    const reloadTeam = vi.fn(async () => {});
    useGearStore.setState({ reloadTeam, reloadWorkspace: vi.fn(async () => true) });
    render(<AppShell scene={null} />);
    expect(reloadTeam).toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: ORG })).toBeInTheDocument();
    act(() => useGearStore.getState().select({ kind: 'member', id: PIO.id }));
    expect(screen.getByRole('complementary')).toHaveTextContent(PIO.email!);
    act(() => useGearStore.getState().setView('list'));
    expect(screen.queryByRole('heading', { name: ORG })).not.toBeInTheDocument();
    expect(useGearStore.getState().selection).toBeNull();
  });

  it('telefon: wiersz otwiera dolny panel; Escape go zamyka i wraca na wiersz', async () => {
    const { AppShell } = await import('./AppShell');
    stubMedia(true);
    online(MAT.id);
    useGearStore.setState({ reloadTeam: vi.fn(async () => {}), reloadWorkspace: vi.fn(async () => true) });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<AppShell scene={null} />);
    const row = personRow(PIO.name);
    row.focus();
    await user.keyboard('{Enter}');
    const sheet = document.querySelector('.bottom-sheet') as HTMLElement;
    expect(sheet).toHaveAccessibleName(PIO.name);
    // On a phone the sheet's own title takes focus (the card does not), so Escape can return to the row.
    expect(document.activeElement).toHaveClass('bottom-sheet__title');
    expect(sheet).toHaveTextContent(PIO.email!);
    await user.keyboard('{Escape}');
    expect(document.querySelector('.bottom-sheet')).toBeNull();
    expect(useGearStore.getState().selection).toBeNull();
    expect(personRow(PIO.name)).toHaveFocus();
  });

  it('powrót do karty przeglądarki w widoku team odświeża też zespół', async () => {
    const { AppShell } = await import('./AppShell');
    stubMedia(false);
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
  });

  it('awans na admina przy otwartej zakładce ładuje zespół', async () => {
    const { AppShell } = await import('./AppShell');
    stubMedia(false);
    online(PIO.id);
    const reloadTeam = vi.fn(async () => {});
    useGearStore.setState({ reloadTeam, reloadWorkspace: vi.fn(async () => true) });
    render(<AppShell scene={null} />);
    reloadTeam.mockClear();
    act(() => useGearStore.setState({ data: data([MAT, { ...PIO, role: 'admin' }]) }));
    expect(reloadTeam).toHaveBeenCalled();
  });
});
