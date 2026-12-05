import { createShelfSeed } from './domain/seed';
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { useGearStore } from './store/useGearStore';
import { AppShell } from './ui/AppShell';

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState({ ...useGearStore.getInitialState(), data: createShelfSeed() });
  // jsdom has no WebGL; stub getContext with the same null result to avoid its "Not implemented" noise.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => vi.restoreAllMocks());

describe('App without WebGL', () => {
  it('shows the fallback notice, hides EXPLORE and renders the list', () => {
    expect(useGearStore.getState().view).toBe('explore');
    render(<App />);
    expect(screen.getByRole('status')).toHaveTextContent('Widok 3D niedostępny na tym urządzeniu. Używasz listy.');
    const tabs = screen.getByRole('navigation', { name: 'Widoki' });
    expect(within(tabs).queryByRole('button', { name: 'EXPLORE' })).not.toBeInTheDocument();
    expect(within(tabs).getByRole('button', { name: 'LISTA' })).toHaveAttribute('aria-current', 'page');
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(7);
    expect(useGearStore.getState().view).toBe('list');
  });

  it('renders the list immediately when the store still says explore (no empty frame)', () => {
    render(<AppShell scene={null} />);
    expect(useGearStore.getState().view).toBe('explore');
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(7);
  });
});
