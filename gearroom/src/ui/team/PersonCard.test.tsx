import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/useAuthStore';
import type { LoanHistoryEntry } from '../../data/loadMemberHistory';
import { useGearStore } from '../../store/useGearStore';
import { PersonCard } from './PersonCard';
import { useTeamNotice } from './teamNotice';
import { action, data, MAT, NOW, online, ORG, PIO, PIO_LOAN } from './testUtils';

const h = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('../../data/loadMemberHistory', async (orig) => ({
  ...(await orig<typeof import('../../data/loadMemberHistory')>()),
  loadMemberHistory: h.load,
}));

const done: LoanHistoryEntry = {
  id: 'l1', assetName: 'Sony FX3', assetCode: 'GR-0001',
  checkedOutAt: '2026-11-20T12:00:00.000Z', returnedAt: '2026-11-25T12:00:00.000Z',
};
const open: LoanHistoryEntry = { id: 'l2', assetName: 'Lampa', assetCode: 'GR-0002', checkedOutAt: '2026-12-01T12:00:00.000Z' };
const DONE_TEXT = 'Sony FX3 · GR-0001 · 20.11.2026 → 25.11.2026';
const OPEN_TEXT = 'Lampa · GR-0002 · od 01.12.2026 (w użyciu)';
const entries = (n: number): LoanHistoryEntry[] => Array.from({ length: n }, (_, i) => ({ ...done, id: `e${i}` }));
const okRes = (e: LoanHistoryEntry[]) => ({ ok: true as const, entries: e });
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
};
const history = () => screen.getByRole('list', { name: 'Historia pobrań' });
const setup = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
  useTeamNotice.setState({ notice: null });
  h.load.mockReset();
  h.load.mockResolvedValue(okRes([]));
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  useAuthStore.getState().reset();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('PersonCard — nagłówek, rola, MA TERAZ', () => {
  it('członek: imię, e-mail, rola jako tekst, bez usuwania', async () => {
    online(PIO.id);
    render(<PersonCard userId={PIO.id} />);
    expect(screen.getByRole('heading', { level: 2, name: PIO.name })).toBeInTheDocument();
    expect(screen.getByText(PIO.email!)).toBeInTheDocument();
    expect(screen.getByText('Rola').nextSibling).toHaveTextContent('uczestnik');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Usuń z zespołu' })).not.toBeInTheDocument();
    await screen.findByText('Brak pobrań.');
  });

  it('stanowisko pod imieniem; bez stanowiska brak pustej linii', async () => {
    online(PIO.id, [MAT, { ...PIO, position: 'Operator' }]);
    const { unmount } = render(<PersonCard userId={PIO.id} />);
    const heading = screen.getByRole('heading', { level: 2, name: PIO.name });
    expect(heading.nextElementSibling).toHaveTextContent('Operator');
    expect(heading.nextElementSibling).toHaveClass('team-card__position');
    await screen.findByText('Brak pobrań.');
    unmount();
    render(<PersonCard userId={MAT.id} />);
    expect(document.querySelector('.team-card__position')).toBeNull();
    await screen.findByText('Brak pobrań.');
  });

  it('desktop: fokus na nagłówku karty po otwarciu', async () => {
    online(PIO.id);
    render(<PersonCard userId={PIO.id} />);
    expect(screen.getByRole('heading', { level: 2, name: PIO.name })).toHaveFocus();
    await screen.findByText('Brak pobrań.');
  });

  it('MA TERAZ · 1: kafel sprzętu z kodem i datą, Pokaż otwiera go w EXPLORE', async () => {
    online(PIO.id);
    const user = setup();
    render(<PersonCard userId={PIO.id} />);
    expect(screen.getByText('MA TERAZ · 1')).toBeInTheDocument();
    const tile = screen.getByRole('listitem', { name: 'Sony FX3' });
    expect(tile).toHaveTextContent('GR-0001 · od 01.12 (2 dni)');
    await user.click(within(tile).getByRole('button', { name: 'Pokaż Sony FX3' }));
    const s = useGearStore.getState();
    expect(s.view).toBe('explore');
    expect(s.selection).toEqual({ kind: 'asset', id: 'GR-0001' });
    expect(s.focus?.assetId).toBe('GR-0001');
  });

  it('MA TERAZ: notatka pod sprzętem (line-clamp, pełna treść w title); bez notatki nic', async () => {
    online(PIO.id, undefined, [{ ...PIO_LOAN, note: 'Dla Kasi, do piątku' }]);
    render(<PersonCard userId={PIO.id} />);
    const tile = screen.getByRole('listitem', { name: 'Sony FX3' });
    const note = within(tile).getByText('Dla Kasi, do piątku');
    expect(note).toHaveClass('team-item__note');
    expect(note).toHaveAttribute('title', 'Dla Kasi, do piątku');
    await screen.findByText('Brak pobrań.');
  });

  it('MA TERAZ: sprzęt bez notatki nie ma bloku notatki', async () => {
    online(PIO.id);
    render(<PersonCard userId={PIO.id} />);
    expect(screen.getByRole('listitem', { name: 'Sony FX3' }).querySelector('.team-item__note')).toBeNull();
    await screen.findByText('Brak pobrań.');
  });

  it('bez sprzętu: Nic nie ma przy sobie.', async () => {
    online(PIO.id);
    render(<PersonCard userId={MAT.id} />);
    expect(screen.getByText('MA TERAZ · 0')).toBeInTheDocument();
    expect(screen.getByText('Nic nie ma przy sobie.')).toBeInTheDocument();
    await screen.findByText('Brak pobrań.');
  });

  it('admin: zmiana roli woła setMemberRole, a fokus zostaje na selekcie', async () => {
    online(MAT.id);
    const setMemberRole = action();
    useGearStore.setState({ setMemberRole });
    const user = setup();
    render(<PersonCard userId={PIO.id} />);
    const select = screen.getByRole('combobox', { name: 'Rola' });
    expect(select).toHaveValue('member');
    await user.selectOptions(select, 'admin');
    expect(setMemberRole).toHaveBeenCalledWith(PIO.id, 'admin');
    expect(select).toHaveFocus();
  });

  it('LAST_ADMIN: alert w karcie, select zostaje na admin, błąd nie zostaje w store', async () => {
    online(MAT.id);
    useGearStore.setState({ setMemberRole: action('LAST_ADMIN') });
    const user = setup();
    render(<PersonCard userId={MAT.id} />);
    const select = screen.getByRole('combobox', { name: 'Rola' });
    await user.selectOptions(select, 'member');
    expect(await screen.findByRole('alert')).toHaveTextContent('Zespół musi mieć co najmniej jednego admina.');
    expect(select).toHaveValue('admin');
    expect(useGearStore.getState().lastError).toBeNull();
  });

  it('MEMBER_GONE, gdy osoba jeszcze jest na liście: alert w karcie', async () => {
    online(MAT.id);
    useGearStore.setState({ setMemberRole: action('MEMBER_GONE') });
    const user = setup();
    render(<PersonCard userId={PIO.id} />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Rola' }), 'admin');
    expect(await screen.findByRole('alert')).toHaveTextContent('Ta osoba nie należy już do zespołu.');
  });

  it('MEMBER_GONE, gdy osoba zniknęła: komunikat zespołu nad listą', async () => {
    online(MAT.id);
    useGearStore.setState({ setMemberRole: action('MEMBER_GONE', () => useGearStore.setState({ data: data([MAT], []) })) });
    const user = setup();
    render(<PersonCard userId={PIO.id} />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Rola' }), 'admin');
    await waitFor(() => expect(useTeamNotice.getState().notice).toBe('Ta osoba nie należy już do zespołu.'));
  });

  it('degradacja siebie (nie ostatni admin): rola staje się tekstem, fokus na nagłówku karty', async () => {
    online(MAT.id, [MAT, { ...PIO, role: 'admin' }]);
    useGearStore.setState({
      setMemberRole: action(undefined, () =>
        useGearStore.setState({ data: data([{ ...MAT, role: 'member' }, { ...PIO, role: 'admin' }]) })),
    });
    const user = setup();
    render(<PersonCard userId={MAT.id} />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Rola' }), 'member');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Usuń z zespołu' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: MAT.name })).toHaveFocus();
  });
});

describe('PersonCard — usuwanie', () => {
  it('Usuń z zespołu pyta o potwierdzenie i woła removeMember', async () => {
    online(MAT.id);
    const removeMember = action();
    useGearStore.setState({ removeMember });
    const user = setup();
    render(<PersonCard userId={PIO.id} />);
    await user.click(screen.getByRole('button', { name: 'Usuń z zespołu' }));
    const dialog = screen.getByRole('dialog', { name: `Usunąć ${PIO.name} z zespołu?` });
    expect(dialog).toHaveTextContent(`Ta osoba straci dostęp do magazynu ${ORG}.`);
    await user.click(within(dialog).getByRole('button', { name: 'Usuń z zespołu' }));
    expect(removeMember).toHaveBeenCalledWith(PIO.id);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('HAS_LOANS: lista pobranego sprzętu w karcie', async () => {
    online(MAT.id);
    useGearStore.setState({ removeMember: action('HAS_LOANS') });
    const user = setup();
    render(<PersonCard userId={PIO.id} />);
    await user.click(screen.getByRole('button', { name: 'Usuń z zespołu' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Usuń z zespołu' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/^Najpierw zwróć sprzęt: Sony FX3\.$/);
    expect(screen.getByRole('heading', { level: 2, name: PIO.name })).toBeInTheDocument();
  });

  it('usunięcie siebie: inna treść, potem onboarding (refreshMembership, stopOnline)', async () => {
    online(MAT.id, [MAT, { ...PIO, role: 'admin' }]);
    const order: string[] = [];
    useAuthStore.setState({ refreshMembership: vi.fn(async () => { order.push('refresh'); }) });
    useGearStore.setState({ removeMember: action(), stopOnline: vi.fn(() => { order.push('stop'); }) });
    const user = setup();
    render(<PersonCard userId={MAT.id} />);
    await user.click(screen.getByRole('button', { name: 'Usuń z zespołu' }));
    const dialog = screen.getByRole('dialog', { name: `Usunąć ${MAT.name} z zespołu?` });
    expect(dialog).toHaveTextContent(`Stracisz dostęp do magazynu ${ORG}.`);
    await user.click(within(dialog).getByRole('button', { name: 'Usuń z zespołu' }));
    expect(order).toEqual(['refresh', 'stop']);
  });
});

describe('PersonCard — odświeżenie danych (karta zostaje otwarta)', () => {
  it('zmiana roli i zwrot sprzętu aktualizują kartę i przeładowują historię', async () => {
    online(MAT.id);
    h.load.mockResolvedValueOnce(okRes([{ ...open, assetName: 'Sony FX3', assetCode: 'GR-0001' }]));
    render(<PersonCard userId={PIO.id} />);
    const heading = screen.getByRole('heading', { level: 2, name: PIO.name });
    await screen.findByText('Sony FX3 · GR-0001 · od 01.12.2026 (w użyciu)');
    h.load.mockResolvedValueOnce(okRes([{ ...done }]));
    act(() => useGearStore.setState({
      data: data([MAT, { ...PIO, role: 'admin' }], [{ ...PIO_LOAN, returnedAt: '2026-12-03T10:00:00.000Z' }]),
    }));
    expect(screen.getByRole('combobox', { name: 'Rola' })).toHaveValue('admin');
    expect(screen.getByText('MA TERAZ · 0')).toBeInTheDocument();
    expect(screen.getByText('Nic nie ma przy sobie.')).toBeInTheDocument();
    expect(await screen.findByText(DONE_TEXT)).toBeInTheDocument();
    expect(screen.queryByText(/\(w użyciu\)/)).not.toBeInTheDocument();
    expect(h.load).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('heading', { level: 2, name: PIO.name })).toBe(heading);
  });

  it('osoba, której już nie ma, nie renderuje karty', () => {
    online(MAT.id, [MAT], []);
    const { container } = render(<PersonCard userId={PIO.id} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('PersonCard — historia pobrań', () => {
  beforeEach(() => online(MAT.id));

  it('wczytuje się od razu po otwarciu; oba formaty wpisów', async () => {
    h.load.mockResolvedValue(okRes([done, open]));
    render(<PersonCard userId={PIO.id} />);
    expect(screen.getByText('HISTORIA POBRAŃ')).toBeInTheDocument();
    expect(h.load).toHaveBeenCalledWith('ws-1', PIO.id);
    expect(await screen.findByText(DONE_TEXT)).toBeInTheDocument();
    expect(screen.getByText(OPEN_TEXT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pokaż wszystkie/ })).not.toBeInTheDocument();
  });

  it('5 pierwszych wpisów i Pokaż wszystkie (12); po kliknięciu wszystkie, fokus na szóstym', async () => {
    h.load.mockResolvedValue(okRes(entries(12)));
    const user = setup();
    render(<PersonCard userId={PIO.id} />);
    const more = await screen.findByRole('button', { name: 'Pokaż wszystkie (12)' });
    expect(within(history()).getAllByRole('listitem')).toHaveLength(5);
    await user.click(more);
    const items = within(history()).getAllByRole('listitem');
    expect(items).toHaveLength(12);
    expect(items[5]).toHaveFocus();
    expect(screen.queryByRole('button', { name: /Pokaż wszystkie/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Pokazano 20 ostatnich.')).not.toBeInTheDocument();
  });

  it('20 wpisów (limit): po rozwinięciu nota o limicie', async () => {
    h.load.mockResolvedValue(okRes(entries(20)));
    const user = setup();
    render(<PersonCard userId={PIO.id} />);
    await user.click(await screen.findByRole('button', { name: 'Pokaż wszystkie (20)' }));
    expect(screen.getByText('Pokazano 20 ostatnich.')).toBeInTheDocument();
  });

  it('status wczytywania, potem pusta historia', async () => {
    const d = deferred<ReturnType<typeof okRes>>();
    h.load.mockReturnValueOnce(d.promise);
    render(<PersonCard userId={PIO.id} />);
    expect(screen.getByRole('status')).toHaveTextContent('Wczytywanie…');
    await act(async () => d.resolve(okRes([])));
    expect(screen.getByText('Brak pobrań.')).toBeInTheDocument();
  });

  it('błąd z ponowieniem, które wczytuje jeszcze raz', async () => {
    h.load.mockResolvedValueOnce({ ok: false, error: 'NETWORK' });
    const user = setup();
    render(<PersonCard userId={PIO.id} />);
    expect(await screen.findByText('Nie udało się wczytać historii.')).toBeInTheDocument();
    h.load.mockResolvedValueOnce(okRes([done]));
    await user.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(await screen.findByText(DONE_TEXT)).toBeInTheDocument();
    expect(screen.queryByText('Nie udało się wczytać historii.')).not.toBeInTheDocument();
  });

  it('ponawianie zostawia przycisk (i fokus) na miejscu', async () => {
    const d = deferred<ReturnType<typeof okRes>>();
    h.load.mockResolvedValueOnce({ ok: false, error: 'NETWORK' }).mockReturnValueOnce(d.promise);
    const user = setup();
    render(<PersonCard userId={PIO.id} />);
    const retry = await screen.findByRole('button', { name: 'Spróbuj ponownie' });
    await user.click(retry);
    expect(screen.getByRole('status')).toHaveTextContent('Wczytywanie…');
    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBe(retry);
    expect(retry).toHaveFocus();
    await act(async () => d.resolve(okRes([done])));
    expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).not.toBeInTheDocument();
  });

  it('wpis z nieznanym sprzętem ma zastępczy tekst', async () => {
    h.load.mockResolvedValue(okRes([{ ...done, assetName: '', assetCode: '' }]));
    render(<PersonCard userId={PIO.id} />);
    expect(await screen.findByText('— · — · 20.11.2026 → 25.11.2026')).toBeInTheDocument();
  });

  it('kilka odświeżeń: pokazuje się tylko najnowsza odpowiedź, niezależnie od kolejności', async () => {
    const a = deferred<ReturnType<typeof okRes>>();
    const b = deferred<ReturnType<typeof okRes>>();
    h.load.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    render(<PersonCard userId={PIO.id} />);
    // A return changes the active loans: the history reloads.
    act(() => useGearStore.setState({ data: data([MAT, PIO], []) }));
    await act(async () => b.resolve(okRes([open])));
    await act(async () => a.resolve(okRes([done])));
    expect(screen.getByText(OPEN_TEXT)).toBeInTheDocument();
    expect(screen.queryByText(DONE_TEXT)).not.toBeInTheDocument();
  });

  it('odmontowanie w trakcie: spóźniona odpowiedź niczego nie pokazuje (bez błędów)', async () => {
    const a = deferred<ReturnType<typeof okRes>>();
    h.load.mockReturnValueOnce(a.promise);
    const errors = vi.spyOn(console, 'error');
    const { unmount } = render(<PersonCard userId={PIO.id} />);
    unmount();
    await act(async () => a.resolve(okRes([done])));
    expect(errors).not.toHaveBeenCalled();
    expect(h.load).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(DONE_TEXT)).not.toBeInTheDocument();
  });

  it('po zmianie konta odpowiedź poprzedniego konta jest ignorowana', async () => {
    const d = deferred<ReturnType<typeof okRes>>();
    h.load.mockReturnValueOnce(d.promise).mockResolvedValue(okRes([]));
    render(<PersonCard userId={PIO.id} />);
    act(() => { useGearStore.setState({ currentUserId: 'u-other', workspaceId: 'ws-2' }); });
    await act(async () => d.resolve(okRes([done])));
    expect(screen.queryByText(DONE_TEXT)).not.toBeInTheDocument();
    await waitFor(() => expect(h.load).toHaveBeenLastCalledWith('ws-2', PIO.id));
  });

  it('po przełączeniu na inną osobę odpowiedź dla poprzedniej jest ignorowana', async () => {
    const d = deferred<ReturnType<typeof okRes>>();
    h.load.mockReturnValueOnce(d.promise).mockResolvedValue(okRes([]));
    const { rerender } = render(<PersonCard userId={PIO.id} />);
    rerender(<PersonCard userId={MAT.id} />);
    await act(async () => d.resolve(okRes([done])));
    expect(screen.queryByText(DONE_TEXT)).not.toBeInTheDocument();
    expect(await screen.findByText('Brak pobrań.')).toBeInTheDocument();
  });
});
