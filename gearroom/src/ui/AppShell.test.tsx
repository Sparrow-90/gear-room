import { createShelfSeed } from '../domain/seed';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../auth/useAuthStore';
import { useGearStore } from '../store/useGearStore';
import { AppShell } from './AppShell';
import { showToast } from './toast/toastStore';

const stubMatchMedia = (matches: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState({ ...useGearStore.getInitialState(), data: createShelfSeed() });
});

afterEach(() => vi.unstubAllGlobals());

/** matchMedia whose result can be flipped at runtime, notifying `change` listeners like a real resize. */
function liveMatchMedia(initial: boolean) {
  let matches = initial;
  const listeners = new Set<() => void>();
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() { return matches; },
    media: query,
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
  }));
  return (next: boolean) => act(() => {
    matches = next;
    listeners.forEach((cb) => cb());
  });
}

describe('AppShell layout', () => {
  it('toasty: region na żywo jest od początku, toast pojawia się w ciele aplikacji, nie w panelu', () => {
    stubMatchMedia(false);
    const { container } = render(<AppShell scene={null} />);
    const body = container.querySelector('.app-shell__body')!;
    expect(body.querySelector('[aria-live="polite"]')).toBeInTheDocument();
    act(() => showToast({ text: 'Pobrano ', strong: 'Sony FX3' }));
    const toast = body.querySelector('.toaster .toast')!;
    expect(toast).toHaveTextContent('Pobrano Sony FX3');
    expect(screen.getByRole('complementary')).not.toContainElement(toast as HTMLElement);
  });

  it('shows details in the side panel on desktop', () => {
    stubMatchMedia(false);
    render(<AppShell scene={null} />);
    expect(screen.getByRole('complementary', { name: 'Panel szczegółów' })).toBeInTheDocument();
  });

  it('on mobile shows the selection in a bottom sheet; closing clears the selection', async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    render(<AppShell scene={null} />);
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Sony FX3' })).not.toBeInTheDocument();

    act(() => useGearStore.getState().select({ kind: 'asset', id: 'GR-0001' }));
    const sheet = screen.getByRole('region', { name: 'Sony FX3' });
    expect(sheet).toContainElement(screen.getByRole('button', { name: 'Pobierz' }));

    await user.click(screen.getByRole('button', { name: 'Zamknij panel' }));
    expect(useGearStore.getState().selection).toBeNull();
    expect(screen.queryByRole('region', { name: 'Sony FX3' })).not.toBeInTheDocument();
  });

  it('keeps the scene mounted but hidden outside EXPLORE (no Canvas teardown on tab switch)', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    render(<AppShell scene={<div data-testid="scene" />} />);
    expect(screen.getByTestId('scene')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'LISTA' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByTestId('scene')).toBeInTheDocument();
    expect(screen.getByTestId('scene')).not.toBeVisible();
    await user.click(screen.getByRole('button', { name: 'EXPLORE' }));
    expect(screen.getByTestId('scene')).toBeVisible();
  });

  it('keeps an open action dialog and its typed text when crossing the mobile breakpoint', async () => {
    const setMobile = liveMatchMedia(false);
    const user = userEvent.setup();
    render(<AppShell scene={null} />);
    act(() => useGearStore.getState().select({ kind: 'asset', id: 'GR-0001' }));
    await user.click(screen.getByRole('button', { name: 'Zgłoś usterkę' }));
    const field = screen.getByLabelText('Opis');
    await user.type(field, 'Rysa na obudowie');

    setMobile(true);
    expect(screen.getByRole('region', { name: 'Sony FX3' })).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveAttribute('open');
    expect(screen.getByLabelText('Opis')).toBe(field);
    expect(field).toHaveValue('Rysa na obudowie');
    expect(field).toHaveFocus();

    setMobile(false);
    expect(screen.getByRole('complementary', { name: 'Panel szczegółów' })).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveAttribute('open');
    expect(screen.getByLabelText('Opis')).toBe(field);
    expect(field).toHaveValue('Rysa na obudowie');
    expect(field).toHaveFocus();
  });

  it('z niezapisanym układem LISTA pyta o potwierdzenie; „Wróć do edycji” zostaje w trybie budowy', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().enterBuild();
      useGearStore.getState().addDraftFixture('case');
    });
    render(<AppShell scene={<div data-testid="scene" />} />);
    expect(screen.getByRole('toolbar', { name: 'Tryb budowy' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'LISTA' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Masz niezapisane zmiany układu. Odrzucić je?');
    await user.click(screen.getByRole('button', { name: 'Wróć do edycji' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(useGearStore.getState().view).toBe('explore');
    expect(useGearStore.getState().build?.draft).toHaveLength(2);
  });

  it('„Odrzuć zmiany” wychodzi z trybu budowy i przełącza widok', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().enterBuild();
      useGearStore.getState().addDraftFixture('case');
    });
    render(<AppShell scene={<div data-testid="scene" />} />);
    await user.click(screen.getByRole('button', { name: 'LISTA' }));
    await user.click(screen.getByRole('button', { name: 'Odrzuć zmiany' }));
    expect(useGearStore.getState().build).toBeNull();
    expect(useGearStore.getState().view).toBe('list');
    expect(useGearStore.getState().data.fixtures).toHaveLength(1);
  });

  it('bez zmian wyjście z EXPLORE kończy tryb budowy bez pytania', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().enterBuild();
    });
    render(<AppShell scene={<div data-testid="scene" />} />);
    await user.click(screen.getByRole('button', { name: 'AKTYWNOŚĆ' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(useGearStore.getState().build).toBeNull();
  });

  it('zmiana na członka i Reset demo przy zmianach pytają o potwierdzenie', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().enterBuild();
      useGearStore.getState().addDraftFixture('case');
    });
    render(<AppShell scene={<div data-testid="scene" />} />);
    await user.selectOptions(screen.getByLabelText('Użytkownik'), 'u-member');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(useGearStore.getState().currentUserId).toBe('u-admin');
    await user.click(screen.getByRole('button', { name: 'Wróć do edycji' }));
    await user.click(screen.getByRole('button', { name: 'Reset demo' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Odrzuć zmiany' }));
    expect(useGearStore.getState().build).toBeNull();
  });

  it('„Odrzuć zmiany” przy zmianie na członka przełącza użytkownika i kończy tryb budowy', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().enterBuild();
      useGearStore.getState().addDraftFixture('case');
    });
    render(<AppShell scene={<div data-testid="scene" />} />);
    await user.selectOptions(screen.getByLabelText('Użytkownik'), 'u-member');
    await user.click(screen.getByRole('button', { name: 'Odrzuć zmiany' }));
    expect(useGearStore.getState().currentUserId).toBe('u-member');
    expect(useGearStore.getState().build).toBeNull();
    expect(screen.queryByRole('toolbar', { name: 'Tryb budowy' })).not.toBeInTheDocument();
  });

  it('zmiana na telefon w trybie budowy: pasek pokazuje komunikat, panel da się zamknąć', async () => {
    const setMobile = liveMatchMedia(false);
    const user = userEvent.setup();
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().enterBuild();
      useGearStore.getState().addDraftFixture('case');
    });
    render(<AppShell scene={<div data-testid="scene" />} />);
    setMobile(true);
    const toolbar = screen.getByRole('toolbar', { name: 'Tryb budowy' });
    expect(toolbar).toHaveTextContent('Tryb budowy jest dostępny na komputerze');
    // The draft survives; the build panel is not shown as a sheet on mobile.
    expect(screen.queryByRole('region', { name: 'TRYB BUDOWY' })).not.toBeInTheDocument();
    act(() => useGearStore.getState().select({ kind: 'asset', id: 'GR-0001' }));
    await user.click(screen.getByRole('button', { name: 'Zamknij panel' }));
    expect(screen.queryByRole('button', { name: 'Zamknij panel' })).not.toBeInTheDocument();
    expect(useGearStore.getState().build?.draft).toHaveLength(2);
    setMobile(false);
    // Desktop: the bar moves over the scene (a new element; it keeps no state of its own).
    expect(screen.getByRole('toolbar', { name: 'Tryb budowy' })).not.toHaveTextContent('Tryb budowy jest dostępny na komputerze');
  });

  it('na komputerze pasek trybu budowy leży nad sceną, nie nad całym układem (scena nie zmienia rozmiaru)', () => {
    stubMatchMedia(false);
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().enterBuild();
    });
    render(<AppShell scene={<div data-testid="scene" />} />);
    const toolbar = screen.getByRole('toolbar', { name: 'Tryb budowy' });
    expect(toolbar.closest('.app-shell__build-bar')).not.toBeNull();
    expect(toolbar.closest('main')).toBe(screen.getByTestId('scene').closest('main'));
  });

  it('w trybie budowy panel boczny pokazuje panel modułu', () => {
    stubMatchMedia(false);
    act(() => {
      useGearStore.getState().setCurrentUser('u-admin');
      useGearStore.getState().select({ kind: 'asset', id: 'GR-0001' });
      useGearStore.getState().enterBuild();
    });
    render(<AppShell scene={<div data-testid="scene" />} />);
    const panel = screen.getByRole('complementary', { name: 'Panel szczegółów' });
    expect(panel).toHaveTextContent(/Kliknij moduł/);
    expect(screen.queryByRole('button', { name: 'Pobierz' })).not.toBeInTheDocument();
  });
});

describe('AppShell — brak paska przejściowego', () => {
  afterEach(() => useAuthStore.getState().reset());

  it('po zalogowaniu nie ma paska trybu przejściowego', () => {
    stubMatchMedia(false);
    useAuthStore.setState({ phase: 'member', profile: { id: 'p', email: 'a@b.pl', displayName: 'Ala' } });
    render(<AppShell scene={null} />);
    expect(screen.queryByText(/Tryb przejściowy/)).not.toBeInTheDocument();
  });
});

describe('AppShell — pasek offline', () => {
  const BANNER = 'Brak połączenia — dane mogą być nieaktualne.';

  it('pojawia się przy offline (role=status) i znika po powrocie połączenia', () => {
    stubMatchMedia(false);
    useGearStore.setState({ mode: 'online', workspaceId: 'w1', live: 'live' });
    render(<AppShell scene={null} />);
    expect(screen.queryByText(BANNER)).not.toBeInTheDocument();
    // The live region exists before its text appears (so the change is announced).
    const region = document.querySelector('.app-shell__offline');
    expect(region).toHaveAttribute('role', 'status');
    expect(region).toBeEmptyDOMElement();
    act(() => useGearStore.setState({ live: 'offline' }));
    expect(screen.getByText(BANNER)).toBe(region);
    act(() => useGearStore.setState({ live: 'live' }));
    expect(screen.queryByText(BANNER)).not.toBeInTheDocument();
  });

  it('nie ma go przy łączeniu ani w demo', () => {
    stubMatchMedia(false);
    render(<AppShell scene={null} />);
    expect(screen.queryByText(BANNER)).not.toBeInTheDocument();
    act(() => useGearStore.setState({ mode: 'online', workspaceId: 'w1', live: 'connecting' }));
    expect(screen.queryByText(BANNER)).not.toBeInTheDocument();
  });
});

describe('AppShell — telefon: pasek „Stan magazynu”', () => {
  const peek = () => screen.queryByRole('button', { name: /^Stan magazynu:/ });

  it('bez zaznaczenia: pasek; tap rozwija pełny stan; zamknięcie wraca do paska z fokusem', async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    render(<AppShell scene={null} />);
    expect(peek()).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Stan magazynu' })).toBeNull();

    await user.click(peek()!);
    const sheet = screen.getByRole('region', { name: 'Stan magazynu' });
    expect(sheet).toHaveTextContent('Kto ma sprzęt');
    expect(peek()).toBeNull(); // hidden while the sheet is open

    await user.click(screen.getByRole('button', { name: 'Zamknij panel' }));
    expect(screen.queryByRole('region', { name: 'Stan magazynu' })).toBeNull();
    expect(peek()).toHaveFocus();
  });

  it('fokus wraca na pasek, nawet gdy przeglądarka zgubiła go po ukryciu paska', async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    render(<AppShell scene={null} />);
    await user.click(peek()!);
    (document.activeElement as HTMLElement | null)?.blur(); // a real browser blurs the hidden bar
    await user.keyboard('{Escape}');
    expect(peek()).toHaveFocus();
  });

  it('uchwyt („Zwiń panel”) też wraca do paska', async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    render(<AppShell scene={null} />);
    await user.click(peek()!);
    await user.click(screen.getByRole('button', { name: 'Zwiń panel' }));
    expect(screen.queryByRole('region', { name: 'Stan magazynu' })).toBeNull();
    expect(peek()).toBeVisible();
  });

  it('zaznaczenie otwiera kartę jak dotąd; odznaczenie wraca do paska (nie do rozwiniętego stanu)', async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    render(<AppShell scene={null} />);
    await user.click(peek()!);
    act(() => useGearStore.getState().select({ kind: 'asset', id: 'GR-0001' }));
    expect(screen.getByRole('region', { name: 'Sony FX3' })).toBeInTheDocument();
    expect(peek()).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Zamknij panel' }));
    expect(screen.queryByRole('region')).toBeNull();
    expect(peek()).toBeVisible();
  });

  it('desktop: bez paska', () => {
    stubMatchMedia(false);
    render(<AppShell scene={null} />);
    expect(peek()).toBeNull();
  });
});
