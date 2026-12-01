import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useGearStore } from '../store/useGearStore';
import { ListView } from './ListView';

beforeEach(() => {
  localStorage.clear();
  useGearStore.setState(useGearStore.getInitialState());
});

describe('ListView', () => {
  it('renders a row per asset', () => {
    render(<ListView />);
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4);
  });

  it('selects an asset on click', async () => {
    const user = userEvent.setup();
    render(<ListView />);
    await user.click(screen.getByText('Rode NTG5'));
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0003' });
  });

  it('selects an asset on Enter for a focused row', async () => {
    const user = userEvent.setup();
    render(<ListView />);
    screen.getByRole('row', { name: /Rode NTG5/ }).focus();
    await user.keyboard('{Enter}');
    expect(useGearStore.getState().selection).toEqual({ kind: 'asset', id: 'GR-0003' });
  });

  it('marks the selected row with aria-current', async () => {
    const user = userEvent.setup();
    render(<ListView />);
    await user.click(screen.getByText('Rode NTG5'));
    expect(screen.getByRole('row', { name: /Rode NTG5/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('row', { name: /Sony FX3/ })).not.toHaveAttribute('aria-current');
  });
});
