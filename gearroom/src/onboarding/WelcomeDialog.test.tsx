import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { fetchWelcomed, markWelcomed } = vi.hoisted(() => ({
  fetchWelcomed: vi.fn(),
  markWelcomed: vi.fn(async () => {}),
}));
vi.mock('../data/welcome', () => ({ fetchWelcomed, markWelcomed }));

import { useAuthStore } from '../auth/useAuthStore';
import { MOBILE_QUERY } from '../styles/breakpoints';
import { useGearStore } from '../store/useGearStore';
import { WELCOME } from './helpContent';
import { useOnboardingStore } from './useOnboardingStore';
import { WelcomeDialog } from './WelcomeDialog';

const asRole = (role: 'admin' | 'member') =>
  useGearStore.setState((s) => ({
    currentUserId: 'me',
    data: { ...s.data, users: [{ id: 'me', name: 'Ala', role }] },
  }));

const stubMobile = (mobile: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: mobile && query === MOBILE_QUERY,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

const cancel = () => {
  const ev = new Event('cancel', { cancelable: true });
  fireEvent(screen.getByRole('dialog'), ev);
};

const realFinish = useOnboardingStore.getState().finishTutorial;

beforeEach(() => {
  useOnboardingStore.setState({ finishTutorial: realFinish });
  markWelcomed.mockClear();
  useOnboardingStore.getState().reset();
  useOnboardingStore.setState({ dialog: 'welcome', welcome: 'show', welcomeFor: { userId: 'me', workspaceId: 'w' } });
  useAuthStore.setState({ membership: { workspaceId: 'w', workspaceName: 'Studio Sparrow', role: 'admin' } });
  asRole('admin');
});
afterEach(() => {
  vi.unstubAllGlobals();
  useGearStore.setState(useGearStore.getInitialState());
  useAuthStore.setState(useAuthStore.getInitialState());
});

describe('WelcomeDialog', () => {
  it('renders nothing when no dialog is open', () => {
    useOnboardingStore.setState({ dialog: null });
    render(<WelcomeDialog hasExplore />);
    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull();
  });

  it('welcome screen: workspace name eyebrow, title, three points, both buttons, hint', () => {
    render(<WelcomeDialog hasExplore />);
    const dlg = screen.getByRole('dialog', { name: WELCOME.title });
    expect(dlg).toHaveTextContent('Studio Sparrow');
    expect(screen.getByRole('heading', { name: WELCOME.title })).toBeInTheDocument();
    expect(screen.getByText(WELCOME.lead)).toBeInTheDocument();
    WELCOME.points.forEach((p) => expect(screen.getByText(p)).toBeInTheDocument());
    expect(screen.getByRole('button', { name: WELCOME.primary })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: WELCOME.secondary })).toBeInTheDocument();
    expect(screen.getByText(WELCOME.hint)).toBeInTheDocument();
    expect(dlg.querySelector('picture source')).toHaveAttribute('srcset', '/tutorial/welcome-mobile.webp');
  });

  it('welcome screen opens with focus on its title, not on the orange button (no ring before any key press)', () => {
    render(<WelcomeDialog hasExplore />);
    expect(screen.getByRole('heading', { name: WELCOME.title })).toHaveFocus();
    expect(screen.getByRole('button', { name: WELCOME.primary })).not.toHaveFocus();
  });

  it('Pokaż samouczek → cards, first card "1 / 5" for admin desktop; welcome marked seen', async () => {
    render(<WelcomeDialog hasExplore />);
    await userEvent.click(screen.getByRole('button', { name: WELCOME.primary }));
    expect(useOnboardingStore.getState().dialog).toBe('cards');
    expect(useOnboardingStore.getState().welcome).toBe('seen');
    expect(markWelcomed).toHaveBeenCalledTimes(1);
    expect(screen.getByText('1 / 5')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pobierz sprzęt' })).toBeInTheDocument();
  });

  it('Przejdź do magazynu and Escape → dialog closed, welcome seen', async () => {
    const { unmount } = render(<WelcomeDialog hasExplore />);
    await userEvent.click(screen.getByRole('button', { name: WELCOME.secondary }));
    expect(useOnboardingStore.getState().dialog).toBeNull();
    expect(useOnboardingStore.getState().welcome).toBe('seen');
    unmount();
    useOnboardingStore.setState({ dialog: 'welcome', welcome: 'show' });
    render(<WelcomeDialog hasExplore />);
    cancel();
    expect(useOnboardingStore.getState().dialog).toBeNull();
    expect(useOnboardingStore.getState().welcome).toBe('seen');
  });

  it('member sees "1 / 3"', () => {
    asRole('member');
    useOnboardingStore.setState({ dialog: 'cards' });
    render(<WelcomeDialog hasExplore />);
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
  });

  it('opening the cards puts focus on the card title, not on a button (no focus ring before any key press)', () => {
    asRole('member');
    useOnboardingStore.setState({ dialog: 'cards' });
    render(<WelcomeDialog hasExplore />);
    expect(screen.getByRole('heading', { name: 'Pobierz sprzęt' })).toHaveFocus();
  });

  it('entering the cards from the welcome screen also focuses the card title', async () => {
    asRole('member');
    useOnboardingStore.setState({ dialog: 'welcome', welcome: 'show' });
    render(<WelcomeDialog hasExplore />);
    await userEvent.click(screen.getByRole('button', { name: /Pokaż samouczek/ }));
    expect(screen.getByRole('heading', { name: 'Pobierz sprzęt' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
  });

  it('Dalej/Wstecz and arrows move; Wstecz disabled on first; last card button is Zakończ', async () => {
    asRole('member');
    useOnboardingStore.setState({ dialog: 'cards' });
    render(<WelcomeDialog hasExplore />);
    expect(screen.getByRole('button', { name: 'Wstecz' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Dalej' }));
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wstecz' })).toBeEnabled();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dalej' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Zakończ' })).toBeInTheDocument();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Wstecz' }));
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
  });

  it('Pomiń closes on any card; from Help (dialog cards, no welcome) it does not call markWelcomed', async () => {
    useOnboardingStore.setState({ dialog: 'cards', welcome: 'seen' });
    render(<WelcomeDialog hasExplore />);
    await userEvent.click(screen.getByRole('button', { name: 'Dalej' }));
    await userEvent.click(screen.getByRole('button', { name: 'Pomiń' }));
    expect(useOnboardingStore.getState().dialog).toBeNull();
    expect(markWelcomed).not.toHaveBeenCalled();
  });

  it('Wstecz back to card 1 hands focus to Dalej, so the arrows keep working', async () => {
    asRole('member');
    useOnboardingStore.setState({ dialog: 'cards' });
    render(<WelcomeDialog hasExplore />);
    await userEvent.click(screen.getByRole('button', { name: 'Dalej' }));
    screen.getByRole('button', { name: 'Wstecz' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dalej' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
  });

  it('Pomiń and Escape on cards (from Help) return focus to Konto; Zakończ does not', async () => {
    useOnboardingStore.setState({ dialog: 'cards', welcome: 'seen' });
    const konto = document.createElement('button');
    konto.setAttribute('aria-label', 'Konto');
    document.body.appendChild(konto);
    const { unmount } = render(<WelcomeDialog hasExplore />);
    await userEvent.click(screen.getByRole('button', { name: 'Pomiń' }));
    expect(konto).toHaveFocus();
    unmount();
    konto.blur();
    useOnboardingStore.setState({ dialog: 'cards' });
    render(<WelcomeDialog hasExplore />);
    cancel();
    expect(konto).toHaveFocus();
    konto.remove();
  });

  it('Escape on a card closes without markWelcomed', () => {
    useOnboardingStore.setState({ dialog: 'cards', welcome: 'seen' });
    render(<WelcomeDialog hasExplore />);
    cancel();
    expect(useOnboardingStore.getState().dialog).toBeNull();
    expect(markWelcomed).not.toHaveBeenCalled();
  });

  it('card image uses <picture> with -mobile.webp source for MOBILE_QUERY and alt text', () => {
    useOnboardingStore.setState({ dialog: 'cards' });
    render(<WelcomeDialog hasExplore />);
    const img = screen.getByRole('img', { name: 'Karta sprzętu z przyciskiem Pobierz' });
    expect(img).toHaveAttribute('src', '/tutorial/checkout-desktop.webp');
    const source = img.parentElement!.querySelector('source')!;
    expect(source).toHaveAttribute('srcset', '/tutorial/checkout-mobile.webp');
    expect(source).toHaveAttribute('media', MOBILE_QUERY);
  });

  it('mobile admin with EXPLORE still gets 5 cards (build card carries the desktop-only note)', () => {
    stubMobile(true);
    useOnboardingStore.setState({ dialog: 'cards' });
    render(<WelcomeDialog hasExplore />);
    expect(screen.getByText('1 / 5')).toBeInTheDocument();
  });

  it('last card has no image; Zakończ → finishTutorial (dialog closed)', async () => {
    asRole('member');
    useOnboardingStore.setState({ dialog: 'cards' });
    render(<WelcomeDialog hasExplore />);
    await userEvent.click(screen.getByRole('button', { name: 'Dalej' }));
    await userEvent.click(screen.getByRole('button', { name: 'Dalej' }));
    expect(screen.queryByRole('img')).toBeNull();
    const finish = vi.fn();
    useOnboardingStore.setState({ finishTutorial: finish });
    await userEvent.click(screen.getByRole('button', { name: 'Zakończ' }));
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it('finishTutorial in the store closes the dialog', () => {
    useOnboardingStore.setState({ dialog: 'cards' });
    useOnboardingStore.getState().finishTutorial();
    expect(useOnboardingStore.getState().dialog).toBeNull();
  });
});
