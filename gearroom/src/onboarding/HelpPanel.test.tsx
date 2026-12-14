import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { HelpPanel } from './HelpPanel';
import { useOnboardingStore } from './useOnboardingStore';

const asRole = (role: 'admin' | 'member') =>
  useGearStore.setState((s) => ({
    currentUserId: 'me',
    data: { ...s.data, users: [{ id: 'me', name: 'Ala', role }] },
  }));

const setup = (hasExplore = true) => {
  render(
    <>
      <button aria-label="Konto">K</button>
      <HelpPanel hasExplore={hasExplore} />
    </>,
  );
};

beforeEach(() => {
  useOnboardingStore.getState().reset();
  useOnboardingStore.getState().openHelp();
  asRole('admin');
});
afterEach(() => useGearStore.setState(useGearStore.getInitialState()));

describe('HelpPanel', () => {
  it('shows about text and Samouczek box with Uruchom', () => {
    setup();
    const dlg = screen.getByRole('dialog', { name: 'Pomoc' });
    expect(within(dlg).getByText(/wspólny magazyn sprzętu/)).toBeInTheDocument();
    expect(within(dlg).getByText('Samouczek')).toBeInTheDocument();
    expect(within(dlg).getByText('Krótkie karty, około minuty')).toBeInTheDocument();
    expect(within(dlg).getByRole('button', { name: 'Uruchom' })).toBeInTheDocument();
  });

  it('member sees only "Codzienna praca"; admin also "Urządzanie magazynu"', () => {
    asRole('member');
    const { unmount } = render(<HelpPanel hasExplore />);
    expect(screen.getByText('Codzienna praca')).toBeInTheDocument();
    expect(screen.queryByText('Urządzanie magazynu')).toBeNull();
    expect(screen.queryByText('Jak dodać sprzęt?')).toBeNull();
    unmount();
    asRole('admin');
    render(<HelpPanel hasExplore />);
    expect(screen.getByText('Urządzanie magazynu')).toBeInTheDocument();
    expect(screen.getByText('Jak dodać sprzęt?')).toBeInTheDocument();
  });

  it('first question expanded, others collapsed; toggling uses aria-expanded', async () => {
    setup();
    const qs = screen.getAllByRole('button', { name: /\?$/ });
    expect(qs[0]).toHaveAttribute('aria-expanded', 'true');
    expect(qs[1]).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(qs[1]);
    expect(qs[1]).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(qs[0]);
    expect(qs[0]).toHaveAttribute('aria-expanded', 'false');
  });

  it('reopening resets the accordion to only the first item expanded', async () => {
    setup();
    let qs = screen.getAllByRole('button', { name: /\?$/ });
    await userEvent.click(qs[1]);
    await userEvent.click(qs[0]);
    act(() => useOnboardingStore.getState().closeHelp());
    act(() => useOnboardingStore.getState().openHelp());
    qs = screen.getAllByRole('button', { name: /\?$/ });
    expect(qs.map((q) => q.getAttribute('aria-expanded'))).toEqual(['true', ...qs.slice(1).map(() => 'false')]);
  });

  it('focuses the heading on open; Escape and × close it and focus returns to Konto', async () => {
    setup();
    expect(screen.getByRole('heading', { name: 'Pomoc' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(useOnboardingStore.getState().helpOpen).toBe(false);
    expect(screen.getByRole('button', { name: 'Konto' })).toHaveFocus();
    act(() => useOnboardingStore.getState().openHelp());
    await userEvent.click(screen.getByRole('button', { name: 'Zamknij' }));
    expect(useOnboardingStore.getState().helpOpen).toBe(false);
    expect(screen.getByRole('button', { name: 'Konto' })).toHaveFocus();
  });

  it('Escape typed in an input, or already handled, does not close it', () => {
    render(<><input aria-label="Szukaj" /><HelpPanel hasExplore /></>);
    fireEvent.keyDown(screen.getByLabelText('Szukaj'), { key: 'Escape' });
    expect(useOnboardingStore.getState().helpOpen).toBe(true);
    const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    ev.preventDefault();
    document.body.dispatchEvent(ev);
    expect(useOnboardingStore.getState().helpOpen).toBe(true);
  });

  it('click outside closes it; click on the Konto button does not', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Konto' }));
    expect(useOnboardingStore.getState().helpOpen).toBe(true);
    await userEvent.click(document.body);
    expect(useOnboardingStore.getState().helpOpen).toBe(false);
  });

  it('Uruchom → helpOpen false, dialog "cards"', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Uruchom' }));
    expect(useOnboardingStore.getState().helpOpen).toBe(false);
    expect(useOnboardingStore.getState().dialog).toBe('cards');
  });

  it('hasExplore=false → 3D answers say 3D is unavailable', async () => {
    setup(false);
    await userEvent.click(screen.getByRole('button', { name: 'Jak poruszać się po widoku 3D?' }));
    expect(screen.getAllByText(/Widok 3D jest niedostępny/).length).toBeGreaterThan(0);
  });
});
