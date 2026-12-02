import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/useAuthStore';
import { useGearStore } from '../../store/useGearStore';
import { InvitationCard } from './InvitationCard';
import { useTeamNotice } from './teamNotice';
import { action, INV, MAT, online, ORG } from './testUtils';

const TEXT = `Zapraszam Cię do ${ORG} w Gear Room. Załóż konto lub zaloguj się adresem ${INV.email} na ${location.origin} — zaproszenie pojawi się od razu po zalogowaniu.`;

beforeEach(() => {
  localStorage.clear();
  useTeamNotice.setState({ notice: null });
  useGearStore.setState(useGearStore.getInitialState());
  online(MAT.id);
  useGearStore.setState({ team: { invitations: [INV], link: null, status: 'ready' }, selection: { kind: 'invitation', id: INV.id } });
});
afterEach(() => {
  useAuthStore.getState().reset();
  vi.restoreAllMocks();
});

describe('InvitationCard', () => {
  it('e-mail, rola, ważność i tekst zaproszenia', () => {
    render(<InvitationCard invitationId={INV.id} />);
    expect(screen.getByRole('heading', { level: 2, name: INV.email })).toHaveFocus();
    expect(screen.getByText('Rola').nextSibling).toHaveTextContent('admin');
    expect(screen.getByText('ważne do 09.12.2026')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Tekst zaproszenia' })).toHaveValue(TEXT);
    expect(screen.getByRole('textbox', { name: 'Tekst zaproszenia' })).toHaveAttribute('readonly');
  });

  it('Kopiuj kopiuje tekst: Skopiowano.', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    render(<InvitationCard invitationId={INV.id} />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    await user.click(screen.getByRole('button', { name: 'Kopiuj' }));
    expect(writeText).toHaveBeenCalledWith(TEXT);
    expect(screen.getByRole('status')).toHaveTextContent('Skopiowano.');
  });

  it('bez schowka zaznacza tekst i prosi o ręczne skopiowanie', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    render(<InvitationCard invitationId={INV.id} />);
    await user.click(screen.getByRole('button', { name: 'Kopiuj' }));
    expect(screen.getByRole('status')).toHaveTextContent('Zaznaczono — skopiuj ręcznie (Ctrl/Cmd+C).');
    const field = screen.getByRole('textbox', { name: 'Tekst zaproszenia' }) as HTMLTextAreaElement;
    expect(field).toHaveFocus();
    expect(field.selectionStart).toBe(0);
    expect(field.selectionEnd).toBe(field.value.length);
  });

  it('Cofnij zaproszenie woła revokeInvitation; po sukcesie fokus wraca na listę', async () => {
    const revokeInvitation = action(undefined, () =>
      useGearStore.setState({ team: { invitations: [], link: null, status: 'ready' }, selection: null }));
    useGearStore.setState({ revokeInvitation });
    const before = useTeamNotice.getState().focusNonce;
    const user = userEvent.setup();
    render(<InvitationCard invitationId={INV.id} />);
    await user.click(screen.getByRole('button', { name: 'Cofnij zaproszenie' }));
    expect(revokeInvitation).toHaveBeenCalledWith(INV.id);
    expect(useTeamNotice.getState().focusNonce).toBe(before + 1);
  });

  it('INVITE_INVALID, gdy zaproszenia już nie ma: komunikat nad listą (karta się zamknęła)', async () => {
    useGearStore.setState({
      revokeInvitation: action('INVITE_INVALID', () =>
        useGearStore.setState({ team: { invitations: [], link: null, status: 'ready' }, selection: null })),
    });
    const before = useTeamNotice.getState().focusNonce;
    const user = userEvent.setup();
    render(<InvitationCard invitationId={INV.id} />);
    await user.click(screen.getByRole('button', { name: 'Cofnij zaproszenie' }));
    await waitFor(() => expect(useTeamNotice.getState().notice).toBe('Zaproszenie lub kod jest nieważny albo wygasł.'));
    expect(useTeamNotice.getState().focusNonce).toBe(before + 1);
    expect(useGearStore.getState().lastError).toBeNull();
  });

  it('błąd cofania: komunikat w karcie', async () => {
    useGearStore.setState({ revokeInvitation: action('NETWORK') });
    const user = userEvent.setup();
    render(<InvitationCard invitationId={INV.id} />);
    await user.click(screen.getByRole('button', { name: 'Cofnij zaproszenie' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Brak połączenia z serwerem. Spróbuj ponownie.');
  });
});
