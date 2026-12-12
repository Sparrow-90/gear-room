import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/useAuthStore';
import { useGearStore } from '../../store/useGearStore';
import { InviteFormCard } from './InviteFormCard';
import { toastText, useToastStore } from '../toast/toastStore';
import { action, MAT, online, ORG } from './testUtils';

const EMAIL = 'zosia@studio-a.test';
const NEW_INV = { id: 'i9', email: EMAIL, role: 'member' as const, expiresAt: '2026-12-09T12:00:00.000Z' };

const toasts = () => useToastStore.getState().toasts.map(toastText);

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
  online(MAT.id);
  useGearStore.setState({ selection: { kind: 'team-invite' } });
});
afterEach(() => {
  useAuthStore.getState().reset();
  vi.restoreAllMocks();
});

const email = () => screen.getByRole('textbox', { name: 'E-mail' });

describe('InviteFormCard', () => {
  it('nagłówek z fokusem, rola domyślnie uczestnik', () => {
    render(<InviteFormCard />);
    expect(screen.getByRole('heading', { level: 2, name: 'Zaproś osobę' })).toHaveFocus();
    expect(screen.getByRole('combobox', { name: 'Rola' })).toHaveValue('member');
  });

  it('sukces: zaznaczenie przechodzi na nowe zaproszenie', async () => {
    const createInvitation = action(undefined, () =>
      useGearStore.setState({ team: { invitations: [{ ...NEW_INV, email: 'Zosia@Studio-A.test' }], link: null, status: 'ready' } }));
    useGearStore.setState({ createInvitation });
    const user = userEvent.setup();
    render(<InviteFormCard />);
    await user.type(email(), ` ${EMAIL} `);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Rola' }), 'admin');
    await user.click(screen.getByRole('button', { name: 'Zaproś' }));
    expect(createInvitation).toHaveBeenCalledWith(EMAIL, 'admin');
    expect(useGearStore.getState().selection).toEqual({ kind: 'invitation', id: NEW_INV.id });
    expect(toasts()).toEqual([`Utworzono zaproszenie: ${EMAIL}`]);
  });

  it('sukces bez przeładowanej listy: tekst zaproszenia zostaje w formularzu', async () => {
    useGearStore.setState({ createInvitation: action() });
    const user = userEvent.setup();
    render(<InviteFormCard />);
    await user.type(email(), EMAIL);
    await user.click(screen.getByRole('button', { name: 'Zaproś' }));
    const text = `Zapraszam Cię do ${ORG} w Gear Room. Załóż konto lub zaloguj się adresem ${EMAIL} na ${location.origin} — zaproszenie pojawi się od razu po zalogowaniu.`;
    expect(await screen.findByRole('textbox', { name: 'Tekst zaproszenia' })).toHaveValue(text);
    expect(useGearStore.getState().selection).toEqual({ kind: 'team-invite' });
  });

  it('INVALID_INPUT: Podaj poprawny adres e-mail. i fokus w polu', async () => {
    useGearStore.setState({ createInvitation: action('INVALID_INPUT') });
    const user = userEvent.setup();
    render(<InviteFormCard />);
    await user.type(email(), 'zosia');
    await user.click(screen.getByRole('button', { name: 'Zaproś' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Podaj poprawny adres e-mail.');
    expect(email()).toHaveFocus();
    expect(useGearStore.getState().lastError).toBeNull();
  });

  it('puste pole: komunikat bez wywołania', async () => {
    const createInvitation = action();
    useGearStore.setState({ createInvitation });
    const user = userEvent.setup();
    render(<InviteFormCard />);
    await user.click(screen.getByRole('button', { name: 'Zaproś' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Podaj poprawny adres e-mail.');
    expect(createInvitation).not.toHaveBeenCalled();
  });

  it('ALREADY_INVITED: komunikat', async () => {
    useGearStore.setState({ createInvitation: action('ALREADY_INVITED') });
    const user = userEvent.setup();
    render(<InviteFormCard />);
    await user.type(email(), EMAIL);
    await user.click(screen.getByRole('button', { name: 'Zaproś' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ten adres ma już oczekujące zaproszenie.');
  });
});
