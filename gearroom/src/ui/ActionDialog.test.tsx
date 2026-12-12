import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { slotsFor } from '../domain/fixtureTypes';
import type { Asset, Fixture } from '../domain/types';
import { errorMessage, useGearStore } from '../store/useGearStore';
import { ActionDialog, type DialogAction } from './ActionDialog';
import { BottomSheet } from './BottomSheet';
import { toastText, useToastStore } from './toast/toastStore';

/** Toasts on screen, as plain sentences (with the tone of each). */
const toasts = () => useToastStore.getState().toasts.map((t) => (t.tone ? `${t.tone}: ${toastText(t)}` : toastText(t)));

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
});

interface HarnessProps {
  action: DialogAction;
  onClose?: () => void;
  onDone?: (message: string) => void;
  closeOnDone?: boolean;
}

function Harness({ action, onClose = () => {}, onDone = () => {}, closeOnDone = true }: HarnessProps) {
  const [current, setCurrent] = useState<DialogAction | null>(null);
  return (
    <>
      <button type="button" onClick={() => setCurrent(action)}>Otwórz</button>
      <ActionDialog
        action={current}
        assetId="GR-0001"
        onClose={() => {
          onClose();
          setCurrent(null);
        }}
        onDone={(message) => {
          onDone(message);
          if (closeOnDone) setCurrent(null);
        }}
      />
    </>
  );
}

const asset = () => useGearStore.getState().data.assets.find((a) => a.id === 'GR-0001')!;

async function open(props: HarnessProps) {
  const user = userEvent.setup();
  render(<Harness {...props} />);
  await user.click(screen.getByRole('button', { name: 'Otwórz' }));
  return user;
}

describe('ActionDialog', () => {
  it('natywne zamknięcie okienka wywołuje onClose raz', () => {
    const onClose = vi.fn();
    render(<ActionDialog action="checkout" assetId="GR-0001" onClose={onClose} onDone={vi.fn()} />);
    const dlg = screen.getByRole('dialog');
    dlg.removeAttribute('open');
    fireEvent(dlg, new Event('close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('checkout: pokazuje POBRANIE, nazwę, kod i fokus na Potwierdź pobranie', async () => {
    await open({ action: 'checkout' });
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('open');
    expect(dialog).toHaveTextContent('POBRANIE');
    expect(dialog).toHaveTextContent('Sony FX3');
    expect(dialog).toHaveTextContent('GR-0001');
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Potwierdź pobranie' }));
  });

  describe('checkout: notatka', () => {
    const spy = () => {
      const checkoutAsset = vi.fn(async () => true);
      useGearStore.setState({ checkoutAsset });
      return checkoutAsset;
    };

    it('bez kodu kreskowego, z polem notatki, podpowiedzią i licznikiem', async () => {
      const user = await open({ action: 'checkout' });
      const dialog = screen.getByRole('dialog');
      expect(dialog.querySelector('svg')).toBeNull();
      const field = within(dialog).getByLabelText(/Notatka \(opcjonalnie\)/);
      expect(field.tagName).toBe('TEXTAREA');
      expect(dialog).toHaveTextContent('Np. dla kogo, do kiedy, kontakt. Bierzesz dla siebie? Zostaw puste.');
      expect(dialog).toHaveTextContent('0 / 200');
      expect(document.activeElement).not.toBe(field);
      await user.type(field, 'Dla Kasi');
      expect(dialog).toHaveTextContent('8 / 200');
    });

    it('fokus startowy zostaje na Potwierdź pobranie', async () => {
      await open({ action: 'checkout' });
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    });

    it('bez notatki: checkoutAsset(id, { note: undefined }, opId)', async () => {
      const checkoutAsset = spy();
      const user = await open({ action: 'checkout' });
      await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
      expect(checkoutAsset).toHaveBeenCalledWith('GR-0001', { note: undefined }, expect.any(String));
    });

    it('z notatką: przekazuje ją (przycięta)', async () => {
      const checkoutAsset = spy();
      const user = await open({ action: 'checkout' });
      await user.type(screen.getByLabelText(/Notatka \(opcjonalnie\)/), '  Dla Kasi ');
      await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
      expect(checkoutAsset).toHaveBeenCalledWith('GR-0001', { note: 'Dla Kasi' }, expect.any(String));
    });

    it('powyżej 200 punktów kodowych: błąd, aria-invalid i nieaktywne potwierdzenie', async () => {
      const checkoutAsset = spy();
      await open({ action: 'checkout' });
      const field = screen.getByLabelText(/Notatka \(opcjonalnie\)/);
      fireEvent.change(field, { target: { value: '😀'.repeat(200) } });
      expect(field).toHaveAttribute('aria-invalid', 'false');
      expect(screen.getByRole('button', { name: 'Potwierdź pobranie' })).toBeEnabled();
      fireEvent.change(field, { target: { value: '😀'.repeat(201) } });
      expect(field).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByRole('dialog')).toHaveTextContent('201 / 200');
      expect(screen.getByRole('button', { name: 'Potwierdź pobranie' })).toBeDisabled();
      expect(checkoutAsset).not.toHaveBeenCalled();
    });
  });

  it('checkout: potwierdzenie wywołuje onDone(\'Pobrano.\') i zmienia status', async () => {
    const onDone = vi.fn();
    const user = await open({ action: 'checkout', onDone });
    await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    expect(onDone).toHaveBeenCalledWith('Pobrano.');
    expect(asset().status).toBe('CHECKED_OUT');
    expect(toasts()).toEqual(['Pobrano Sony FX3']);
  });

  it('podwójny klik Potwierdź tworzy jedno wypożyczenie', async () => {
    const onDone = vi.fn();
    // The dialog stays open after success so the second click really reaches the button.
    const user = await open({ action: 'checkout', onDone, closeOnDone: false });
    await user.dblClick(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    expect(useGearStore.getState().data.loans.length).toBe(1);
    // Same operationId on both clicks: the second one is a duplicate (ok), not NOT_AVAILABLE.
    expect(useGearStore.getState().lastError).toBeNull();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('błąd zostawia okienko otwarte', async () => {
    const onDone = vi.fn();
    // The server refuses (e.g. a race the client could not see yet).
    useGearStore.setState({
      checkoutAsset: async () => {
        useGearStore.setState({ lastError: 'NOT_AVAILABLE' });
        return false;
      },
    });
    const user = await open({ action: 'checkout', onDone });
    await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('alert')).toHaveTextContent(errorMessage.NOT_AVAILABLE);
    expect(onDone).not.toHaveBeenCalled();
    expect(dialog).toHaveAttribute('open');
    expect(toasts()).toEqual([]);
  });

  it('zwrot: Wymaga uwagi + opis → onDone(\'Zwrot zapisany.\')', async () => {
    useGearStore.getState().setCurrentUser('u-admin');
    expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    const onDone = vi.fn();
    const user = await open({ action: 'return', onDone });
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('ZWROT');
    expect(dialog).toHaveTextContent('TRZYMA');
    expect(document.activeElement).toBe(within(dialog).getByLabelText('Bez uwag'));
    expect((within(dialog).getByRole('combobox', { name: 'Slot' }) as HTMLSelectElement).value).toBe('A-2-1');
    await user.click(within(dialog).getByLabelText('Wymaga uwagi'));
    await user.type(within(dialog).getByLabelText('Opis'), 'Zarysowany obiektyw');
    await user.click(within(dialog).getByRole('button', { name: 'Potwierdź zwrot' }));
    expect(onDone).toHaveBeenCalledWith('Zwrot zapisany.');
    expect(toasts()).toEqual(['Zwrócono Sony FX3 na A·2·1']);
    expect(asset().status).toBe('NEEDS_ATTENTION');
    expect(useGearStore.getState().data.issues.some((i) => i.description.includes('Zarysowany obiektyw'))).toBe(true);
  });

  it('zwrot (admin): lista slotów tylko pasujących do kategorii', async () => {
    const hanger: Fixture = { id: 'F-H', type: 'hanger', prefix: 'H', label: 'WIESZAK H', x: 1.25, z: -2.85, rotation: 0 };
    const d = useGearStore.getState().data;
    const stand: Asset = { id: 'GR-0009', assetCode: 'GR-0009', name: 'Statyw', category: 'light_stand', homeSlotId: 'H-1-2', lastSlotId: 'H-1-2', status: 'AVAILABLE', version: 1 };
    useGearStore.setState({ data: { ...d, fixtures: [...d.fixtures, hanger], slots: [...d.slots, ...slotsFor(hanger)], assets: [...d.assets, stand] } });
    useGearStore.getState().setCurrentUser('u-admin');
    expect(await useGearStore.getState().checkoutAsset('GR-0009')).toBe(true);
    render(<ActionDialog action="return" assetId="GR-0009" onClose={() => {}} onDone={() => {}} />);
    const select = within(screen.getByRole('dialog')).getByRole('combobox', { name: 'Slot' }) as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(['H-1-1', 'H-1-2', 'H-1-3', 'H-1-4', 'H-1-5', 'H-1-6']);
    expect(select.value).toBe('H-1-2');
  });

  it('zwrot: członek nie widzi wyboru slotu', async () => {
    expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    await open({ action: 'return' });
    expect(within(screen.getByRole('dialog')).queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('zwrot: błąd zostawia wpisany opis', async () => {
    expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    const onDone = vi.fn();
    const user = await open({ action: 'return', onDone });
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByLabelText('Wymaga uwagi'));
    await user.type(within(dialog).getByLabelText('Opis'), 'Luźny bagnet');
    // The server refuses (a race the client could not see yet).
    useGearStore.setState({
      returnAsset: async () => {
        useGearStore.setState({ lastError: 'NO_ACTIVE_LOAN' });
        return false;
      },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Potwierdź zwrot' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(errorMessage.NO_ACTIVE_LOAN);
    expect(within(dialog).getByLabelText('Opis')).toHaveValue('Luźny bagnet');
    expect(onDone).not.toHaveBeenCalled();
    expect(dialog).toHaveAttribute('open');
  });

  it('usterka: Wyślij zgłoszenie nieaktywny przy pustym/spacjach', async () => {
    const onDone = vi.fn();
    const user = await open({ action: 'report', onDone });
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('ZGŁOSZENIE USTERKI');
    const field = within(dialog).getByLabelText('Opis');
    expect(document.activeElement).toBe(field);
    const send = within(dialog).getByRole('button', { name: 'Wyślij zgłoszenie' });
    expect(send).toBeDisabled();
    await user.type(field, '   ');
    expect(send).toBeDisabled();
    await user.type(field, 'Brak matrycy');
    expect(send).toBeEnabled();
    await user.click(send);
    expect(onDone).toHaveBeenCalledWith('Zgłoszenie wysłane.');
    expect(toasts()).toEqual(['attention: Zgłoszono usterkę: Sony FX3']);
    expect(useGearStore.getState().data.issues.some((i) => i.description.includes('Brak matrycy'))).toBe(true);
  });

  it('Anuluj → onClose i fokus wraca na przycisk Otwórz', async () => {
    const onClose = vi.fn();
    const user = await open({ action: 'checkout', onClose });
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Otwórz' })).toHaveFocus();
  });

  it('nie rzuca, gdy element do powrotu fokusu zniknął', async () => {
    const user = userEvent.setup();
    function Vanishing() {
      const [action, setAction] = useState<DialogAction | null>(null);
      const [opener, setOpener] = useState(true);
      return (
        <>
          {opener && <button type="button" onClick={() => { setAction('checkout'); setOpener(false); }}>Otwórz</button>}
          <ActionDialog action={action} assetId="GR-0001" onClose={() => setAction(null)} onDone={() => setAction(null)} />
        </>
      );
    }
    render(<Vanishing />);
    await user.click(screen.getByRole('button', { name: 'Otwórz' }));
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Escape (zdarzenie cancel) → onClose', async () => {
    const onClose = vi.fn();
    await open({ action: 'checkout', onClose });
    const cancel = new Event('cancel', { cancelable: true });
    fireEvent(screen.getByRole('dialog'), cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('klik w tło → onClose, klik w treść nie zamyka', async () => {
    const onClose = vi.fn();
    const user = await open({ action: 'checkout', onClose });
    await user.click(screen.getByText('POBRANIE · Sony FX3'));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('nie pokazuje starego błędu ze store przy otwarciu', async () => {
    const clearError = vi.fn();
    // act() flushes the opening effect's clearError, which would hide a first-paint alert; neutralise it
    // so the test sees what the dialog renders while a stale error is still in the store.
    useGearStore.setState({ lastError: 'NOT_AVAILABLE', clearError });
    await open({ action: 'checkout' });
    expect(clearError).toHaveBeenCalled();
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('przeciągnięcie z pola opisu na tło nie zamyka okienka', async () => {
    const onClose = vi.fn();
    const user = await open({ action: 'report', onClose });
    const dialog = screen.getByRole('dialog');
    const field = within(dialog).getByLabelText('Opis');
    await user.type(field, 'Rysa');
    fireEvent.mouseDown(field);
    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog).toHaveAttribute('open');
    expect(field).toHaveValue('Rysa');
    fireEvent.mouseDown(dialog);
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ponowne otwarcie: czysty formularz i nowe operationId', async () => {
    const user = userEvent.setup();
    function Both() {
      const [action, setAction] = useState<DialogAction | null>(null);
      return (
        <>
          <button type="button" onClick={() => setAction('report')}>Usterka</button>
          <button type="button" onClick={() => setAction('checkout')}>Pobierz</button>
          <ActionDialog action={action} assetId="GR-0001" onClose={() => setAction(null)} onDone={() => setAction(null)} />
        </>
      );
    }
    render(<Both />);
    await user.click(screen.getByRole('button', { name: 'Usterka' }));
    await user.type(screen.getByLabelText('Opis'), 'Rysa');
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    await user.click(screen.getByRole('button', { name: 'Usterka' }));
    expect(screen.getByLabelText('Opis')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));

    await user.click(screen.getByRole('button', { name: 'Pobierz' }));
    await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    expect(useGearStore.getState().data.loans.length).toBe(1);
    act(() => {
      useGearStore.getState().returnAsset('GR-0001', { condition: 'OK' });
    });
    // A reused operationId would be treated as a duplicate and create no second loan.
    await user.click(screen.getByRole('button', { name: 'Pobierz' }));
    await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    expect(useGearStore.getState().data.loans.length).toBe(2);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Escape w okienku nie zamyka BottomSheet', async () => {
    const sheetClose = vi.fn();
    const user = userEvent.setup();
    render(
      <BottomSheet open onClose={sheetClose} title="Sony FX3">
        <Harness action="report" />
      </BottomSheet>,
    );
    await user.click(screen.getByRole('button', { name: 'Otwórz' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.keyDown(within(dialog).getByLabelText('Opis'), { key: 'Escape' });
    // BottomSheet already ignores Escape from form fields, so also check a non-editable target.
    fireEvent.keyDown(within(dialog).getByRole('button', { name: 'Anuluj' }), { key: 'Escape' });
    expect(sheetClose).not.toHaveBeenCalled();
  });
});

/** A store action that stays pending until the test resolves it (an RPC in flight). */
function pending() {
  let resolve!: (ok: boolean) => void;
  const promise = new Promise<boolean>((r) => { resolve = r; });
  return { promise, resolve };
}

describe('ActionDialog — akcja asynchroniczna (online)', () => {
  it('w trakcie oczekiwania przyciski są nieaktywne, po sukcesie okno się zamyka', async () => {
    const onDone = vi.fn();
    const call = pending();
    useGearStore.setState({ checkoutAsset: () => call.promise });
    const user = await open({ action: 'checkout', onDone });
    await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    expect(screen.getByRole('button', { name: 'Potwierdź pobranie' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Anuluj' })).toBeDisabled();
    expect(onDone).not.toHaveBeenCalled();
    await act(async () => call.resolve(true));
    expect(onDone).toHaveBeenCalledWith('Pobrano.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('klik w tło w trakcie oczekiwania nic nie robi; po sukcesie onDone (komunikat nie ginie)', async () => {
    const onDone = vi.fn();
    const onClose = vi.fn();
    const call = pending();
    useGearStore.setState({ checkoutAsset: () => call.promise });
    const user = await open({ action: 'checkout', onDone, onClose });
    await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    await user.click(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => call.resolve(true));
    expect(onDone).toHaveBeenCalledWith('Pobrano.');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('brak sieci: okno zostaje otwarte z komunikatem i wpisanym opisem, przycisk znów aktywny', async () => {
    const onDone = vi.fn();
    const call = pending();
    const ops: (string | undefined)[] = [];
    useGearStore.setState({
      reportIssue: (_id, _d, op) => {
        ops.push(op);
        return call.promise;
      },
    });
    const user = await open({ action: 'report', onDone });
    await user.type(screen.getByLabelText('Opis'), 'Pęknięty bagnet');
    await user.click(screen.getByRole('button', { name: 'Wyślij zgłoszenie' }));
    expect(screen.getByRole('button', { name: 'Wyślij zgłoszenie' })).toBeDisabled();
    await act(async () => {
      useGearStore.setState({ lastError: 'NETWORK' });
      call.resolve(false);
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Brak połączenia z serwerem. Spróbuj ponownie.');
    expect(screen.getByLabelText('Opis')).toHaveValue('Pęknięty bagnet');
    expect(screen.getByRole('button', { name: 'Wyślij zgłoszenie' })).toBeEnabled();
    expect(onDone).not.toHaveBeenCalled();
    // A retry reuses the same operationId, so a request that did reach the server is not applied twice.
    useGearStore.setState({ reportIssue: (_id, _d, op) => { ops.push(op); return Promise.resolve(false); } });
    await user.click(screen.getByRole('button', { name: 'Wyślij zgłoszenie' }));
    expect(ops).toHaveLength(2);
    expect(ops[1]).toBe(ops[0]);
  });
});

describe('ActionDialog — były członek', () => {
  it('zwrot: TRZYMA osoby spoza listy członków to „Były uczestnik zespołu”', async () => {
    await useGearStore.getState().checkoutAsset('GR-0001');
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.setState((s) => ({ data: { ...s.data, loans: s.data.loans.map((l) => ({ ...l, borrowerId: 'u-gone' })) } }));
    });
    render(<ActionDialog action="return" assetId="GR-0001" onClose={() => {}} onDone={() => {}} />);
    expect(screen.getByText('TRZYMA').nextElementSibling).toHaveTextContent('Były uczestnik zespołu');
  });
});

describe('ActionDialog — zmiana stanu na żywo', () => {
  const NOTICE = 'Ktoś właśnie zmienił stan tego sprzętu.';
  /** Someone else's change arriving through a reload: the store data is replaced while the dialog is open. */
  const remote = (patch: (d: ReturnType<typeof useGearStore.getState>['data']) => Partial<ReturnType<typeof useGearStore.getState>['data']>) =>
    act(() => useGearStore.setState((s) => ({ data: { ...s.data, ...patch(s.data) } })));
  const setStatus = (status: 'CHECKED_OUT' | 'AVAILABLE') =>
    remote((d) => ({ assets: d.assets.map((a) => (a.id === 'GR-0001' ? { ...a, status } : a)) }));

  it('pobranie: ktoś pobrał sprzęt → komunikat (status) i nieaktywne potwierdzenie; Anuluj zostaje', async () => {
    const onClose = vi.fn();
    const user = await open({ action: 'checkout', onClose });
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
    setStatus('CHECKED_OUT');
    expect(screen.getByText(NOTICE)).toHaveAttribute('role', 'status');
    expect(screen.getByRole('button', { name: 'Potwierdź pobranie' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('pobranie: sprzęt znów dostępny → komunikat znika, potwierdzenie aktywne', async () => {
    await open({ action: 'checkout' });
    setStatus('CHECKED_OUT');
    setStatus('AVAILABLE');
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Potwierdź pobranie' })).toBeEnabled();
  });

  it('zwrot: wypożyczenie zamknięte przez kogoś innego → komunikat, nieaktywne potwierdzenie, wpisany opis zostaje', async () => {
    expect(await useGearStore.getState().checkoutAsset('GR-0001')).toBe(true);
    const user = await open({ action: 'return' });
    await user.click(screen.getByLabelText('Wymaga uwagi'));
    await user.type(screen.getByLabelText('Opis'), 'rysa');
    remote((d) => ({
      loans: d.loans.map((l) => ({ ...l, returnedAt: new Date().toISOString() })),
      assets: d.assets.map((a) => (a.id === 'GR-0001' ? { ...a, status: 'AVAILABLE' as const } : a)),
    }));
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Potwierdź zwrot' })).toBeDisabled();
    expect(screen.getByLabelText('Opis')).toHaveValue('rysa');
  });

  it('usterka: ktoś zgłosił usterkę w międzyczasie → komunikat i nieaktywne wysłanie, tekst zostaje', async () => {
    const user = await open({ action: 'report' });
    await user.type(screen.getByLabelText('Opis'), 'nie działa');
    remote((d) => ({
      issues: [...d.issues, { id: 'i-x', assetId: 'GR-0001', reporterId: 'u-admin', description: 'x', status: 'OPEN' as const, createdAt: new Date().toISOString() }],
    }));
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wyślij zgłoszenie' })).toBeDisabled();
    expect(screen.getByLabelText('Opis')).toHaveValue('nie działa');
  });

  it('sprzęt zniknął → okno zostaje z komunikatem i przyciskiem Zamknij (nie znika po cichu)', async () => {
    const onClose = vi.fn();
    const user = await open({ action: 'checkout', onClose });
    remote((d) => ({ assets: d.assets.filter((a) => a.id !== 'GR-0001') }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(NOTICE)).toBeInTheDocument();
    expect(within(dialog).getByRole('heading')).toHaveTextContent('Sony FX3');
    expect(within(dialog).getByRole('button', { name: 'Potwierdź pobranie' })).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: 'Zamknij' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('własna udana akcja nie pokazuje komunikatu (okno otwarte po sukcesie)', async () => {
    const user = await open({ action: 'checkout', closeOnDone: false });
    await user.click(screen.getByRole('button', { name: 'Potwierdź pobranie' }));
    expect(asset().status).toBe('CHECKED_OUT');
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  });

  it('akcja niedozwolona już przy otwarciu: bez komunikatu (to nie jest zmiana na żywo)', () => {
    setStatus('CHECKED_OUT');
    render(<ActionDialog action="checkout" assetId="GR-0001" onClose={() => {}} onDone={() => {}} />);
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  });
});
