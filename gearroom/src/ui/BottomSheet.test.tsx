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

  it('subtitle: a quiet line under the title, not part of the region name', () => {
    render(<BottomSheet open onClose={() => {}} title="Sony FX3" subtitle="KAMERA · GR-0001"><p>Treść karty</p></BottomSheet>);
    expect(screen.getByRole('region', { name: 'Sony FX3' })).toHaveTextContent('KAMERA · GR-0001');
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

  describe('focus', () => {
    function Harness({ open, title = 'Sony FX3', docked }: { open: boolean; title?: string; docked?: boolean }) {
      return (
        <>
          <button type="button">Wyzwalacz</button>
          <BottomSheet open={open} onClose={() => {}} title={title} docked={docked}>
            <button type="button">W środku</button>
          </BottomSheet>
        </>
      );
    }

    it('moves focus to the title on open and restores it to the trigger on close', () => {
      const { rerender } = render(<Harness open={false} />);
      const trigger = screen.getByRole('button', { name: 'Wyzwalacz' });
      trigger.focus();
      rerender(<Harness open />);
      expect(screen.getByRole('heading', { name: 'Sony FX3' })).toHaveFocus();
      rerender(<Harness open={false} />);
      expect(trigger).toHaveFocus();
    });

    it('does not refocus when the open sheet re-renders for a new selection', () => {
      const { rerender } = render(<Harness open />);
      const inner = screen.getByRole('button', { name: 'W środku' });
      inner.focus();
      rerender(<Harness open title="Rode NTG5" />);
      expect(inner).toHaveFocus();
    });

    it('does not restore focus on close when focus has moved elsewhere', () => {
      const { rerender } = render(<Harness open={false} />);
      const trigger = screen.getByRole('button', { name: 'Wyzwalacz' });
      trigger.focus();
      rerender(<Harness open />);
      const other = document.createElement('button');
      document.body.append(other);
      other.focus();
      rerender(<Harness open={false} />);
      expect(other).toHaveFocus();
      other.remove();
    });

    it('does not take focus from an open modal dialog', () => {
      const dialog = document.createElement('dialog');
      const field = document.createElement('textarea');
      dialog.append(field);
      document.body.append(dialog);
      dialog.showModal();
      field.focus();
      render(<Harness open />);
      expect(field).toHaveFocus();
      dialog.remove();
    });

    it('docked (desktop) renders as the side panel without sheet chrome or focus moves', () => {
      const trigger = document.createElement('button');
      document.body.append(trigger);
      trigger.focus();
      render(<Harness open={false} docked />);
      expect(screen.getByRole('complementary', { name: 'Panel szczegółów' })).toContainElement(
        screen.getByRole('button', { name: 'W środku' }),
      );
      expect(screen.queryByRole('button', { name: 'Zamknij panel' })).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
      trigger.remove();
    });
  });
});
