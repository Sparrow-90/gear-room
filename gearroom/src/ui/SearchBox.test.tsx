import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { SearchBox } from './SearchBox';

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
});
