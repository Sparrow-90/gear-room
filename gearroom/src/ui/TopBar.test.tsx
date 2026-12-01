import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
