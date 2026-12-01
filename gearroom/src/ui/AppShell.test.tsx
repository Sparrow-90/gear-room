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
});
