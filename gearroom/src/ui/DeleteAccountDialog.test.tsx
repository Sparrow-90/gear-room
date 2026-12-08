import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../auth/useAuthStore';
import type { Loan, User } from '../domain/types';
import { useGearStore } from '../store/useGearStore';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import { MAT, PIO, online, stubMedia } from './team/testUtils';

const ALB: User = { id: 'u-alb', name: 'Albert', role: 'member', joinedAt: '2026-12-02T10:00:00.000Z' };
const ZED: User = { id: 'u-zed', name: 'Zed', role: 'member', joinedAt: '2026-12-05T10:00:00.000Z' };
const loan = (id: string, assetId: string, by: string, extra: Partial<Loan> = {}): Loan =>
  ({ id, assetId, borrowerId: by, checkedOutAt: '2026-12-07T10:00:00.000Z', ...extra });

let deleteAccount: ReturnType<typeof vi.fn>;
const confirmInput = () => screen.getByRole('textbox');
const dangerBtn = (name: RegExp) => screen.getByRole('button', { name });

function open(userId: string, users: User[], loans: Loan[] = [], onClose = vi.fn()) {
  online(userId, users, loans);
  render(<DeleteAccountDialog onClose={onClose} />);
  return { user: userEvent.setup(), onClose };
}

beforeEach(() => {
  useGearStore.setState(useGearStore.getInitialState());
  stubMedia(false);
  deleteAccount = vi.fn(async () => ({ ok: true }));
  useAuthStore.setState({ deleteAccount } as never);
});
afterEach(() => {
  useAuthStore.getState().reset();
  vi.unstubAllGlobals();
});

describe('DeleteAccountDialog', () => {
  describe('A: ordinary member', () => {
    const users = () => [{ ...MAT, joinedAt: '2026-12-01T10:00:00.000Z' }, PIO];

    it('shows the standard text, label and a disabled button until exactly USUŃ', async () => {
      const { user } = open(PIO.id, users());
      expect(screen.getByRole('dialog', { name: 'USUŃ KONTO' })).toBeInTheDocument();
      expect(screen.getByText(/Usuniemy Twoje imię, e-mail, avatar i stanowisko\./)).toBeInTheDocument();
      expect(screen.getByText('Tej operacji nie można cofnąć.')).toBeInTheDocument();
      expect(screen.queryByText(/Jesteś jedynym adminem/)).toBeNull();
      expect(screen.getByLabelText('WPISZ „USUŃ”, ABY POTWIERDZIĆ')).toBe(confirmInput());
      const btn = dangerBtn(/Usuń konto na zawsze/);
      expect(btn).toBeDisabled();
      await user.type(confirmInput(), 'usuń');
      expect(btn).toBeDisabled();
      await user.clear(confirmInput());
      await user.type(confirmInput(), 'USUŃ');
      expect(btn).toBeEnabled();
    });

    it('trims the input, sends it and leaves the rest to the store on success', async () => {
      const { user } = open(PIO.id, users());
      await user.type(confirmInput(), ' USUŃ ');
      await user.click(dangerBtn(/Usuń konto na zawsze/));
      expect(deleteAccount).toHaveBeenCalledWith('USUŃ');
    });

    it('shows busy state while the request runs', async () => {
      let done!: (v: { ok: true }) => void;
      deleteAccount.mockReturnValue(new Promise((r) => { done = r; }));
      const { user } = open(PIO.id, users());
      await user.type(confirmInput(), 'USUŃ');
      await user.click(dangerBtn(/Usuń konto na zawsze/));
      expect(screen.getByRole('button', { name: 'Usuwanie…' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Anuluj' })).toBeDisabled();
      done({ ok: true });
    });

    it('shows the failure message, keeps the dialog and the typed text', async () => {
      deleteAccount.mockResolvedValue({ ok: false, message: 'Wpisany tekst się nie zgadza.' });
      const { user, onClose } = open(PIO.id, users());
      await user.type(confirmInput(), 'USUŃ');
      await user.click(dangerBtn(/Usuń konto na zawsze/));
      expect(await screen.findByRole('alert')).toHaveTextContent('Wpisany tekst się nie zgadza.');
      expect(confirmInput()).toHaveValue('USUŃ');
      expect(dangerBtn(/Usuń konto na zawsze/)).toBeEnabled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('a server CONFIRM_MISMATCH after the button was enabled means the studio changed', async () => {
      deleteAccount.mockResolvedValue({ ok: false, code: 'CONFIRM_MISMATCH', message: 'Wpisany tekst się nie zgadza.' });
      const { user } = open(PIO.id, users());
      await user.type(confirmInput(), 'USUŃ');
      await user.click(dangerBtn(/Usuń konto na zawsze/));
      expect(await screen.findByRole('alert')).toHaveTextContent('Skład studia się zmienił — odśwież stronę i spróbuj ponownie.');
    });

    it('Anuluj closes', async () => {
      const { user, onClose } = open(PIO.id, users());
      await user.click(screen.getByRole('button', { name: 'Anuluj' }));
      expect(onClose).toHaveBeenCalled();
    });

    it('Escape closes when idle', async () => {
      const { onClose } = open(PIO.id, users());
      const cancel = new Event('cancel', { cancelable: true });
      fireEvent(screen.getByRole('dialog'), cancel);
      expect(cancel.defaultPrevented).toBe(true);
      expect(onClose).toHaveBeenCalled();
    });

    it('Escape does nothing while busy', async () => {
      deleteAccount.mockReturnValue(new Promise(() => {}));
      const { user, onClose } = open(PIO.id, users());
      await user.type(confirmInput(), 'USUŃ');
      await user.click(dangerBtn(/Usuń konto na zawsze/));
      fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe('no studio (onboarding)', () => {
    it('shows plain account deletion: no studio, loans or successor, confirm USUŃ', async () => {
      // gear data of a leftover session (Piotrek holds gear, sole other member) must not leak into the dialog
      online(PIO.id, [MAT, PIO]);
      useAuthStore.setState({ membership: null } as never);
      const user = userEvent.setup();
      render(<DeleteAccountDialog onClose={vi.fn()} />);
      expect(screen.getByRole('dialog', { name: 'USUŃ KONTO' })).toBeInTheDocument();
      expect(screen.getByText(/Usuniemy Twoje imię, e-mail, avatar i stanowisko\./)).toBeInTheDocument();
      expect(screen.queryByText(/jedyną osobą|jedynym adminem|Najpierw zwróć/)).toBeNull();
      const btn = dangerBtn(/Usuń konto na zawsze/);
      expect(btn).toBeDisabled();
      await user.type(confirmInput(), 'USUŃ');
      await user.click(btn);
      expect(deleteAccount).toHaveBeenCalledWith('USUŃ');
    });
  });

  describe('B: sole admin with others', () => {
    it('names the successor: longest in the studio, tie broken by the smallest id', () => {
      open(MAT.id, [{ ...MAT, joinedAt: '2026-12-01T10:00:00.000Z' }, ZED, ALB, { ...PIO, joinedAt: ALB.joinedAt }]);
      const notice = screen.getByText(/Jesteś jedynym adminem\./);
      expect(notice).toHaveTextContent(/Rolę admina dostanie Albert — w studiu najdłużej \(od \d{2}\.12\.2026\)\./);
      expect(dangerBtn(/Usuń konto na zawsze/)).toBeDisabled();
    });

    it('compares join dates as instants, not as strings', () => {
      // Postgres may print other offsets / fraction lengths; string order would pick Zed here (10:30 < 11:00),
      // but Albert (11:00+01:00 = 10:00Z) joined first. Fractions: …:00+00:00 is earlier than …:00.5+00:00.
      const albert = { ...ALB, joinedAt: '2026-12-02T11:00:00+01:00' };
      const zed = { ...ZED, joinedAt: '2026-12-02T10:30:00+00:00' };
      open(MAT.id, [MAT, zed, albert]);
      expect(screen.getByText(/Jesteś jedynym adminem\./)).toHaveTextContent(/dostanie Albert/);
    });

    it('treats …:00+00:00 as earlier than …:00.5+00:00 (tie on id would say otherwise)', () => {
      const zed = { ...ZED, id: 'u-aaa', name: 'Aaron', joinedAt: '2026-12-02T10:00:00.5+00:00' };
      const albert = { ...ALB, id: 'u-zzz', joinedAt: '2026-12-02T10:00:00+00:00' };
      open(MAT.id, [MAT, zed, albert]);
      expect(screen.getByText(/Jesteś jedynym adminem\./)).toHaveTextContent(/dostanie Albert/);
    });

    it('degrades the notice when join dates are missing', () => {
      open(MAT.id, [MAT, PIO]);
      expect(screen.getByText(/Jesteś jedynym adminem\./)).toHaveTextContent('Jesteś jedynym adminem. Rolę admina dostanie osoba najdłużej w studiu.');
    });

    it('no notice when another admin exists', () => {
      open(MAT.id, [MAT, { ...PIO, role: 'admin' }]);
      expect(screen.queryByText(/Jesteś jedynym adminem/)).toBeNull();
    });
  });

  describe('C: sole person', () => {
    it('shows the studio title, asset count (without archived) and requires the exact studio name', async () => {
      const { user } = open(MAT.id, [MAT]);
      expect(useGearStore.getState().data.assets.length).toBe(4);
      act(() => useGearStore.setState((s) => ({
        data: { ...s.data, assets: s.data.assets.map((a, i) => (i === 0 ? { ...a, status: 'ARCHIVED' as const, homeSlotId: null } : a)) },
      })));
      // re-render picks up the store change
      expect(screen.getByRole('dialog', { name: 'USUŃ KONTO I STUDIO' })).toBeInTheDocument();
      expect(screen.getByText(/Jesteś jedyną osobą w studiu/)).toHaveTextContent(`Jesteś jedyną osobą w studiu Studio A. Razem z kontem usuniemy całe studio: pokój, 3 sprzęty, zaproszenia i całą historię.`);
      expect(screen.getByLabelText('WPISZ NAZWĘ STUDIA „Studio A”, ABY POTWIERDZIĆ')).toBe(confirmInput());
      const btn = dangerBtn(/Usuń konto i studio/);
      expect(btn).toBeDisabled();
      await user.type(confirmInput(), 'studio a');
      expect(btn).toBeDisabled();
      await user.clear(confirmInput());
      await user.type(confirmInput(), ' Studio A ');
      expect(btn).toBeEnabled();
      await user.click(btn);
      expect(deleteAccount).toHaveBeenCalledWith('Studio A');
    });
  });

  describe('D: holds gear', () => {
    const users = [MAT, PIO];
    const loans = () => [
      loan('l1', 'GR-0001', PIO.id),
      loan('l2', 'GR-0002', PIO.id),
      loan('l3', 'GR-0003', MAT.id),
      loan('l4', 'GR-0004', PIO.id, { returnedAt: '2026-12-07T12:00:00.000Z' }),
    ];

    it('blocks: notice, own open loans only, no confirm field, no delete button', () => {
      open(PIO.id, users, loans());
      expect(screen.getByText('Najpierw zwróć pobrany sprzęt — inaczej studio nie będzie wiedziało, gdzie jest.')).toBeInTheDocument();
      const items = screen.getAllByRole('listitem');
      expect(items).toHaveLength(2);
      const names = useGearStore.getState().data.assets;
      expect(items[0]).toHaveTextContent(`GR-0001 · ${names.find((a) => a.id === 'GR-0001')!.name}`);
      expect(items[0]).toHaveTextContent(/od \d{2}\.12\.2026/);
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.queryByRole('button', { name: /Usuń konto/ })).toBeNull();
      expect(screen.getByRole('button', { name: 'Zamknij' })).toBeInTheDocument();
    });

    it('Pokaż na liście switches to LISTA, selects the first held asset and closes', async () => {
      const { user, onClose } = open(PIO.id, users, loans());
      await user.click(screen.getByRole('button', { name: 'Pokaż na liście' }));
      const s = useGearStore.getState();
      expect(s.view).toBe('list');
      expect(s.selection).toEqual({ kind: 'asset', id: 'GR-0001' });
      expect(onClose).toHaveBeenCalled();
    });

    it('Zamknij closes without touching the view', async () => {
      const { user, onClose } = open(PIO.id, users, loans());
      await user.click(screen.getByRole('button', { name: 'Zamknij' }));
      expect(onClose).toHaveBeenCalled();
      expect(useGearStore.getState().view).toBe('team');
    });
  });
});
