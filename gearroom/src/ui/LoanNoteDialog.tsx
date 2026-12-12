import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { NOTE_MAX, noteLength, normalizeNote } from '../domain/loanNote';
import { activeLoan } from '../domain/rules';
import { uuid } from '../lib/uuid';
import { errorMessage, useGearStore, type StoreError } from '../store/useGearStore';
import { ConfirmDialog } from './ConfirmDialog';
import { noteToast } from './toast/actionToasts';
import { toastScope } from './toast/toastStore';
import { useModalDialog, type DialogExit } from './useModalDialog';
import './shared.css';
import './ActionDialog.css';

/** The shared NOT_BORROWER text is about returning; this dialog has its own (like `nameError` in the profile). */
const noteError = (code: StoreError | null): string =>
  code === 'NOT_BORROWER' ? 'Tylko osoba, która pobrała, lub administrator może zmienić notatkę.'
    : errorMessage[code ?? 'NETWORK'];

/**
 * Edits the note of the asset's active loan (borrower or admin). „Zapisz” is active only after a change (compared
 * after normalization); an empty field removes the note. Cancel and Escape ask before discarding a change.
 * If the loan it was opened for ends meanwhile (realtime), the dialog stays open, keeps the text and disables saving.
 */
export function LoanNoteDialog({ assetId, onClose }: { assetId: string; onClose(): void }) {
  const titleId = useId();
  const fieldId = useId();
  const store = useGearStore.getState;
  const asset = useGearStore((s) => s.data.assets.find((a) => a.id === assetId));
  const loanId = useGearStore((s) => activeLoan(s.data, assetId)?.id ?? null);
  const liveNote = useGearStore((s) => activeLoan(s.data, assetId)?.note ?? '');
  // The dialog belongs to the loan that was active when it opened. If that loan ends (even if someone checks the
  // asset out again meanwhile), it stops tracking the asset: the last text stays, saving is off, a notice explains.
  const [openLoanId] = useState(loanId);
  const ended = openLoanId === null || loanId !== openLoanId;
  const loanNote = ended ? null : liveNote;

  // The last known asset and note: if the loan (or asset) disappears meanwhile, the dialog keeps showing them.
  const [shown, setShown] = useState(() => ({ name: asset?.name ?? '', code: asset?.assetCode ?? '' }));
  if (asset && (asset.name !== shown.name || asset.assetCode !== shown.code)) setShown({ name: asset.name, code: asset.assetCode });
  const [base, setBase] = useState(loanNote ?? '');
  const [text, setText] = useState(base);
  // An untouched field follows an external change of the note; an edited one keeps the draft.
  if (loanNote !== null && loanNote !== base) {
    setBase(loanNote);
    if (text === base) setText(loanNote);
  }

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  // One operationId per text: a retry of the same text (e.g. after NETWORK) is idempotent on the server,
  // while a different text after a failure gets a fresh one so it is not swallowed as a duplicate.
  const op = useRef<{ note: string; id: string } | null>(null);

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  // A stale store error never shows here; this dialog shows only the result of its own save.
  useEffect(() => {
    store().clearError();
  }, [store]);

  const normalized = normalizeNote(text) ?? '';
  const length = noteLength(normalized);
  const tooLong = length > NOTE_MAX;
  const dirty = normalized !== (normalizeNote(base) ?? '');

  const requestClose = (close: DialogExit) => {
    // Mid-save, Escape and a backdrop click do nothing (no „Odrzucić zmiany?” over a running request).
    if (busy) return;
    if (dirty) setConfirming(true);
    else close(onClose);
  };
  const { dialogProps, focusFirst, exit } = useModalDialog(requestClose);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !dirty || tooLong || ended) return;
    setBusy(true);
    setError(null);
    if (op.current?.note !== normalized) op.current = { note: normalized, id: uuid() };
    const say = toastScope();
    let failure: string | null = null;
    try {
      if (!(await store().setLoanNote(assetId, normalized, op.current.id))) failure = noteError(store().lastError);
    } catch {
      failure = errorMessage.NETWORK;
    } finally {
      if (alive.current) setBusy(false);
    }
    // Saved even if the dialog went away meanwhile (e.g. the card closed).
    if (!failure) say(noteToast(normalized));
    if (!alive.current) return;
    if (failure) setError(failure);
    else exit(onClose);
  };

  return (
    <>
      <dialog {...dialogProps} className="action-dialog" aria-labelledby={titleId}>
        <form className="action-dialog__inner" onSubmit={save}>
          <header className="action-dialog__head">
            <h2 id={titleId} className="action-dialog__title">NOTATKA · {shown.name}</h2>
            <span className="action-dialog__code">{shown.code}</span>
          </header>
          <div className="action-dialog__body">
            <div className="action-dialog__field">
              <div className="action-dialog__labelrow">
                <label htmlFor={`${fieldId}-input`}>Notatka</label>
                <span
                  id={`${fieldId}-count`}
                  className={tooLong ? 'action-dialog__count action-dialog__count--over' : 'action-dialog__count'}
                >
                  {length} / {NOTE_MAX}
                  {tooLong && ' · za długa'}
                </span>
              </div>
              <textarea
                ref={focusFirst}
                id={`${fieldId}-input`}
                value={text}
                onChange={(e) => { setText(e.target.value); setError(null); }}
                rows={4}
                aria-invalid={tooLong}
                aria-describedby={`${fieldId}-hint ${fieldId}-count`}
              />
              <p id={`${fieldId}-hint`} className="action-dialog__hint">Puste pole usuwa notatkę. Zmiana trafi do historii.</p>
            </div>
            {ended ? (
              <p role="alert" className="action-dialog__error">To wypożyczenie już się zakończyło.</p>
            ) : (
              error && <p key={error} role="alert" className="action-dialog__error">{error}</p>
            )}
            <div className="action-dialog__actions">
              <button type="button" className="btn" disabled={busy} onClick={() => requestClose(exit)}>Anuluj</button>
              <button type="submit" className="btn btn--primary" disabled={!dirty || tooLong || busy || ended}>Zapisz</button>
            </div>
          </div>
        </form>
      </dialog>
      <ConfirmDialog
        open={confirming}
        title="NIEZAPISANE ZMIANY"
        message="Odrzucić zmiany?"
        confirmLabel="Odrzuć zmiany"
        cancelLabel="Wróć do edycji"
        onConfirm={() => { setConfirming(false); exit(onClose); }}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
