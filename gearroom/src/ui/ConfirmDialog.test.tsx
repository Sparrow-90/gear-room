import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

function setup(open = true) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const user = userEvent.setup();
  render(
    <ConfirmDialog
      open={open}
      title="NIEZAPISANE ZMIANY"
      message="Masz niezapisane zmiany układu. Odrzucić je?"
      confirmLabel="Odrzuć zmiany"
      cancelLabel="Wróć do edycji"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />,
  );
  return { onConfirm, onCancel, user };
}

describe('ConfirmDialog', () => {
  it('zamknięty nic nie renderuje', () => {
    setup(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('pokazuje tytuł i treść, fokus na bezpiecznym przycisku', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'NIEZAPISANE ZMIANY' });
    expect(dialog).toHaveAttribute('open');
    expect(dialog).toHaveTextContent('Masz niezapisane zmiany układu. Odrzucić je?');
    expect(screen.getByRole('button', { name: 'Wróć do edycji' })).toHaveFocus();
  });

  it('potwierdzenie → onConfirm, anulowanie → onCancel', async () => {
    const { onConfirm, onCancel, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Odrzuć zmiany' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Wróć do edycji' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('Escape (zdarzenie cancel) → onCancel', () => {
    const { onCancel, onConfirm } = setup();
    const cancel = new Event('cancel', { cancelable: true });
    fireEvent(screen.getByRole('dialog'), cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('klik w tło → onCancel, klik w treść nie', async () => {
    const { onCancel, user } = setup();
    await user.click(screen.getByText('Masz niezapisane zmiany układu. Odrzucić je?'));
    expect(onCancel).not.toHaveBeenCalled();
    await user.click(screen.getByRole('dialog'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
