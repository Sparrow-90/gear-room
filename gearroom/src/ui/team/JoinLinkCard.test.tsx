import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../../auth/useAuthStore';
import { useGearStore } from '../../store/useGearStore';
import { JoinLinkCard } from './JoinLinkCard';
import { toastText, useToastStore } from '../toast/toastStore';
import { action, MAT, online } from './testUtils';

const toasts = () => useToastStore.getState().toasts.map(toastText);

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
  online(MAT.id);
  useGearStore.setState({ selection: { kind: 'team-link' } });
});
afterEach(() => {
  useAuthStore.getState().reset();
  vi.restoreAllMocks();
});

describe('JoinLinkCard', () => {
  it('bez linku: Utwórz link', async () => {
    const createInviteLink = action();
    useGearStore.setState({ createInviteLink });
    const user = userEvent.setup();
    render(<JoinLinkCard />);
    expect(screen.getByRole('heading', { level: 2, name: 'Link do dołączenia' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Utwórz link' }));
    expect(createInviteLink).toHaveBeenCalled();
    expect(toasts()).toEqual(['Utworzono link do dołączenia']);
  });

  it('z linkiem: adres, data ważności, Kopiuj, Nowy link i Unieważnij', async () => {
    const createInviteLink = action();
    const revokeInviteLink = action();
    useGearStore.setState({
      createInviteLink,
      revokeInviteLink,
      team: { invitations: [], link: { token: 'tok123', expiresAt: '2026-12-16T12:00:00.000Z' }, status: 'ready' },
    });
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    render(<JoinLinkCard />);
    const url = `${location.origin}/?join=tok123`;
    expect(screen.getByDisplayValue(url)).toHaveAttribute('readonly');
    expect(screen.getByText('Ważny do 16.12.2026')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Utwórz link' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Kopiuj' }));
    expect(writeText).toHaveBeenCalledWith(url);
    expect(screen.getByRole('status')).toHaveTextContent('Skopiowano.');
    await user.click(screen.getByRole('button', { name: 'Nowy link' }));
    expect(createInviteLink).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Unieważnij' }));
    expect(revokeInviteLink).toHaveBeenCalled();
  });

  it('błąd: komunikat w karcie', async () => {
    useGearStore.setState({ createInviteLink: action('NETWORK') });
    const user = userEvent.setup();
    render(<JoinLinkCard />);
    await user.click(screen.getByRole('button', { name: 'Utwórz link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Brak połączenia z serwerem. Spróbuj ponownie.');
    expect(toasts()).toEqual([]);
  });
});
