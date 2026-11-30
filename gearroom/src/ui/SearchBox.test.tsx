import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { searchAssets } from '../domain/search';
import { useGearStore } from '../store/useGearStore';
import { SearchBox } from './SearchBox';
import { TopBar } from './TopBar';

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
});

describe('SearchBox', () => {
  it('shows an empty state when nothing matches', async () => {
    const user = userEvent.setup();
    render(<SearchBox />);
    await user.type(screen.getByRole('searchbox'), 'xyz');
    expect(screen.getByText('Brak wyników. Zmień zapytanie.')).toBeInTheDocument();
  });

  it('focuses the chosen asset and closes the dropdown', async () => {
    const user = userEvent.setup();
    render(<SearchBox />);
    await user.type(screen.getByRole('searchbox'), 'fx3');
    await user.click(screen.getByRole('button', { name: /Sony FX3/ }));
    expect(useGearStore.getState().focus?.assetId).toBe('GR-0001');
    expect(screen.queryByRole('button', { name: /Sony FX3/ })).not.toBeInTheDocument();
  });

  it('picks the first result on Enter and keeps focus in the input', async () => {
    const user = userEvent.setup();
    render(<SearchBox />);
    const input = screen.getByRole('searchbox');
    const results = searchAssets(useGearStore.getState().data.assets, 'GR-');
    expect(results.length).toBeGreaterThan(1);
    await user.type(input, 'GR-');
    await user.keyboard('{Enter}');
    expect(useGearStore.getState().focus?.assetId).toBe(results[0].id);
    expect(screen.queryByRole('button', { name: new RegExp(results[0].name) })).not.toBeInTheDocument();
    expect(input).toHaveFocus();
  });

  it('returns focus to the input after choosing with a click', async () => {
    const user = userEvent.setup();
    render(<SearchBox />);
    await user.type(screen.getByRole('searchbox'), 'fx3');
    await user.click(screen.getByRole('button', { name: /Sony FX3/ }));
    expect(screen.getByRole('searchbox')).toHaveFocus();
  });

  it('closes the dropdown on an outside click', async () => {
    const user = userEvent.setup();
    render(<><SearchBox /><button type="button">Poza</button></>);
    await user.type(screen.getByRole('searchbox'), 'fx3');
    expect(screen.getByRole('button', { name: /Sony FX3/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Poza' }));
    expect(screen.queryByRole('button', { name: /Sony FX3/ })).not.toBeInTheDocument();
  });
});

describe('SearchBox on mobile', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true, media: query, addEventListener() {}, removeEventListener() {},
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('drops the keyboard and closes the search cell after choosing a result', async () => {
    const user = userEvent.setup();
    render(<TopBar />);
    const toggle = screen.getByRole('button', { name: 'Szukaj' });
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.type(screen.getByRole('searchbox'), 'fx3');
    await user.click(screen.getByRole('button', { name: /Sony FX3/ }));
    expect(useGearStore.getState().focus?.assetId).toBe('GR-0001');
    expect(screen.getByRole('searchbox')).not.toHaveFocus();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });
});
