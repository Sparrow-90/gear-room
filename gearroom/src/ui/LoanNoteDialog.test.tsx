import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { LoanNoteDialog } from './LoanNoteDialog';
import './toast/toastSession';
import { toastText, useToastStore } from './toast/toastStore';

const store = useGearStore.getState;

/** Toasts on screen, as plain sentences (with the tone of each). */
const toasts = () => useToastStore.getState().toasts.map((t) => (t.tone ? `${t.tone}: ${toastText(t)}` : toastText(t)));

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
});

async function openWith(note?: string) {
  expect(await store().checkoutAsset('GR-0001', note === undefined ? undefined : { note })).toBe(true);
  const onClose = vi.fn();
  const user = userEvent.setup();
  render(<LoanNoteDialog assetId="GR-0001" onClose={onClose} />);
  return { user, onClose };
}
const dialog = () => screen.getByRole('dialog', { name: 'NOTATKA · Sony FX3' });
const field = () => within(dialog()).getByLabelText('Notatka');
const saveBtn = () => within(dialog()).getByRole('button', { name: 'Zapisz' });
const cancelBtn = () => within(dialog()).getByRole('button', { name: 'Anuluj' });
const confirmDlg = () => screen.getByRole('dialog', { name: 'NIEZAPISANE ZMIANY' });
const currentNote = () => store().data.loans.find((l) => l.assetId === 'GR-0001' && !l.returnedAt)?.note;

describe('LoanNoteDialog', () => {
  it('tytuł z nazwą i kodem, pole z obecną notatką, licznik, podpowiedź', async () => {
    await openWith('Dla Kasi');
    expect(dialog()).toHaveTextContent('GR-0001');
    expect(field()).toHaveValue('Dla Kasi');
    expect(field()).toHaveFocus();
    expect(dialog()).toHaveTextContent('8 / 200');
    expect(dialog()).toHaveTextContent('Puste pole usuwa notatkę. Zmiana trafi do historii.');
  });

  it('licznik liczy punkty kodowe; ponad 200 → za długa, aria-invalid i Zapisz nieaktywny', async () => {
    const { user } = await openWith();
    fireEvent.change(field(), { target: { value: '😀'.repeat(200) } });
    expect(dialog()).toHaveTextContent('200 / 200');
    expect(saveBtn()).toBeEnabled();
    fireEvent.change(field(), { target: { value: '😀'.repeat(201) } });
    expect(dialog()).toHaveTextContent('201 / 200 · za długa');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(saveBtn()).toBeDisabled();
    void user;
  });

  it('Zapisz nieaktywny bez zmiany (porównanie po normalizacji)', async () => {
    const { user } = await openWith('Dla Kasi');
    expect(saveBtn()).toBeDisabled();
    await user.type(field(), '   ');
    expect(saveBtn()).toBeDisabled();
    await user.type(field(), 'x');
    expect(saveBtn()).toBeEnabled();
  });

  it('zapis woła setLoanNote(assetId, tekst, op) i zamyka okno', async () => {
    const calls: [string, string, string | undefined][] = [];
    const { user, onClose } = await openWith('Dla Kasi');
    useGearStore.setState({
      setLoanNote: (id, note, op) => {
        calls.push([id, note, op]);
        return Promise.resolve(true);
      },
    });
    await user.clear(field());
    await user.type(field(), '  Dla Oli  ');
    await user.click(saveBtn());
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe('GR-0001');
    expect(calls[0][1]).toBe('Dla Oli');
    expect(typeof calls[0][2]).toBe('string');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(toasts()).toEqual(['Zapisano notatkę']);
  });

  it('wynik, który przyszedł po wylogowaniu, nie pokazuje toastu w następnej sesji', async () => {
    const { user } = await openWith('Dla Kasi');
    let resolve!: (ok: boolean) => void;
    useGearStore.setState({ setLoanNote: () => new Promise<boolean>((r) => { resolve = r; }) });
    await user.type(field(), '!');
    await user.click(saveBtn());
    // Signed out and someone else signed in while the request was in flight.
    act(() => useGearStore.setState({ mode: 'online', workspaceId: 'ws-2', currentUserId: 'u-other' }));
    await act(async () => resolve(true));
    expect(toasts()).toEqual([]);
  });

  it('pusty tekst zapisuje usunięcie notatki', async () => {
    const { user, onClose } = await openWith('Dla Kasi');
    await user.clear(field());
    expect(saveBtn()).toBeEnabled();
    await user.click(saveBtn());
    expect(currentNote()).toBeUndefined();
    expect(onClose).toHaveBeenCalled();
    expect(toasts()).toEqual(['Usunięto notatkę']);
  });

  it('Enter w polu robi nową linię i nie zapisuje', async () => {
    const { user, onClose } = await openWith('Dla Kasi');
    await user.type(field(), '{Enter}Tel. 555');
    expect(field()).toHaveValue('Dla Kasi\nTel. 555');
    expect(onClose).not.toHaveBeenCalled();
    expect(currentNote()).toBe('Dla Kasi');
  });

  it('po NETWORK ponowny zapis tej samej treści używa tego samego operationId', async () => {
    const ops: (string | undefined)[] = [];
    let ok = false;
    const { user, onClose } = await openWith('Dla Kasi');
    useGearStore.setState({
      setLoanNote: (_id, _note, op) => {
        ops.push(op);
        if (!ok) useGearStore.setState({ lastError: 'NETWORK' });
        return Promise.resolve(ok);
      },
    });
    await user.type(field(), '!');
    await user.click(saveBtn());
    expect(within(dialog()).getByRole('alert')).toBeInTheDocument();
    ok = true;
    await user.click(saveBtn());
    expect(ops[1]).toBe(ops[0]);
    expect(onClose).toHaveBeenCalled();
  });

  it('Anuluj bez zmiany zamyka od razu', async () => {
    const { user, onClose } = await openWith('Dla Kasi');
    await user.click(cancelBtn());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog', { name: 'NIEZAPISANE ZMIANY' })).toBeNull();
  });

  it('Anuluj przy zmianie pyta; Wróć do edycji zostawia, Odrzuć zmiany zamyka', async () => {
    const { user, onClose } = await openWith('Dla Kasi');
    await user.type(field(), '!');
    await user.click(cancelBtn());
    expect(within(confirmDlg()).getByText('Odrzucić zmiany?')).toBeInTheDocument();
    await user.click(within(confirmDlg()).getByRole('button', { name: 'Wróć do edycji' }));
    expect(screen.queryByRole('dialog', { name: 'NIEZAPISANE ZMIANY' })).toBeNull();
    expect(field()).toHaveValue('Dla Kasi!');
    expect(onClose).not.toHaveBeenCalled();
    await user.click(cancelBtn());
    await user.click(within(confirmDlg()).getByRole('button', { name: 'Odrzuć zmiany' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('z animacją: Odrzuć zmiany zamyka pytanie od razu i okno jednym wyjściem; fokus wraca na otwierający przycisk', async () => {
    const original = Element.prototype.animate;
    const exits: (() => void)[] = [];
    Element.prototype.animate = vi.fn((_frames: Keyframe[], opts: KeyframeAnimationOptions) => {
      let resolve!: () => void;
      const finished = new Promise<void>((r) => { resolve = r; });
      if (opts.fill === 'forwards' && !opts.pseudoElement) exits.push(resolve);
      return { finished, cancel: vi.fn() } as unknown as Animation;
    }) as unknown as typeof Element.prototype.animate;
    try {
      expect(await store().checkoutAsset('GR-0001', { note: 'Dla Kasi' })).toBe(true);
      const onClose = vi.fn();
      const user = userEvent.setup();
      function Opener() {
        const [open, setOpen] = useState(false);
        return (
          <>
            <button type="button" onClick={() => setOpen(true)}>Notatka</button>
            {open && <LoanNoteDialog assetId="GR-0001" onClose={() => { onClose(); setOpen(false); }} />}
          </>
        );
      }
      render(<Opener />);
      await user.click(screen.getByRole('button', { name: 'Notatka' }));
      await user.type(field(), '!');
      await user.click(cancelBtn());
      await user.click(within(confirmDlg()).getByRole('button', { name: 'Odrzuć zmiany' }));
      // The prompt is gone at once; only the note dialog plays its (single) exit.
      expect(screen.queryByRole('dialog', { name: 'NIEZAPISANE ZMIANY' })).toBeNull();
      expect(onClose).not.toHaveBeenCalled();
      expect(exits).toHaveLength(1);
      await act(async () => { exits.splice(0).forEach((f) => f()); });
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('dialog', { hidden: true })).toBeNull();
      expect(screen.getByRole('button', { name: 'Notatka' })).toHaveFocus();
    } finally {
      Element.prototype.animate = original;
    }
  });

  it('Escape przy zmianie pyta, bez zmiany zamyka', async () => {
    const { user, onClose } = await openWith('Dla Kasi');
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.type(field(), '!');
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    expect(confirmDlg()).toBeInTheDocument();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('zwrot w trakcie edycji: komunikat o zakończeniu wypożyczenia, tekst zostaje, Zapisz nieaktywny', async () => {
    const { user, onClose } = await openWith('Dla Kasi');
    await user.type(field(), '!');
    await act(async () => {
      expect(await store().returnAsset('GR-0001', { condition: 'OK' })).toBe(true);
    });
    expect(dialog()).toBeInTheDocument();
    expect(within(dialog()).getByRole('alert')).toHaveTextContent('To wypożyczenie już się zakończyło.');
    expect(saveBtn()).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();
    expect(field()).toHaveValue('Dla Kasi!');
  });

  it('zwrot i ponowne pobranie przez kogoś innego: okno nie śledzi nowego wypożyczenia', async () => {
    const calls: string[] = [];
    const { user } = await openWith('Dla Kasi');
    await act(async () => {
      expect(await store().returnAsset('GR-0001', { condition: 'OK' })).toBe(true);
      store().setCurrentUser('u-admin');
      expect(await store().checkoutAsset('GR-0001', { note: 'Nowa notatka Oli' })).toBe(true);
    });
    useGearStore.setState({
      setLoanNote: (_id, note) => {
        calls.push(note);
        return Promise.resolve(true);
      },
    });
    expect(field()).toHaveValue('Dla Kasi');
    expect(within(dialog()).getByRole('alert')).toHaveTextContent('To wypożyczenie już się zakończyło.');
    expect(saveBtn()).toBeDisabled();
    await user.type(field(), '!');
    expect(saveBtn()).toBeDisabled();
    fireEvent.submit(field().closest('form')!);
    expect(calls).toHaveLength(0);
  });

  it('Escape w trakcie zapisu nic nie robi (bez pytania, okno zostaje)', async () => {
    let resolve: (ok: boolean) => void = () => {};
    const { user, onClose } = await openWith('Dla Kasi');
    useGearStore.setState({ setLoanNote: () => new Promise<boolean>((r) => { resolve = r; }) });
    await user.type(field(), '!');
    await user.click(saveBtn());
    expect(saveBtn()).toBeDisabled();
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog', { name: 'NIEZAPISANE ZMIANY' })).toBeNull();
    expect(dialog()).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => resolve(true));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('NOT_BORROWER: własny tekst okna', async () => {
    store().setCurrentUser('u-admin');
    expect(await store().checkoutAsset('GR-0001', { note: 'Dla Kasi' })).toBe(true);
    store().setCurrentUser('u-member');
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<LoanNoteDialog assetId="GR-0001" onClose={onClose} />);
    await user.type(field(), '!');
    await user.click(saveBtn());
    expect(within(dialog()).getByRole('alert')).toHaveTextContent(
      'Tylko osoba, która pobrała, lub administrator może zmienić notatkę.',
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(toasts()).toEqual([]);
  });

  it('nie pokazuje starego błędu ze store przy otwarciu', async () => {
    useGearStore.setState({ lastError: 'NETWORK' });
    await openWith('Dla Kasi');
    expect(within(dialog()).queryByRole('alert')).toBeNull();
  });
});
