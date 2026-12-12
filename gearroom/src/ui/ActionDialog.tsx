import { useEffect, useId, useRef, useState, type JSX } from 'react';
import { NOTE_MAX, noteLength, normalizeNote } from '../domain/loanNote';
import { slotAccepts } from '../domain/mounts';
import { isAdmin as isAdminIn } from '../domain/ruleHelpers';
import { activeLoan, openIssue } from '../domain/rules';
import { selectAssetView } from '../domain/selectors';
import type { GearState, ReturnCondition } from '../domain/types';
import { uuid } from '../lib/uuid';
import { errorMessage, useGearStore } from '../store/useGearStore';
import { actorName } from './actorName';
import { checkoutToast, reportToast, returnToast } from './toast/actionToasts';
import { toastScope, type ToastInput } from './toast/toastStore';
import { StatusBadge } from './StatusBadge';
import { useModalDialog } from './useModalDialog';
import './shared.css';
import './ActionDialog.css';

export type DialogAction = 'checkout' | 'return' | 'report';

export interface ActionDialogProps {
  action: DialogAction | null;
  assetId: string;
  onClose(): void;
  onDone(message: string): void;
}

const TITLE: Record<DialogAction, string> = {
  checkout: 'POBRANIE',
  return: 'ZWROT',
  report: 'ZGŁOSZENIE USTERKI',
};

/** Shown when a live reload made the open action invalid (someone else acted on the asset meanwhile). */
export const CHANGED_NOTICE = 'Ktoś właśnie zmienił stan tego sprzętu.';

/** Whether `action` is still allowed on the asset in `d` (the same conditions as the domain rules). */
function actionAllowed(d: GearState, action: DialogAction, assetId: string, userId: string): boolean {
  const asset = d.assets.find((a) => a.id === assetId);
  if (!asset) return false;
  if (action === 'checkout') return asset.status === 'AVAILABLE' && !openIssue(d, assetId);
  if (action === 'return') {
    const loan = activeLoan(d, assetId);
    return !!loan && (loan.borrowerId != null && loan.borrowerId === userId || isAdminIn(d, userId));
  }
  return asset.status !== 'ARCHIVED' && !openIssue(d, assetId);
}

/** Modal card for checkout, return and issue report. `action === null` means closed. */
export function ActionDialog({ action, assetId, onClose, onDone }: ActionDialogProps): JSX.Element | null {
  if (action === null) return null;
  // Remount per action/asset so each opening starts with a clean form and a fresh operationId.
  return <OpenDialog key={`${action}:${assetId}`} action={action} assetId={assetId} onClose={onClose} onDone={onDone} />;
}

function OpenDialog({ action, assetId, onClose, onDone }: ActionDialogProps & { action: DialogAction }) {
  const data = useGearStore((s) => s.data);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const lastError = useGearStore((s) => s.lastError);
  const store = useGearStore.getState;
  const titleId = useId();

  const [opId] = useState(uuid);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  // The store error is global; only show it once this dialog has run an action, never a stale one on open.
  const [attempts, setAttempts] = useState(0);
  const [condition, setCondition] = useState<ReturnCondition>('OK');
  const [note, setNote] = useState('');
  const [slotId, setSlotId] = useState(() => selectAssetView(data, assetId)?.homeSlot?.id ?? '');
  const [report, setReport] = useState('');
  const [checkoutNote, setCheckoutNote] = useState('');
  const noteId = useId();

  const { dialogProps, focusFirst, exit } = useModalDialog((close, via) => {
    // Mid-request a backdrop click does nothing (Anuluj is disabled too), so the success close and its message win.
    if (via === 'backdrop' && busyRef.current) return;
    close(onClose);
  });

  // A stale store error must not show on open (it is shown only after an attempt in this dialog).
  useEffect(() => {
    store().clearError();
  }, [store]);

  // The last view of the asset: if it disappears (a live reload), the dialog keeps showing it with the notice.
  const current = selectAssetView(data, assetId);
  const [kept, setKept] = useState(() => ({ data, view: current }));
  if (current && kept.data !== data) setKept({ data, view: current });
  // Only a change after opening counts (and never the result of this dialog's own action).
  const [allowedAtOpen] = useState(() => actionAllowed(data, action, assetId, currentUserId));
  const [succeeded, setSucceeded] = useState(false);
  const view = current ?? kept.view;
  if (!view) return null;
  const gone = !current;
  const changed = allowedAtOpen && !busy && !succeeded && !actionAllowed(data, action, assetId, currentUserId);

  const { asset, homeSlot, fixture, loan } = view;
  const isAdmin = data.users.find((u) => u.id === currentUserId)?.role === 'admin';
  const normalizedCheckoutNote = normalizeNote(checkoutNote);
  const checkoutNoteLength = noteLength(normalizedCheckoutNote ?? '');
  const checkoutNoteTooLong = checkoutNoteLength > NOTE_MAX;
  // Slots of the home fixture that take the asset's category (the return rule's SLOT_MOUNT_MISMATCH).
  const fixtureSlots = fixture ? data.slots.filter((s) => s.fixtureId === fixture.id && slotAccepts(data, s.id, asset.category)) : [];

  // The same opId is reused on retry (e.g. after NETWORK), so a request that did reach the server is not repeated.
  // This holds for checkout even if the note text was edited before the retry: a fresh id after a lost-reply success would hit NOT_AVAILABLE.
  const run = async (message: string, call: () => Promise<boolean>, toast: (d: GearState) => ToastInput) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setAttempts((n) => n + 1);
    try {
      const say = toastScope();
      if (await call()) {
        setSucceeded(true);
        // Only after the store (and online the server) confirmed; the text reads the data the action produced.
        say(toast(store().data));
        exit(() => onDone(message));
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <dialog {...dialogProps} className="action-dialog" aria-labelledby={titleId}>
      <div className="action-dialog__inner">
        <header className="action-dialog__head">
          <h2 id={titleId} className="action-dialog__title">{TITLE[action]} · {asset.name}</h2>
          <span className="action-dialog__code">{asset.assetCode}</span>
        </header>

        <dl className="action-dialog__grid">
          <div><dt>STATUS</dt><dd><StatusBadge status={asset.status} /></dd></div>
          <div><dt>SLOT</dt><dd>{homeSlot?.label ?? '—'}</dd></div>
          {action === 'return' && <div><dt>TRZYMA</dt><dd>{loan ? actorName(data, loan.borrowerId) : '—'}</dd></div>}
        </dl>

        <div className="action-dialog__body">
          {action === 'return' && (
            <>
              <fieldset className="action-dialog__field">
                <legend>Stan sprzętu</legend>
                <label><input ref={focusFirst} type="radio" name="condition" checked={condition === 'OK'} onChange={() => setCondition('OK')} /> Bez uwag</label>
                <label><input type="radio" name="condition" checked={condition === 'NEEDS_ATTENTION'} onChange={() => setCondition('NEEDS_ATTENTION')} /> Wymaga uwagi</label>
              </fieldset>
              {condition === 'NEEDS_ATTENTION' && (
                <label className="action-dialog__field">
                  Opis
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
                </label>
              )}
              {isAdmin && (
                <label className="action-dialog__field">
                  Slot
                  <select value={slotId} onChange={(e) => setSlotId(e.target.value)}>
                    {fixtureSlots.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </label>
              )}
            </>
          )}

          {action === 'checkout' && (
            <div className="action-dialog__field">
              <div className="action-dialog__labelrow">
                <label htmlFor={`${noteId}-input`}>Notatka (opcjonalnie)</label>
                <span
                  id={`${noteId}-count`}
                  className={checkoutNoteTooLong ? 'action-dialog__count action-dialog__count--over' : 'action-dialog__count'}
                >
                  {checkoutNoteLength} / {NOTE_MAX}
                  {checkoutNoteTooLong && ' · za długa'}
                </span>
              </div>
              <textarea
                id={`${noteId}-input`}
                value={checkoutNote}
                onChange={(e) => setCheckoutNote(e.target.value)}
                rows={3}
                aria-invalid={checkoutNoteTooLong}
                aria-describedby={`${noteId}-hint ${noteId}-count`}
              />
              <p id={`${noteId}-hint`} className="action-dialog__hint">
                Np. dla kogo, do kiedy, kontakt. Bierzesz dla siebie? Zostaw puste.
              </p>
            </div>
          )}

          {action === 'report' && (
            <label className="action-dialog__field">
              Opis
              <textarea ref={focusFirst} value={report} onChange={(e) => setReport(e.target.value)} rows={3} />
            </label>
          )}

          <p role="status" className="action-dialog__notice">{changed ? CHANGED_NOTICE : ''}</p>
          {attempts > 0 && lastError && <p key={attempts} role="alert" className="action-dialog__error">{errorMessage[lastError]}</p>}

          <div className="action-dialog__actions">
            {action === 'checkout' && (
              <button
                ref={focusFirst}
                type="button"
                className="btn btn--primary"
                disabled={busy || changed || checkoutNoteTooLong}
                onClick={() => run('Pobrano.', () => store().checkoutAsset(assetId, { note: normalizedCheckoutNote }, opId), (d) => checkoutToast(d, assetId))}
              >
                Potwierdź pobranie
              </button>
            )}
            {action === 'return' && (
              <button
                type="button"
                className="btn btn--primary"
                disabled={busy || changed}
                onClick={() =>
                  run('Zwrot zapisany.', () =>
                    store().returnAsset(
                      assetId,
                      {
                        condition,
                        note: condition === 'NEEDS_ATTENTION' ? note : undefined,
                        slotId: isAdmin ? slotId : undefined,
                      },
                      opId,
                    ),
                    (d) => returnToast(d, assetId, isAdmin ? slotId : homeSlot?.id),
                  )
                }
              >
                Potwierdź zwrot
              </button>
            )}
            {action === 'report' && (
              <button
                type="button"
                className="btn btn--primary"
                disabled={busy || changed || !report.trim()}
                onClick={() => run('Zgłoszenie wysłane.', () => store().reportIssue(assetId, report, opId), (d) => reportToast(d, assetId))}
              >
                Wyślij zgłoszenie
              </button>
            )}
            <button type="button" className="btn" disabled={busy} onClick={() => exit(onClose)}>{gone ? 'Zamknij' : 'Anuluj'}</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
