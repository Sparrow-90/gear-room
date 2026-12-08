import { useId } from 'react';
import { useModalDialog } from './useModalDialog';
import './shared.css';
import './ActionDialog.css';

/** Account deletion modal (online only). Shell on the native `<dialog>`; Escape and the backdrop cancel. */
export function DeleteAccountDialog({ onClose }: { onClose(): void }) {
  const titleId = useId();
  const { dialogProps, focusFirst } = useModalDialog((exit) => exit(onClose));

  return (
    <dialog {...dialogProps} className="action-dialog" aria-labelledby={titleId}>
      <div className="action-dialog__inner">
        <header className="action-dialog__head">
          <h2 id={titleId} className="action-dialog__title">USUŃ KONTO</h2>
        </header>
        <div className="action-dialog__body">
          <div className="action-dialog__actions">
            <button ref={focusFirst} type="button" className="btn" onClick={onClose}>Anuluj</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
