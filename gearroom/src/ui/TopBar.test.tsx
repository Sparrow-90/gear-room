import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../auth/useAuthStore';
import { useGearStore } from '../store/useGearStore';
import { TopBar } from './TopBar';

const stubMatchMedia = (matches: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
});
afterEach(() => vi.unstubAllGlobals());

const BUILD = { name: 'TRYB BUDOWY' };
const MOBILE_NOTE = 'Tryb budowy jest dostępny na komputerze';

describe('TopBar — tryb budowy', () => {
  it('członek nie widzi przycisku', () => {
    stubMatchMedia(false);
    render(<TopBar />);
    expect(screen.queryByRole('button', BUILD)).not.toBeInTheDocument();
    expect(screen.queryByText(MOBILE_NOTE)).not.toBeInTheDocument();
  });

  it('admin na komputerze w EXPLORE wchodzi w tryb budowy', async () => {
    stubMatchMedia(false);
    act(() => useGearStore.getState().setCurrentUser('u-admin'));
    const user = userEvent.setup();
    render(<TopBar />);
    await user.click(screen.getByRole('button', BUILD));
    expect(useGearStore.getState().build).not.toBeNull();
    expect(screen.queryByRole('button', BUILD)).not.toBeInTheDocument();
  });

  it('poza EXPLORE przycisku nie ma', () => {
    stubMatchMedia(false);
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().setView('list');
    });
    render(<TopBar />);
    expect(screen.queryByRole('button', BUILD)).not.toBeInTheDocument();
  });

  it('admin na telefonie widzi komunikat zamiast przycisku', () => {
    stubMatchMedia(true);
    act(() => useGearStore.getState().setCurrentUser('u-admin'));
    render(<TopBar />);
    expect(screen.queryByRole('button', BUILD)).not.toBeInTheDocument();
    expect(screen.getByText(MOBILE_NOTE)).toBeInTheDocument();
  });
});

describe('TopBar — demo', () => {
  it('nie pokazuje avatara', () => {
    stubMatchMedia(false);
    const { container } = render(<TopBar />);
    expect(container.querySelector('.avatar')).toBeNull();
  });
});

describe('TopBar — tryb z kontem', () => {
  beforeEach(() => {
    stubMatchMedia(false);
    useAuthStore.setState({
      phase: 'member',
      profile: { id: 'p1', email: 'ala@b.pl', displayName: 'Ala' },
      session: null,
      membership: { workspaceId: 'w1', workspaceName: 'Studio', role: 'admin' },
    });
  });
  afterEach(() => useAuthStore.getState().reset());

  it('pokazuje imię i Wyloguj zamiast selecta i RESET DEMO', () => {
    render(<TopBar />);
    expect(screen.getByText('Ala')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wyloguj' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /reset demo/i })).not.toBeInTheDocument();
  });

  it('pokazuje avatar z inicjałami obok imienia', () => {
    const { container } = render(<TopBar />);
    const avatar = container.querySelector('.topbar__account .avatar');
    expect(avatar).toHaveAttribute('aria-hidden', 'true');
    expect(avatar).toHaveTextContent('AL');
  });

  it('online: imię i avatar z danych zespołu (to samo źródło co ZESPÓŁ i historia)', () => {
    const data = useGearStore.getState().data;
    useGearStore.setState({
      mode: 'online', workspaceId: 'w1', currentUserId: 'p1',
      data: { ...data, users: [{ id: 'p1', name: 'Alicja Nowak', role: 'admin' }] },
    });
    const { container } = render(<TopBar />);
    expect(container.querySelector('.topbar__account-name')).toHaveTextContent('Alicja Nowak');
    expect(container.querySelector('.topbar__account .avatar')).toHaveTextContent('AN');
  });

  it('Wyloguj z aktywnym trybem budowy usuwa draft i wraca do logowania', async () => {
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().enterBuild();
    });
    expect(useGearStore.getState().build).not.toBeNull();
    const user = userEvent.setup();
    render(<TopBar />);
    await user.click(screen.getByRole('button', { name: 'Wyloguj' }));
    expect(useGearStore.getState().build).toBeNull();
    expect(useAuthStore.getState().phase).toBe('signedOut');
  });

  it('Wyloguj z niezapisanym draftem pyta o odrzucenie zmian', async () => {
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().enterBuild();
    });
    useGearStore.setState((s) => ({ build: s.build && { ...s.build, dirty: true } }));
    const confirmDiscard = vi.fn();
    const user = userEvent.setup();
    render(<TopBar confirmDiscard={confirmDiscard} />);
    await user.click(screen.getByRole('button', { name: 'Wyloguj' }));
    expect(confirmDiscard).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().phase).toBe('member');
  });
});

describe('TopBar — zakładka ZESPÓŁ', () => {
  const TEAM = { name: 'ZESPÓŁ' };

  it('w demo jej nie ma', () => {
    stubMatchMedia(false);
    render(<TopBar />);
    expect(screen.queryByRole('button', TEAM)).not.toBeInTheDocument();
  });

  it('w trybie online jest po AKTYWNOŚĆ i przełącza widok', async () => {
    stubMatchMedia(false);
    useGearStore.setState({ mode: 'online', workspaceId: 'w1' });
    const user = userEvent.setup();
    render(<TopBar />);
    const tabs = screen.getAllByRole('button').filter((b) => b.classList.contains('topbar__tab')).map((b) => b.textContent);
    expect(tabs).toEqual(['EXPLORE', 'LISTA', 'AKTYWNOŚĆ', 'ZESPÓŁ']);
    await user.click(screen.getByRole('button', TEAM));
    expect(useGearStore.getState().view).toBe('team');
  });
});

describe('TopBar — stan połączenia', () => {
  const LABELS = { live: 'Na żywo', connecting: 'Łączenie…', offline: 'Offline' } as const;
  const goOnline = (live: 'live' | 'connecting' | 'offline') => {
    useAuthStore.setState({
      phase: 'member',
      profile: { id: 'p1', email: 'ala@b.pl', displayName: 'Ala' },
      session: null,
      membership: { workspaceId: 'w1', workspaceName: 'Studio', role: 'admin' },
    });
    useGearStore.setState({ mode: 'online', workspaceId: 'w1', currentUserId: 'p1', live });
  };
  afterEach(() => useAuthStore.getState().reset());

  it.each(Object.entries(LABELS))('komputer: %s → kropka z podpisem „%s” obok imienia', (live, label) => {
    stubMatchMedia(false);
    goOnline(live as keyof typeof LABELS);
    const { container } = render(<TopBar />);
    const indicator = container.querySelector('.topbar__live');
    expect(indicator).toHaveTextContent(label);
    expect(indicator).toHaveAttribute('data-live', live);
    expect(indicator?.querySelector('.topbar__live-dot')).toHaveAttribute('aria-hidden', 'true');
    // Right next to the account button.
    expect(container.querySelector('.topbar__account')?.nextElementSibling).toBe(indicator);
    for (const other of Object.values(LABELS).filter((l) => l !== label)) expect(screen.queryByText(other)).not.toBeInTheDocument();
  });

  it.each(Object.entries(LABELS))('telefon: %s → sama kropka z aria-label „%s”', (live, label) => {
    stubMatchMedia(true);
    goOnline(live as keyof typeof LABELS);
    const { container } = render(<TopBar />);
    expect(screen.getByRole('img', { name: label })).toHaveAttribute('data-live', live);
    expect(container.querySelector('.topbar__live')).toHaveTextContent('');
  });

  it('zmiana statusu w store odświeża wskaźnik', () => {
    stubMatchMedia(false);
    goOnline('connecting');
    render(<TopBar />);
    expect(screen.getByText('Łączenie…')).toBeInTheDocument();
    act(() => useGearStore.setState({ live: 'live' }));
    expect(screen.getByText('Na żywo')).toBeInTheDocument();
    expect(screen.queryByText('Łączenie…')).not.toBeInTheDocument();
  });

  it('w demo nie ma wskaźnika', () => {
    stubMatchMedia(false);
    const { container } = render(<TopBar />);
    expect(useGearStore.getState().live).toBe('off');
    expect(container.querySelector('.topbar__live')).toBeNull();
    for (const label of Object.values(LABELS)) expect(screen.queryByText(label)).not.toBeInTheDocument();
  });
});
