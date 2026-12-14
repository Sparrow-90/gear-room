import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorMessage, useGearStore } from '../store/useGearStore';
import { AssetCard } from './AssetCard';
import { requestCardFocus, takeCardFocus } from './cardFocus';
import { formatTime } from './formatTime';
import { toastText, useToastStore } from './toast/toastStore';

/** Toasts on screen, as plain sentences (with the tone of each). */
const toasts = () => useToastStore.getState().toasts.map((t) => (t.tone ? `${t.tone}: ${toastText(t)}` : toastText(t)));

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
});

describe('AssetCard', () => {
  it('shows available asset with checkout action', () => {
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.getByText('Dostępny')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pobierz' })).toBeInTheDocument();
    expect(screen.getAllByText('GR-0001').length).toBeGreaterThan(0);
  });

  it('checks out after confirmation', async () => {
    const user = userEvent.setup();
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Pobierz' }));
    await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    expect(screen.getByText('Pobrany')).toBeInTheDocument();
    expect(screen.getAllByText('Kuba').length).toBeGreaterThan(0);
  });

  it('Pobierz otwiera okienko POBRANIE', async () => {
    const user = userEvent.setup();
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Pobierz' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('POBRANIE');
    expect(dialog).toHaveTextContent('Sony FX3');
    expect(screen.getByRole('button', { name: 'Pobierz' })).toBeInTheDocument();
  });

  it('po potwierdzeniu karta pokazuje Pobrany i komunikat Pobrano.', async () => {
    const user = userEvent.setup();
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Pobierz' }));
    await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Pobrany')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Pobrano.');
    expect(screen.getByRole('status')).toHaveFocus();
  });

  it('Zwróć i Zgłoś usterkę otwierają odpowiednie okienka', async () => {
    const user = userEvent.setup();
    expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Zwróć' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('ZWROT');
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Zgłoś usterkę' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('ZGŁOSZENIE USTERKI');
  });

  it('zmiana assetId zamyka okienko', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Pobierz' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    rerender(<AssetCard assetId="GR-0002" />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Potwierdź pobranie' })).not.toBeInTheDocument();
    expect(useGearStore.getState().data.assets.find((a) => a.id === 'GR-0002')?.status).toBe('AVAILABLE');
  });

  it('karta nie zawiera już inline formularzy', async () => {
    const user = userEvent.setup();
    expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Zwróć' }));
    const dialog = screen.getByRole('dialog');
    const card = screen.getByRole('region', { name: 'Karta GR-0001' });
    const outside = [...card.querySelectorAll('input, textarea, select')].filter((el) => !dialog.contains(el));
    expect(outside).toEqual([]);
    expect(dialog.querySelectorAll('input').length).toBeGreaterThan(0);
  });

  it('zamknięcie okienka po błędzie nie zostawia alertu w karcie', async () => {
    const user = userEvent.setup();
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Pobierz' }));
    // The server refuses (a race the client could not see yet; a visible change disables the button instead).
    useGearStore.setState({
      checkoutAsset: async () => {
        useGearStore.setState({ lastError: 'NOT_AVAILABLE' });
        return false;
      },
    });
    await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('hides return for a non-borrower member', async () => {
    useGearStore.getState().setCurrentUser('u-admin');
    expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    useGearStore.getState().setCurrentUser('u-member');
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.queryByRole('button', { name: 'Zwróć' })).not.toBeInTheDocument();
  });

  it('restricts resolving a needs-attention asset to admin', () => {
    useGearStore.getState().reportIssue('GR-0001', 'Pęknięty bagnet');
    const { unmount } = render(<AssetCard assetId="GR-0001" />);
    expect(screen.getByText(/Pęknięty bagnet/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pobierz' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Zamknij zgłoszenie' })).not.toBeInTheDocument();
    unmount();
    useGearStore.getState().setCurrentUser('u-admin');
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.getByRole('button', { name: 'Zamknij zgłoszenie' })).toBeInTheDocument();
  });

  it('returns with a note and flags the asset; admin slot defaults to home', async () => {
    const user = userEvent.setup();
    expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    const { unmount } = render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Zwróć' }));
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('Wymaga uwagi'));
    await user.type(screen.getByLabelText('Opis'), 'Zarysowany obiektyw');
    await user.click(screen.getByRole('button', { name: 'Potwierdź zwrot' }));
    expect(screen.getByText('Wymaga uwagi')).toBeInTheDocument();
    expect(screen.getByText(/Zarysowany obiektyw/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Zwrot zapisany.');
    unmount();

    useGearStore.setState(useGearStore.getInitialState());
    useGearStore.getState().setCurrentUser('u-admin');
    expect(await useGearStore.getState().checkoutAsset('GR-0002')).toBe(true);
    render(<AssetCard assetId="GR-0002" />);
    await user.click(screen.getByRole('button', { name: 'Zwróć' }));
    const select = screen.getByRole('combobox', { name: 'Slot' }) as HTMLSelectElement;
    expect(select.value).toBe('A-2-2');
    expect(select.options.length).toBe(9);
  });

  it('reports an issue and hides the report action', async () => {
    const user = userEvent.setup();
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Zgłoś usterkę' }));
    await user.type(screen.getByLabelText('Opis'), 'Brak matrycy');
    await user.click(screen.getByRole('button', { name: 'Wyślij zgłoszenie' }));
    expect(screen.getByText('Wymaga uwagi')).toBeInTheDocument();
    expect(screen.getByText(/Brak matrycy/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Zgłoś usterkę' })).not.toBeInTheDocument();
  });

  it('shows a rule error in an alert and no success text', async () => {
    const user = userEvent.setup();
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Pobierz' }));
    // The server refuses (a race the client could not see yet; a visible change disables the button instead).
    useGearStore.setState({
      checkoutAsset: async () => {
        useGearStore.setState({ lastError: 'NOT_AVAILABLE' });
        return false;
      },
    });
    await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    expect(screen.getByRole('alert')).toHaveTextContent(errorMessage.NOT_AVAILABLE);
    expect(screen.queryByText('Pobrano.')).not.toBeInTheDocument();
    // No status message with text (the dialog's live-change region stays empty).
    expect(screen.queryAllByRole('status').filter((el) => el.textContent)).toEqual([]);
  });
  it('disables sending an issue report while the description is blank', async () => {
    const user = userEvent.setup();
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Zgłoś usterkę' }));
    const send = screen.getByRole('button', { name: 'Wyślij zgłoszenie' });
    expect(send).toBeDisabled();
    await user.type(screen.getByLabelText('Opis'), '   ');
    expect(send).toBeDisabled();
    await user.type(screen.getByLabelText('Opis'), 'Luz');
    expect(send).toBeEnabled();
  });
  it('shows an issue reported during a loan', async () => {
    expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    expect(await useGearStore.getState().reportIssue('GR-0001', 'Rysa na obudowie')).toBe(true);
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.getByText('Pobrany')).toBeInTheDocument();
    expect(screen.getByText('Zgłoszona usterka')).toBeInTheDocument();
    expect(screen.getByText(/Rysa na obudowie/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Zamknij zgłoszenie' })).not.toBeInTheDocument();
  });
  it('OD: czas względny i data lokalna; historia: „… temu” z datą w podpowiedzi', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const checkedOut = new Date(2026, 11, 7, 22, 40);
      vi.setSystemTime(checkedOut);
      expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
      vi.setSystemTime(new Date(2026, 11, 9, 14, 30));
      const at = useGearStore.getState().data.loans.at(-1)!.checkedOutAt;
      render(<AssetCard assetId="GR-0001" />);
      const since = screen.getByText('OD').nextElementSibling!;
      expect(since).toHaveTextContent('2 dni · 7.12, 22:40');
      const log = screen.getByRole('heading', { name: 'HISTORIA' }).parentElement!;
      const time = within(log).getByText('2 dni temu');
      expect(time).toHaveAttribute('title', formatTime(at));
      expect(time).toHaveAttribute('datetime', at);
    } finally {
      vi.useRealTimers();
    }
  });

  it('nagłówek: miniatura kategorii; MIEJSCE: regał jak w scenie i miejsce', () => {
    const { container } = render(<AssetCard assetId="GR-0001" />);
    expect(container.querySelector('.asset-card__head img.gear-thumb')).toHaveAttribute('src', '/gear/camera.png');
    expect(screen.getByText('MIEJSCE').nextElementSibling).toHaveTextContent('REGAŁ A · A·2·1');
    // Free gear: no „TRZYMA / OD” cells (they would only say „—”).
    expect(screen.queryByText('TRZYMA')).toBeNull();
    expect(screen.queryByText('OD')).toBeNull();
  });

  it('pobrany: TRZYMA i OD wracają z osobą i czasem', async () => {
    expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.getByText('TRZYMA').nextElementSibling).toHaveTextContent('Kuba');
    expect(screen.getByText('OD').nextElementSibling!.querySelector('time')).not.toBeNull();
  });

  it('w panelu na telefonie fokus z innego widoku trafia na tytuł panelu (nagłówek karty jest tam ukryty)', () => {
    const sheet = document.createElement('div');
    sheet.className = 'bottom-sheet';
    sheet.innerHTML = '<h2 class="bottom-sheet__title" tabindex="-1">Sony FX3</h2>';
    document.body.appendChild(sheet);
    requestCardFocus('asset:GR-0001');
    render(<AssetCard assetId="GR-0001" />, { container: sheet.appendChild(document.createElement('div')) });
    expect(sheet.querySelector('.bottom-sheet__title')).toHaveFocus();
    sheet.remove();
  });

  it('historia: osoba · co (rzeczownik, bez form rodzajowych)', async () => {
    expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    render(<AssetCard assetId="GR-0001" />);
    const log = screen.getByRole('heading', { name: 'HISTORIA' }).parentElement!;
    expect(within(log).getByRole('listitem')).toHaveTextContent(/Kuba · pobranie/);
  });
  it('returns focus to the opener on cancel and to the status message after success', async () => {
    const user = userEvent.setup();
    render(<AssetCard assetId="GR-0001" />);
    const opener = screen.getByRole('button', { name: 'Pobierz' });
    await user.click(opener);
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
    await user.click(opener);
    await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    expect(screen.getByRole('status')).toHaveFocus();
  });
});

describe('AssetCard — katalog (admin)', () => {
  const asAdmin = () => act(() => useGearStore.getState().setCurrentUser('u-admin'));

  it('członek nie widzi Edytuj ani Wycofaj z użytku', () => {
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.queryByRole('button', { name: 'Edytuj' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Wycofaj z użytku' })).not.toBeInTheDocument();
  });

  it('Edytuj wypełnia formularz; zmiana rodzaju aktualizuje kartę', async () => {
    const user = userEvent.setup();
    asAdmin();
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.getByText('Kamera')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edytuj' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('EDYCJA SPRZĘTU');
    expect(within(dialog).getByLabelText('Nazwa')).toHaveValue('Sony FX3');
    await user.selectOptions(within(dialog).getByLabelText('Rodzaj'), 'lens');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz zmiany' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Obiektyw')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Zapisano zmiany.');
    expect(useGearStore.getState().data.assets[0].category).toBe('lens');
  });

  it('Wycofaj z użytku pyta o potwierdzenie; „Anuluj” nic nie zmienia', async () => {
    const user = userEvent.setup();
    asAdmin();
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Wycofaj z użytku' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Sony FX3');
    await user.click(within(dialog).getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(useGearStore.getState().data.assets[0].status).toBe('AVAILABLE');
  });

  it('potwierdzone wycofanie: status Wycofany, slot —, komunikat, bez akcji', async () => {
    const user = userEvent.setup();
    asAdmin();
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Wycofaj z użytku' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Wycofaj' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(useGearStore.getState().data.assets[0]).toMatchObject({ status: 'ARCHIVED', homeSlotId: null });
    expect(screen.getByText('Wycofany')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Wycofano z użytku.');
    expect(toasts()).toEqual(['Wycofano z użytku: Sony FX3']);
    for (const name of ['Edytuj', 'Wycofaj z użytku', 'Pobierz', 'Zgłoś usterkę']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('pobrany sprzęt ma Edytuj, ale nie Wycofaj z użytku', () => {
    asAdmin();
    act(() => { useGearStore.getState().checkoutAsset('GR-0001'); });
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.getByRole('button', { name: 'Edytuj' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Wycofaj z użytku' })).not.toBeInTheDocument();
  });
});

describe('AssetCard — akcja asynchroniczna (online)', () => {
  function pending() {
    let resolve!: (ok: boolean) => void;
    const promise = new Promise<boolean>((r) => { resolve = r; });
    return { promise, resolve };
  }

  it('Zamknij zgłoszenie jest nieaktywne w trakcie oczekiwania; błąd sieci pokazuje alert bez sukcesu', async () => {
    const user = userEvent.setup();
    await useGearStore.getState().reportIssue('GR-0001', 'Pęknięty bagnet');
    useGearStore.getState().setCurrentUser('u-admin');
    const call = pending();
    useGearStore.setState({ resolveIssue: () => call.promise });
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Zamknij zgłoszenie' }));
    expect(screen.getByRole('button', { name: 'Zamknij zgłoszenie' })).toBeDisabled();
    await act(async () => {
      useGearStore.setState({ lastError: 'NETWORK' });
      call.resolve(false);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(errorMessage.NETWORK);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(toasts()).toEqual([]);
    expect(screen.getByRole('button', { name: 'Zamknij zgłoszenie' })).toBeEnabled();
    useGearStore.setState({ resolveIssue: () => Promise.resolve(true) });
    await user.click(screen.getByRole('button', { name: 'Zamknij zgłoszenie' }));
    expect(toasts()).toEqual(['Zamknięto zgłoszenie: Sony FX3']);
  });

  it('wycofanie czeka na wynik: komunikat sukcesu dopiero po rozstrzygnięciu', async () => {
    const user = userEvent.setup();
    useGearStore.getState().setCurrentUser('u-admin');
    const call = pending();
    useGearStore.setState({ archiveAsset: () => call.promise });
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Wycofaj z użytku' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Wycofaj' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await act(async () => call.resolve(true));
    expect(screen.getByRole('status')).toHaveTextContent('Wycofano z użytku.');
  });
});

describe('AssetCard — operationId zamknięcia zgłoszenia', () => {
  it('po NETWORK ponowienie używa tego samego operationId; po sukcesie nowy', async () => {
    const user = userEvent.setup();
    await useGearStore.getState().reportIssue('GR-0001', 'Pęknięty bagnet');
    useGearStore.getState().setCurrentUser('u-admin');
    const ops: (string | undefined)[] = [];
    let result = false;
    useGearStore.setState({
      resolveIssue: (_id, op) => {
        ops.push(op);
        if (!result) useGearStore.setState({ lastError: 'NETWORK' });
        return Promise.resolve(result);
      },
    });
    render(<AssetCard assetId="GR-0001" />);
    const button = () => screen.getByRole('button', { name: 'Zamknij zgłoszenie' });
    await user.click(button());
    await user.click(button());
    expect(ops).toHaveLength(2);
    expect(ops[1]).toBe(ops[0]);
    result = true;
    await user.click(button());
    await user.click(button());
    expect(ops[2]).toBe(ops[0]);
    expect(ops[3]).not.toBe(ops[2]);
  });
  it('nowe zgłoszenie (inne id) dostaje nowy operationId', async () => {
    const user = userEvent.setup();
    await useGearStore.getState().reportIssue('GR-0001', 'Pęknięty bagnet');
    useGearStore.getState().setCurrentUser('u-admin');
    const ops: (string | undefined)[] = [];
    useGearStore.setState({
      resolveIssue: (_id, op) => {
        ops.push(op);
        useGearStore.setState({ lastError: 'NETWORK' });
        return Promise.resolve(false);
      },
    });
    render(<AssetCard assetId="GR-0001" />);
    await user.click(screen.getByRole('button', { name: 'Zamknij zgłoszenie' }));
    act(() => useGearStore.setState((s) => ({
      data: { ...s.data, issues: s.data.issues.map((i) => ({ ...i, id: 'iss-other' })) },
    })));
    await user.click(screen.getByRole('button', { name: 'Zamknij zgłoszenie' }));
    expect(ops).toHaveLength(2);
    expect(ops[1]).not.toBe(ops[0]);
  });
});

describe('AssetCard — były członek', () => {
  it('TRZYMA osoby spoza listy członków to „Były uczestnik zespołu”', async () => {
    await useGearStore.getState().checkoutAsset('GR-0001');
    act(() => useGearStore.setState((s) => ({ data: { ...s.data, loans: s.data.loans.map((l) => ({ ...l, borrowerId: 'u-gone' })) } })));
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.getByText('TRZYMA').nextElementSibling).toHaveTextContent('Były uczestnik zespołu');
  });
});

describe('AssetCard — usunięty użytkownik', () => {
  it('pożyczka z borrowerId null: TRZYMA i autor notatki to „Usunięty użytkownik”, bez wyjątku', async () => {
    await useGearStore.getState().checkoutAsset('GR-0001', { note: 'dla Kasi' });
    act(() => useGearStore.setState((s) => ({ data: { ...s.data, loans: s.data.loans.map((l) => ({ ...l, borrowerId: null, noteUpdatedBy: null })) } })));
    render(<AssetCard assetId="GR-0001" />);
    expect(screen.getByText('TRZYMA').nextElementSibling).toHaveTextContent('Usunięty użytkownik');
    expect(screen.getByText(/zmieniona/)).toHaveTextContent('Usunięty użytkownik');
  });
});

describe('AssetCard — operationId wycofania', () => {
  it('po NETWORK ponowne potwierdzenie używa tego samego operationId; po sukcesie nowy', async () => {
    const user = userEvent.setup();
    useGearStore.getState().setCurrentUser('u-admin');
    const ops: (string | undefined)[] = [];
    let result = false;
    useGearStore.setState({
      archiveAsset: (_id, op) => {
        ops.push(op);
        if (!result) useGearStore.setState({ lastError: 'NETWORK' });
        return Promise.resolve(result);
      },
    });
    render(<AssetCard assetId="GR-0001" />);
    const archive = async () => {
      await user.click(screen.getByRole('button', { name: 'Wycofaj z użytku' }));
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Wycofaj' }));
    };
    await archive();
    await archive();
    expect(ops[1]).toBe(ops[0]);
    result = true;
    await archive();
    expect(ops[2]).toBe(ops[0]);
    await archive();
    expect(ops[3]).not.toBe(ops[2]);
  });
});

describe('AssetCard — notatka', () => {
  const noteBlock = () => screen.getByRole('group', { name: 'NOTATKA' });

  it('pobrany z notatką: blok NOTATKA z treścią (nowe linie) i podpisem', async () => {
    expect(await useGearStore.getState().checkoutAsset('GR-0001', { note: 'Dla Kasi\nTel. 555 120 330' })).toBe(true);
    render(<AssetCard assetId="GR-0001" />);
    const loan = useGearStore.getState().data.loans.find((l) => l.assetId === 'GR-0001' && !l.returnedAt)!;
    const text = within(noteBlock()).getByText((_, el) => el?.textContent === 'Dla Kasi\nTel. 555 120 330' && el.tagName === 'P');
    expect(text).toBeInTheDocument();
    expect(noteBlock()).toHaveTextContent(`zmieniona ${formatTime(loan.noteUpdatedAt!)} · Kuba`);
    expect(within(noteBlock()).getByRole('button', { name: 'Edytuj notatkę' })).toBeInTheDocument();
  });

  it('pobrany bez notatki: Brak notatki. i Dodaj notatkę', async () => {
    expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    render(<AssetCard assetId="GR-0001" />);
    expect(noteBlock()).toHaveTextContent('Brak notatki.');
    expect(within(noteBlock()).getByRole('button', { name: 'Dodaj notatkę' })).toBeInTheDocument();
    expect(noteBlock()).not.toHaveTextContent('zmieniona');
  });

  it('przycisk widzi admin, a inny członek nie (widzi samą notatkę)', async () => {
    useGearStore.getState().setCurrentUser('u-admin');
    expect(await useGearStore.getState().checkoutAsset('GR-0001', { note: 'Dla Kasi' })).toBe(true);
    const { unmount } = render(<AssetCard assetId="GR-0001" />);
    expect(within(noteBlock()).getByRole('button', { name: 'Edytuj notatkę' })).toBeInTheDocument();
    unmount();
    act(() => useGearStore.getState().setCurrentUser('u-member'));
    // Ola (admin) is the borrower; Kuba is just another member.
    render(<AssetCard assetId="GR-0001" />);
    expect(noteBlock()).toHaveTextContent('Dla Kasi');
    expect(within(noteBlock()).queryByRole('button')).toBeNull();
  });

  it('admin widzi przycisk także przy cudzym pobraniu', async () => {
    expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    act(() => useGearStore.getState().setCurrentUser('u-admin'));
    render(<AssetCard assetId="GR-0001" />);
    expect(within(noteBlock()).getByRole('button', { name: 'Dodaj notatkę' })).toBeInTheDocument();
  });

  it('dostępny sprzęt nie ma bloku; ponowne pobranie nie pokazuje starej notatki', async () => {
    const s = useGearStore.getState;
    expect(await s().checkoutAsset('GR-0001', { note: 'Stara notatka' })).toBe(true);
    expect(await s().returnAsset('GR-0001', { condition: 'OK' })).toBe(true);
    const { unmount } = render(<AssetCard assetId="GR-0001" />);
    expect(screen.queryByRole('group', { name: 'NOTATKA' })).toBeNull();
    unmount();
    s().setCurrentUser('u-admin');
    expect(await s().checkoutAsset('GR-0001')).toBe(true);
    render(<AssetCard assetId="GR-0001" />);
    expect(noteBlock()).toHaveTextContent('Brak notatki.');
    expect(within(noteBlock()).queryByText('Stara notatka')).toBeNull(); // history may still show it
  });

  it('Edytuj notatkę otwiera okno, zapis zamyka je i karta pokazuje nową treść', async () => {
    const user = userEvent.setup();
    expect(await useGearStore.getState().checkoutAsset('GR-0001', { note: 'Dla Kasi' })).toBe(true);
    render(<AssetCard assetId="GR-0001" />);
    await user.click(within(noteBlock()).getByRole('button', { name: 'Edytuj notatkę' }));
    const dialog = screen.getByRole('dialog', { name: 'NOTATKA · Sony FX3' });
    const field = within(dialog).getByLabelText('Notatka');
    await user.clear(field);
    await user.type(field, 'Dla Kasi, do piątku');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(noteBlock()).toHaveTextContent('Dla Kasi, do piątku');
  });
});

describe('AssetCard — historia notatek', () => {
  it('etykiety i treści notatek w historii karty', () => {
    const base = useGearStore.getInitialState().data;
    const mk = (id: string, action: 'CHECKOUT' | 'LOAN_NOTE_UPDATED', payload: Record<string, unknown>) => ({
      id, assetId: 'GR-0001', actorId: 'u-kuba', action, occurredAt: `2026-12-01T10:0${id}:00.000Z`, operationId: `op${id}`, payload,
    });
    useGearStore.setState({
      data: {
        ...base,
        events: [
          mk('1', 'CHECKOUT', { note: 'pierwsza' }),
          mk('2', 'LOAN_NOTE_UPDATED', { loanId: 'l', before: 'pierwsza', after: 'druga' }),
          mk('3', 'LOAN_NOTE_UPDATED', { loanId: 'l', before: 'druga', after: null }),
        ],
      },
    });
    const { container } = render(<AssetCard assetId="GR-0001" />);
    const log = container.querySelector('.asset-card__log') as HTMLElement;
    expect(log).toHaveTextContent('zmiana notatki');
    expect(log).toHaveTextContent('usunięcie notatki');
    expect(log.querySelectorAll('del')).toHaveLength(2);
    expect(log.querySelectorAll('.note-quote').length).toBe(4);
  });
});

describe('AssetCard — fokus na żądanie (cardFocus)', () => {
  it('a focus request for the card already open is taken at once: heading focused, nothing left pending', () => {
    act(() => useGearStore.getState().focusAsset('GR-0001'));
    render(<AssetCard assetId="GR-0001" />);
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).not.toHaveFocus();
    act(() => {
      requestCardFocus('asset:GR-0001');
      useGearStore.getState().focusAsset('GR-0001');
    });
    expect(heading).toHaveFocus();
    // A later open (list row, search) must not find a stale request.
    expect(takeCardFocus('asset:GR-0001')).toBe(false);
  });
});
