import { useEffect, useId, useRef, type KeyboardEvent, type MouseEvent, type SyntheticEvent } from 'react';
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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const pressedOnBackdrop = useRef(false);
  const closingByUs = useRef(false);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    const returnTo = document.activeElement;
    closingByUs.current = false;
    if (!el.hasAttribute('open')) el.showModal();
    // The safe choice takes focus, so Enter never discards anything by accident.
    cancelRef.current?.focus();
    return () => {
      closingByUs.current = true;
      if (el.hasAttribute('open')) el.close();
      if (returnTo instanceof HTMLElement && returnTo.isConnected) returnTo.focus();
    };
  }, []);

  // The browser can close a modal on its own (e.g. Android back gesture) without a cancelable `cancel`.
  const onNativeClose = (e: SyntheticEvent<HTMLDialogElement>) => {
    if (!e.currentTarget.hasAttribute('open') && !closingByUs.current) onCancel();
  };
  const onDialogCancel = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    onCancel();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === 'Escape') e.stopPropagation();
  };
  const onBackdropMouseDown = (e: MouseEvent<HTMLDialogElement>) => {
    pressedOnBackdrop.current = e.target === e.currentTarget;
  };
  const onBackdropClick = (e: MouseEvent<HTMLDialogElement>) => {
    const fromBackdrop = pressedOnBackdrop.current;
    pressedOnBackdrop.current = false;
    if (fromBackdrop && e.target === e.currentTarget) onCancel();
  };

  return (
    <dialog
      ref={dialogRef}
      className="action-dialog"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      onCancel={onDialogCancel}
      onClose={onNativeClose}
      onKeyDown={onKeyDown}
      onMouseDown={onBackdropMouseDown}
      onClick={onBackdropClick}
    >
      <div className="action-dialog__inner">
        <header className="action-dialog__head">
          <h2 id={titleId} className="action-dialog__title">{title}</h2>
        </header>
        <div className="action-dialog__body">
          <p id={messageId} className="confirm-dialog__message">{message}</p>
          <div className="action-dialog__actions">
            <button type="button" className="btn btn--primary" onClick={onConfirm}>{confirmLabel}</button>
            <button ref={cancelRef} type="button" className="btn" onClick={onCancel}>{cancelLabel}</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
