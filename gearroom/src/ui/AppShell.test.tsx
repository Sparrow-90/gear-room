import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { AppShell } from './AppShell';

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

describe('AppShell layout', () => {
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
});
