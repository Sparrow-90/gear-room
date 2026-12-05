import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { BuildToolbar } from './BuildToolbar';

const WARNING = 'Ktoś właśnie zmienił układ pokoju — zapis może się nie udać.';
const DISCARD = { name: 'Odrzuć moje zmiany' };

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }));
  act(() => {
    useGearStore.getState().setCurrentUser('u-admin');
    useGearStore.getState().enterBuild();
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('BuildToolbar — zmiana układu przez kogoś innego', () => {
  it('bez zmiany z zewnątrz ostrzeżenia nie ma', () => {
    render(<BuildToolbar />);
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', DISCARD)).not.toBeInTheDocument();
  });

  it('pokazuje ostrzeżenie (alert) z „Odrzuć moje zmiany”; szkic zostaje, dopóki użytkownik nie zdecyduje', () => {
    act(() => useGearStore.getState().addDraftFixture('case'));
    const draft = useGearStore.getState().build!.draft;
    render(<BuildToolbar />);
    act(() => useGearStore.setState({ layoutChangedRemotely: true }));
    expect(screen.getByRole('alert')).toHaveTextContent(WARNING);
    expect(screen.getByRole('button', DISCARD)).toBeInTheDocument();
    expect(useGearStore.getState().build?.draft).toBe(draft);
  });

  it('„Odrzuć moje zmiany” wychodzi z trybu budowy i przeładowuje dane', async () => {
    const reload = vi.fn(async () => true);
    useGearStore.setState({ layoutChangedRemotely: true, reloadWorkspace: reload });
    const user = userEvent.setup();
    render(<BuildToolbar />);
    await user.click(screen.getByRole('button', DISCARD));
    expect(useGearStore.getState().build).toBeNull();
    expect(useGearStore.getState().layoutChangedRemotely).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('BuildToolbar — w trakcie zapisu', () => {
  it('„Odrzuć moje zmiany” jest nieaktywny, dopóki zapis trwa', () => {
    useGearStore.setState((s) => ({ layoutChangedRemotely: true, build: s.build && { ...s.build, saving: true } }));
    render(<BuildToolbar />);
    expect(screen.getByRole('button', DISCARD)).toBeDisabled();
    act(() => useGearStore.setState((s) => ({ build: s.build && { ...s.build, saving: false } })));
    expect(screen.getByRole('button', DISCARD)).toBeEnabled();
  });
});

describe('BuildToolbar — zapis jest w panelu kamery', () => {
  it('pasek nie ma przycisków „Anuluj” ani „Zapisz układ”', () => {
    render(<BuildToolbar />);
    expect(screen.queryByRole('button', { name: 'Anuluj' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Zapisz układ/ })).not.toBeInTheDocument();
  });

  it('błąd zapisu tego szkicu jest alertem, który znika po zmianie szkicu', () => {
    act(() => { useGearStore.getState().addDraftFixture('case'); });
    render(<BuildToolbar />);
    act(() => useGearStore.setState({ lastError: 'NETWORK' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    act(() => useGearStore.setState((s) => ({ build: { ...s.build!, attempt: { draft: s.build!.draft, n: 1 } } })));
    expect(screen.getByRole('alert')).toHaveTextContent('Brak połączenia z serwerem. Spróbuj ponownie.');
    act(() => useGearStore.getState().rotateDraftFixture('F-B'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('BuildToolbar — biblioteka', () => {
  it('„Tablica” dodaje tablicę przy ścianie', async () => {
    const user = userEvent.setup();
    render(<BuildToolbar />);
    await user.click(screen.getByRole('button', { name: 'Tablica' }));
    expect(useGearStore.getState().build!.draft.at(-1)).toMatchObject({ type: 'pegboard', rotation: 0 });
  });
});
