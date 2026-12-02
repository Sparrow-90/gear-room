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
    expect(screen.getByRole('button', { name: 'Zapisz układ' })).toBeInTheDocument();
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
