import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../auth/useAuthStore';
import { useGearStore } from '../store/useGearStore';
import { LIVE_LABEL } from './liveLabels';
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

describe('TopBar — tryb budowy', () => {
  it('has no build-mode button', () => {
    act(() => useGearStore.getState().setCurrentUser('u-admin'));
    render(<TopBar />);
    expect(screen.queryByRole('button', { name: 'TRYB BUDOWY' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Tryb budowy jest dostępny/)).not.toBeInTheDocument();
  });

  it('has no build-mode note on a phone either', () => {
    stubMatchMedia(true);
    act(() => useGearStore.getState().setCurrentUser('u-admin'));
    render(<TopBar />);
    expect(screen.queryByText(/Tryb budowy jest dostępny/)).not.toBeInTheDocument();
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

describe('TopBar — w trakcie zapisu układu', () => {
  beforeEach(() => {
    stubMatchMedia(false);
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().enterBuild();
      useGearStore.getState().addDraftFixture('case');
    });
    useGearStore.setState((s) => ({ build: s.build && { ...s.build, saving: true } }));
  });
  afterEach(() => useAuthStore.getState().reset());

  it('zakładki poza EXPLORE są nieaktywne, a po zapisie znów aktywne', () => {
    render(<TopBar />);
    for (const name of ['LISTA', 'AKTYWNOŚĆ']) expect(screen.getByRole('button', { name })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'EXPLORE' })).toBeEnabled();
    act(() => useGearStore.setState((s) => ({ build: s.build && { ...s.build, saving: false } })));
    expect(screen.getByRole('button', { name: 'LISTA' })).toBeEnabled();
  });

  it('Wyloguj jest nieaktywny', () => {
    useAuthStore.setState({
      phase: 'member',
      profile: { id: 'p1', email: 'ala@b.pl', displayName: 'Ala' },
      session: null,
      membership: { workspaceId: 'w1', workspaceName: 'Studio', role: 'admin' },
    });
    render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Wyloguj' })).toBeDisabled();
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

  it('exports the labels', () => {
    expect(LIVE_LABEL).toEqual({ live: 'Na żywo', connecting: 'Łączenie…', offline: 'Brak połączenia' });
  });

  it('shows a 32 px avatar with a status dot labelled "Na żywo" and no live text', () => {
    goOnline('live');
    const { container } = render(<TopBar />);
    const dot = screen.getByRole('img', { name: 'Na żywo' });
    expect(dot).toHaveAttribute('data-live', 'live');
    expect(screen.queryByText('Na żywo')).toBeNull();
    expect(screen.getByRole('button', { name: 'Profil' }).querySelector('.avatar')).toHaveClass('avatar--32');
    // The dot is a sibling of the profile button inside the user group.
    expect(dot.parentElement).toBe(container.querySelector('.topbar__user-group'));
  });

  it.each(Object.entries(LIVE_LABEL))('%s -> dot with label "%s"', (live, label) => {
    goOnline(live as keyof typeof LIVE_LABEL);
    render(<TopBar />);
    expect(screen.getByRole('img', { name: label })).toHaveAttribute('data-live', live);
    expect(screen.queryByText(label)).toBeNull();
  });

  // The dot ignores the pointer (it overlaps the avatar), so the hint sits on the element actually hovered.
  it.each(Object.entries(LIVE_LABEL))('%s -> the hovered Profil button carries the hint "Profil · %s"', (live, label) => {
    goOnline(live as keyof typeof LIVE_LABEL);
    render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Profil' })).toHaveAttribute('title', `Ala\nProfil · ${label}`);
    expect(screen.getByRole('img', { name: label })).not.toHaveAttribute('title');
  });

  it('demo: the Profil hint has no status', () => {
    useAuthStore.setState({
      phase: 'member',
      profile: { id: 'p1', email: 'ala@b.pl', displayName: 'Ala' },
      session: null,
      membership: { workspaceId: 'w1', workspaceName: 'Studio', role: 'admin' },
    });
    render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Profil' })).toHaveAttribute('title', 'Ala\nProfil');
  });

  it('dymek nad avatarem: imię i stanowisko z danych zespołu', () => {
    goOnline('live');
    act(() => useGearStore.setState((s) => ({
      data: { ...s.data, users: [{ id: 'p1', name: 'Ala Kot', role: 'admin', position: 'Kierowniczka planu' }] },
    })));
    render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Profil' })).toHaveAttribute('title', 'Ala Kot · Kierowniczka planu\nProfil · Na żywo');
  });

  it('dymek bez stanowiska: samo imię', () => {
    goOnline('live');
    act(() => useGearStore.setState((s) => ({ data: { ...s.data, users: [{ id: 'p1', name: 'Ala Kot', role: 'admin' }] } })));
    render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Profil' })).toHaveAttribute('title', 'Ala Kot\nProfil · Na żywo');
  });

  it('marks the offline dot with a distinct shape', () => {
    goOnline('offline');
    render(<TopBar />);
    expect(screen.getByRole('img', { name: 'Brak połączenia' })).toHaveAttribute('data-live', 'offline');
  });

  it('keeps the dot outside the profile button, so it stays exposed when that button is disabled', () => {
    goOnline('live');
    render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Profil' })).not.toContainElement(screen.getByRole('img', { name: 'Na żywo' }));
  });

  it('keeps WYLOGUJ right after the user group', () => {
    goOnline('live');
    const { container } = render(<TopBar />);
    const group = container.querySelector('.topbar__user-group');
    expect(group?.nextElementSibling).toBe(screen.getByRole('button', { name: 'Wyloguj' }));
  });

  it('updates the dot when the store status changes', () => {
    goOnline('connecting');
    render(<TopBar />);
    expect(screen.getByRole('img', { name: 'Łączenie…' })).toBeInTheDocument();
    act(() => useGearStore.setState({ live: 'live' }));
    expect(screen.getByRole('img', { name: 'Na żywo' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Łączenie…' })).toBeNull();
  });

  it('has no dot in demo', () => {
    render(<TopBar />);
    expect(useGearStore.getState().live).toBe('off');
    expect(screen.queryByRole('img')).toBeNull();
  });
});
