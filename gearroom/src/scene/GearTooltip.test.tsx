import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GearTooltip } from './GearTooltip';

const available = { name: 'Sony FX3', meta: 'GR-0001 · A·2·1', status: 'Dostępny', checkedOut: false };

describe('GearTooltip', () => {
  it('shows the name in bold, code and slot, and the status label', () => {
    const { container } = render(<GearTooltip content={available} instant={false} />);
    expect(screen.getByText('Sony FX3').tagName).toBe('B');
    expect(screen.getByText('GR-0001 · A·2·1')).toBeInTheDocument();
    expect(screen.getByText('Dostępny')).toBeInTheDocument();
    expect(screen.queryByText(/przez/)).toBeNull();
    const tip = container.querySelector('.gear-tip');
    expect(tip).toHaveAttribute('data-placement', 'top');
    expect(tip).toHaveAttribute('data-instant', 'false');
  });

  it('names the holder of checked-out gear', () => {
    render(<GearTooltip content={{ ...available, status: 'Pobrany', checkedOut: true, holder: 'Kuba' }} instant={false} />);
    expect(screen.getByText('Pobrany')).toBeInTheDocument();
    expect(screen.getByText('przez Kuba')).toBeInTheDocument();
  });

  it('marks an instant tooltip so it skips the entry animation', () => {
    const { container } = render(<GearTooltip content={available} instant />);
    expect(container.querySelector('.gear-tip')).toHaveAttribute('data-instant', 'true');
  });

  it('marks a leaving tooltip so the CSS plays the exit', () => {
    const { container, rerender } = render(<GearTooltip content={available} instant={false} />);
    expect(container.querySelector('.gear-tip')).toHaveAttribute('data-leaving', 'false');
    rerender(<GearTooltip content={available} instant={false} leaving />);
    expect(container.querySelector('.gear-tip')).toHaveAttribute('data-leaving', 'true');
  });
});
