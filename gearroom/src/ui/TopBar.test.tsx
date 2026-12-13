import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../auth/useAuthStore';
import { useGearStore } from '../store/useGearStore';
import { useOnboardingStore } from '../onboarding/useOnboardingStore';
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
  it('shows the BETA badge next to the logo', () => {
    render(<TopBar />);
    expect(screen.getByText('BETA')).toBeInTheDocument();
  });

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

  it('przełącznik użytkownika podaje rolę: admin albo uczestnik', () => {
    stubMatchMedia(false);
    render(<TopBar />);
    const options = within(screen.getByRole('combobox', { name: 'Użytkownik' })).getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(expect.arrayContaining(['Ola · admin', 'Kuba · uczestnik']));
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

  it('zalogowany, ale nie online: awaryjny przycisk Wyloguj na pasku, avatar bez menu', async () => {
    expect(useGearStore.getState().mode).not.toBe('online');
    const user = userEvent.setup();
    render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Konto' })).toBeDisabled();
    expect(screen.queryByRole('menuitem', { name: 'Wyloguj' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Wyloguj' }));
    expect(useAuthStore.getState().phase).toBe('signedOut');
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
    expect(LIVE_LABEL).toEqual({ live: 'Online', connecting: 'Łączenie…', offline: 'Offline' });
  });

  it('shows a 32 px avatar with a status dot labelled "Online" and no live text', () => {
    goOnline('live');
    const { container } = render(<TopBar />);
    const dot = screen.getByRole('img', { name: 'Online' });
    expect(dot).toHaveAttribute('data-live', 'live');
    expect(screen.queryByText('Online')).toBeNull();
    expect(screen.getByRole('button', { name: 'Konto' }).querySelector('.avatar')).toHaveClass('avatar--32');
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
  it.each(Object.entries(LIVE_LABEL))('%s -> the hovered Konto button carries the hint "Konto · %s"', (live, label) => {
    goOnline(live as keyof typeof LIVE_LABEL);
    render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Konto' })).toHaveAttribute('title', `Ala\nKonto · ${label}`);
    expect(screen.getByRole('img', { name: label })).not.toHaveAttribute('title');
  });

  it('demo: the Konto hint has no status', () => {
    useAuthStore.setState({
      phase: 'member',
      profile: { id: 'p1', email: 'ala@b.pl', displayName: 'Ala' },
      session: null,
      membership: { workspaceId: 'w1', workspaceName: 'Studio', role: 'admin' },
    });
    render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Konto' })).toHaveAttribute('title', 'Ala\nKonto');
  });

  it('dymek nad avatarem: imię i stanowisko z danych zespołu', () => {
    goOnline('live');
    act(() => useGearStore.setState((s) => ({
      data: { ...s.data, users: [{ id: 'p1', name: 'Ala Kot', role: 'admin', position: 'Kierowniczka planu' }] },
    })));
    render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Konto' })).toHaveAttribute('title', 'Ala Kot · Kierowniczka planu\nKonto · Online');
  });

  it('dymek bez stanowiska: samo imię', () => {
    goOnline('live');
    act(() => useGearStore.setState((s) => ({ data: { ...s.data, users: [{ id: 'p1', name: 'Ala Kot', role: 'admin' }] } })));
    render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Konto' })).toHaveAttribute('title', 'Ala Kot\nKonto · Online');
  });

  it('marks the offline dot with a distinct shape', () => {
    goOnline('offline');
    render(<TopBar />);
    expect(screen.getByRole('img', { name: 'Offline' })).toHaveAttribute('data-live', 'offline');
  });

  it('keeps the dot outside the profile button, so it stays exposed when that button is disabled', () => {
    goOnline('live');
    render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Konto' })).not.toContainElement(screen.getByRole('img', { name: 'Online' }));
  });

  it('updates the dot when the store status changes', () => {
    goOnline('connecting');
    render(<TopBar />);
    expect(screen.getByRole('img', { name: 'Łączenie…' })).toBeInTheDocument();
    act(() => useGearStore.setState({ live: 'live' }));
    expect(screen.getByRole('img', { name: 'Online' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Łączenie…' })).toBeNull();
  });

  it('has no dot in demo', () => {
    render(<TopBar />);
    expect(useGearStore.getState().live).toBe('off');
    expect(screen.queryByRole('img')).toBeNull();
  });
});

describe('TopBar — menu pod avatarem', () => {
  const goOnline = () => {
    useAuthStore.setState({
      phase: 'member',
      profile: { id: 'p1', email: 'ala@b.pl', displayName: 'Ala' },
      session: null,
      membership: { workspaceId: 'w1', workspaceName: 'Studio', role: 'admin' },
    });
    useGearStore.setState({ mode: 'online', workspaceId: 'w1', currentUserId: 'p1', live: 'live' });
  };
  const trigger = () => screen.getByRole('button', { name: 'Konto' });
  const items = () => screen.getAllByRole('menuitem').map((i) => i.textContent);
  beforeEach(() => {
    stubMatchMedia(false);
    goOnline();
  });
  afterEach(() => useAuthStore.getState().reset());

  it('is closed at first; the avatar button announces a menu and keeps its name', () => {
    render(<TopBar />);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger()).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(trigger()).toHaveAttribute('title', 'Ala\nKonto · Online');
  });

  it('opens on click: items in order, the first focused, no Wyloguj in the bar', async () => {
    const user = userEvent.setup();
    render(<TopBar />);
    expect(screen.queryByRole('button', { name: 'Wyloguj' })).toBeNull();
    await user.click(trigger());
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(items()).toEqual(['Edytuj profil', 'Pomoc', 'Wyloguj', 'Regulamin', 'Polityka prywatności', 'Usuń konto']);
    expect(screen.getByRole('menuitem', { name: 'Regulamin' })).toHaveAttribute('href', '/regulamin');
    expect(screen.getByRole('menuitem', { name: 'Polityka prywatności' })).toHaveAttribute('target', '_blank');
    const menu = screen.getByRole('menu');
    const sep = within(menu).getByRole('separator');
    expect(sep.previousElementSibling).toHaveTextContent('Wyloguj');
    expect(sep.nextElementSibling).toHaveTextContent('Regulamin');
    expect(screen.getByRole('menuitem', { name: 'Edytuj profil' })).toHaveFocus();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('picking Regulamin closes the menu and returns focus to the avatar', async () => {
    const user = userEvent.setup();
    render(<TopBar />);
    await user.click(trigger());
    const link = screen.getByRole('menuitem', { name: 'Regulamin' });
    link.addEventListener('click', (e) => e.preventDefault()); // jsdom: no navigation
    await user.click(link);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it('Space activates a link item like Enter', async () => {
    const user = userEvent.setup();
    render(<TopBar />);
    await user.click(trigger());
    const link = screen.getByRole('menuitem', { name: 'Polityka prywatności' });
    let clicked = 0;
    link.addEventListener('click', (e) => { e.preventDefault(); clicked++; });
    link.focus();
    await user.keyboard(' ');
    expect(clicked).toBe(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('a second click on the avatar closes it', async () => {
    const user = userEvent.setup();
    render(<TopBar />);
    await user.click(trigger());
    await user.click(trigger());
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('ArrowDown opens it from the keyboard', async () => {
    const user = userEvent.setup();
    render(<TopBar />);
    trigger().focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Edytuj profil' })).toHaveFocus();
  });

  it('arrows, Home and End move the focus and wrap', async () => {
    const user = userEvent.setup();
    render(<TopBar />);
    await user.click(trigger());
    const [edit, help, out, terms, privacy, del] = ['Edytuj profil', 'Pomoc', 'Wyloguj', 'Regulamin', 'Polityka prywatności', 'Usuń konto'].map((n) => screen.getByRole('menuitem', { name: n }));
    await user.keyboard('{ArrowDown}');
    expect(help).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(out).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(terms).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(privacy).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(del).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(edit).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(del).toHaveFocus();
    await user.keyboard('{Home}');
    expect(edit).toHaveFocus();
    await user.keyboard('{End}');
    expect(del).toHaveFocus();
  });

  it('skips a disabled Wyloguj while a layout save runs', async () => {
    act(() => {
      useGearStore.setState(useGearStore.getInitialState());
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().enterBuild();
    });
    useGearStore.setState({ mode: 'online', workspaceId: 'w1', currentUserId: 'p1', live: 'live' });
    useGearStore.setState((s) => ({ build: s.build && { ...s.build, saving: true } }));
    const user = userEvent.setup();
    render(<TopBar />);
    await user.click(trigger());
    expect(screen.getByRole('menuitem', { name: 'Wyloguj' })).toBeDisabled();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Regulamin' })).toHaveFocus();
  });

  it('Escape closes it and returns the focus to the avatar button', async () => {
    const user = userEvent.setup();
    render(<TopBar />);
    await user.click(trigger());
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it('Tab and a click outside close it', async () => {
    const user = userEvent.setup();
    render(<><TopBar /><button type="button">poza</button></>);
    await user.click(trigger());
    await user.tab();
    expect(screen.queryByRole('menu')).toBeNull();
    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: 'poza' }));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('Pomoc opens the help panel state, closes the menu and shows the header', async () => {
    const user = userEvent.setup();
    render(<TopBar />);
    await user.click(trigger());
    expect(screen.getByText('Admin · Studio')).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Pomoc' }));
    expect(useOnboardingStore.getState().helpOpen).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();
    useOnboardingStore.getState().reset();
  });

  it('Edytuj profil opens the profile dialog and closes the menu', async () => {
    const user = userEvent.setup();
    render(<TopBar />);
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Edytuj profil' }));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'PROFIL' })).toBeInTheDocument();
  });

  it('Wyloguj signs out', async () => {
    const user = userEvent.setup();
    render(<TopBar />);
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Wyloguj' }));
    expect(useAuthStore.getState().phase).toBe('signedOut');
  });

  it('Wyloguj with an unsaved draft asks first', async () => {
    act(() => {
      useGearStore.setState(useGearStore.getInitialState());
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().enterBuild();
    });
    useGearStore.setState({ mode: 'online', workspaceId: 'w1', currentUserId: 'p1', live: 'live' });
    useGearStore.setState((s) => ({ build: s.build && { ...s.build, dirty: true } }));
    const confirmDiscard = vi.fn();
    const user = userEvent.setup();
    render(<TopBar confirmDiscard={confirmDiscard} />);
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Wyloguj' }));
    expect(confirmDiscard).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().phase).toBe('member');
  });

  it('Wyloguj is disabled while a layout save runs', async () => {
    act(() => {
      useGearStore.setState(useGearStore.getInitialState());
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().enterBuild();
    });
    useGearStore.setState({ mode: 'online', workspaceId: 'w1', currentUserId: 'p1', live: 'live' });
    useGearStore.setState((s) => ({ build: s.build && { ...s.build, saving: true } }));
    const user = userEvent.setup();
    render(<TopBar />);
    await user.click(trigger());
    expect(screen.getByRole('menuitem', { name: 'Wyloguj' })).toBeDisabled();
  });

  it('Usuń konto opens the delete dialog; Anuluj closes it and the focus is back on the avatar', async () => {
    const user = userEvent.setup();
    render(<TopBar />);
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Usuń konto' }));
    expect(screen.queryByRole('menu')).toBeNull();
    const dlg = screen.getByRole('dialog', { name: 'USUŃ KONTO' });
    await user.click(within(dlg).getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it('Usuń konto with an unsaved draft asks first', async () => {
    act(() => {
      useGearStore.setState(useGearStore.getInitialState());
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().enterBuild();
    });
    useGearStore.setState({ mode: 'online', workspaceId: 'w1', currentUserId: 'p1', live: 'live' });
    useGearStore.setState((s) => ({ build: s.build && { ...s.build, dirty: true } }));
    const confirmDiscard = vi.fn();
    const user = userEvent.setup();
    render(<TopBar confirmDiscard={confirmDiscard} />);
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Usuń konto' }));
    expect(confirmDiscard).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('demo mode has no menu', () => {
    useAuthStore.getState().reset();
    useGearStore.setState(useGearStore.getInitialState());
    render(<TopBar />);
    expect(screen.queryByRole('button', { name: 'Konto' })).toBeNull();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('button', { name: /reset demo/i })).toBeInTheDocument();
  });
});
