import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSeed } from '../domain/seed';
import { useGearStore } from '../store/useGearStore';
import { StockPeek } from './StockPeek';

beforeEach(() => {
  useGearStore.setState({ ...useGearStore.getInitialState(), data: createSeed() });
});

describe('StockPeek', () => {
  it('liczniki w trzech kolumnach i pełna nazwa dostępna; uwaga bez akcentu, gdy 0', () => {
    render(<StockPeek onOpen={() => {}} />);
    const peek = screen.getByRole('button', { name: 'Stan magazynu: 4 dostępne, 0 pobrane, 0 wymaga uwagi — rozwiń' });
    expect([...peek.querySelectorAll('.stock-peek__stat')].map((e) => e.textContent)).toEqual(['4 dostępne', '0 pobrane', '0 wymaga uwagi']);
    expect(peek).toHaveAttribute('aria-expanded', 'false');
    expect(peek.querySelector('[data-warn]')).toBeNull();
  });

  it('usterka: część „uwaga” w akcencie', () => {
    const s = createSeed();
    useGearStore.setState({ data: { ...s, assets: s.assets.map((a, i) => (i === 0 ? { ...a, status: 'NEEDS_ATTENTION' as const } : a)) } });
    render(<StockPeek onOpen={() => {}} />);
    expect(screen.getByRole('button', { name: /3 dostępne, 0 pobrane, 1 wymaga uwagi/ }).querySelector('[data-warn]')).toHaveTextContent('1 wymaga uwagi');
  });

  it('pusty magazyn: „Magazyn jest pusty” zamiast liczników', () => {
    useGearStore.setState({ data: { ...createSeed(), assets: [] } });
    render(<StockPeek onOpen={() => {}} />);
    expect(screen.getByRole('button', { name: 'Stan magazynu: magazyn jest pusty — rozwiń' })).toHaveTextContent('Magazyn jest pusty');
  });

  it('klik, Enter i spacja rozwijają', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<StockPeek onOpen={onOpen} />);
    const peek = screen.getByRole('button');
    await user.click(peek);
    peek.focus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onOpen).toHaveBeenCalledTimes(3);
  });
});
