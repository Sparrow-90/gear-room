import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BottomSheet } from './BottomSheet';

describe('BottomSheet', () => {
  it('renders the title and children when open', () => {
    render(<BottomSheet open onClose={() => {}} title="Sony FX3"><p>Treść karty</p></BottomSheet>);
    const sheet = screen.getByRole('region', { name: 'Sony FX3' });
    expect(sheet).toHaveTextContent('Sony FX3');
    expect(screen.getByText('Treść karty')).toBeVisible();
  });

  it('renders nothing when closed', () => {
    render(<BottomSheet open={false} onClose={() => {}} title="Sony FX3"><p>Treść karty</p></BottomSheet>);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(screen.queryByText('Treść karty')).not.toBeInTheDocument();
  });

  it('calls onClose on Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<BottomSheet open onClose={onClose} title="Sony FX3"><p>Treść karty</p></BottomSheet>);
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose from the close button', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<BottomSheet open onClose={onClose} title="Sony FX3"><p>Treść karty</p></BottomSheet>);
    await user.click(screen.getByRole('button', { name: 'Zamknij panel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('collapses to the header and keeps the content mounted', async () => {
    const user = userEvent.setup();
    render(<BottomSheet open onClose={() => {}} title="Sony FX3"><p>Treść karty</p></BottomSheet>);
    const handle = screen.getByRole('button', { name: 'Zwiń panel' });
    expect(handle).toHaveAttribute('aria-expanded', 'true');
    await user.click(handle);
    expect(screen.getByRole('button', { name: 'Rozwiń panel' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Treść karty')).not.toBeVisible();
  });

  const fields = {
    textarea: () => <textarea aria-label="Pole" />,
    input: () => <input aria-label="Pole" />,
    select: () => <select aria-label="Pole"><option>A</option></select>,
  };

  it.each(Object.keys(fields) as (keyof typeof fields)[])('ignores Escape pressed inside a %s', async (tag) => {
    const Field = fields[tag];
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<BottomSheet open onClose={onClose} title="Sony FX3"><Field /></BottomSheet>);
    screen.getByLabelText('Pole').focus();
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
  });
});
