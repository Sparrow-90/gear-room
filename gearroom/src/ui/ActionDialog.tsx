import { useEffect, useId, useRef, useState, type JSX, type KeyboardEvent, type MouseEvent, type SyntheticEvent } from 'react';
import { selectAssetView } from '../domain/selectors';
import type { ReturnCondition } from '../domain/types';
import { uuid } from '../lib/uuid';
import { errorMessage, useGearStore } from '../store/useGearStore';
import { Barcode } from './Barcode';
import { StatusBadge } from './StatusBadge';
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

  const dialogRef = useRef<HTMLDialogElement>(null);
  const initialFocus = useRef<HTMLElement | null>(null);
  const pressedOnBackdrop = useRef(false);
  const closingByUs = useRef(false);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    const returnTo = document.activeElement;
    closingByUs.current = false;
    store().clearError();
    if (!el.hasAttribute('open')) el.showModal();
    initialFocus.current?.focus();
    return () => {
      closingByUs.current = true;
      if (el.hasAttribute('open')) el.close();
      // The opener may have unmounted meanwhile; only return focus to an element still in the page.
      if (returnTo instanceof HTMLElement && returnTo.isConnected) returnTo.focus();
    };
  }, [store]);

  const view = selectAssetView(data, assetId);
  if (!view) return null;

  const { asset, homeSlot, fixture, borrower } = view;
  const isAdmin = data.users.find((u) => u.id === currentUserId)?.role === 'admin';
  const fixtureSlots = fixture ? data.slots.filter((s) => s.fixtureId === fixture.id) : [];
  const focusFirst = (el: HTMLElement | null) => { initialFocus.current = el; };

  const run = (message: string, call: () => boolean) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setAttempts((n) => n + 1);
    try {
      if (call()) onDone(message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  // The browser can close a modal on its own (e.g. Android back gesture) without a cancelable `cancel`.
  const onNativeClose = (e: SyntheticEvent<HTMLDialogElement>) => {
    if (!e.currentTarget.hasAttribute('open') && !closingByUs.current) onClose();
  };
  const onCancel = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    onClose();
  };
  // Escape belongs to the dialog (native `cancel`); keep it from reaching document-level handlers like BottomSheet.
  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === 'Escape') e.stopPropagation();
  };
  // A drag from a field that ends outside fires a click on the dialog; close only if it also started there.
  const onBackdropMouseDown = (e: MouseEvent<HTMLDialogElement>) => {
    pressedOnBackdrop.current = e.target === e.currentTarget;
  };
  const onBackdropClick = (e: MouseEvent<HTMLDialogElement>) => {
    const fromBackdrop = pressedOnBackdrop.current;
    pressedOnBackdrop.current = false;
    if (fromBackdrop && e.target === e.currentTarget) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="action-dialog"
      aria-labelledby={titleId}
      onCancel={onCancel}
      onClose={onNativeClose}
      onKeyDown={onKeyDown}
      onMouseDown={onBackdropMouseDown}
      onClick={onBackdropClick}
    >
      <div className="action-dialog__inner">
        <header className="action-dialog__head">
          <h2 id={titleId} className="action-dialog__title">{TITLE[action]} · {asset.name}</h2>
          <span className="action-dialog__code">{asset.assetCode}</span>
        </header>

        <dl className="action-dialog__grid">
          <div><dt>STATUS</dt><dd><StatusBadge status={asset.status} /></dd></div>
          <div><dt>SLOT</dt><dd>{homeSlot?.label ?? '—'}</dd></div>
          {action === 'return' && <div><dt>TRZYMA</dt><dd>{borrower?.name ?? '—'}</dd></div>}
        </dl>

        {action === 'checkout' && <div className="action-dialog__barcode"><Barcode value={asset.assetCode} /></div>}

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

          {action === 'report' && (
            <label className="action-dialog__field">
              Opis
              <textarea ref={focusFirst} value={report} onChange={(e) => setReport(e.target.value)} rows={3} />
            </label>
          )}

          {attempts > 0 && lastError && <p key={attempts} role="alert" className="action-dialog__error">{errorMessage[lastError]}</p>}

          <div className="action-dialog__actions">
            {action === 'checkout' && (
              <button
                ref={focusFirst}
                type="button"
                className="btn btn--primary"
                disabled={busy}
                onClick={() => run('Pobrano.', () => store().checkoutAsset(assetId, opId))}
              >
                Potwierdź pobranie
              </button>
            )}
            {action === 'return' && (
              <button
                type="button"
                className="btn btn--primary"
                disabled={busy}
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
                disabled={busy || !report.trim()}
                onClick={() => run('Zgłoszenie wysłane.', () => store().reportIssue(assetId, report, opId))}
              >
                Wyślij zgłoszenie
              </button>
            )}
            <button type="button" className="btn" disabled={busy} onClick={onClose}>Anuluj</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
