import { useId } from 'react';
import { useModalDialog } from './useModalDialog';
import './shared.css';
import './ActionDialog.css';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm(): void;
  onCancel(): void;
}

/** Generic yes/no modal on the native `<dialog>` (same shell as ActionDialog). Escape and the backdrop cancel. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  if (!props.open) return null;
  return <OpenConfirm {...props} />;
}

function OpenConfirm({ title, message, confirmLabel, cancelLabel = 'Anuluj', onConfirm, onCancel }: ConfirmDialogProps) {
  const titleId = useId();
  const messageId = useId();
  // The safe choice takes focus, so Enter never discards anything by accident.
  // No exit animation: the owner acts (and unmounts the prompt) at once; a closing parent plays its own exit.
  const { dialogProps, focusFirst } = useModalDialog(onCancel);

  return (
    <dialog {...dialogProps} className="action-dialog" aria-labelledby={titleId} aria-describedby={messageId}>
      <div className="action-dialog__inner">
        <header className="action-dialog__head">
          <h2 id={titleId} className="action-dialog__title">{title}</h2>
        </header>
        <div className="action-dialog__body">
          <p id={messageId} className="confirm-dialog__message">{message}</p>
          <div className="action-dialog__actions">
            <button type="button" className="btn btn--primary" onClick={onConfirm}>{confirmLabel}</button>
            <button ref={focusFirst} type="button" className="btn" onClick={onCancel}>{cancelLabel}</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
