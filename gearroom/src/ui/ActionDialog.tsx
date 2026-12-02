import { useEffect, useId, useRef, useState, type JSX } from 'react';
import { selectAssetView } from '../domain/selectors';
import type { ReturnCondition } from '../domain/types';
import { uuid } from '../lib/uuid';
import { errorMessage, useGearStore } from '../store/useGearStore';
import { actorName } from './actorName';
import { Barcode } from './Barcode';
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

  const { dialogProps, focusFirst } = useModalDialog(onClose);

  // A stale store error must not show on open (it is shown only after an attempt in this dialog).
  useEffect(() => {
    store().clearError();
  }, [store]);

  const view = selectAssetView(data, assetId);
  if (!view) return null;

  const { asset, homeSlot, fixture, loan } = view;
  const isAdmin = data.users.find((u) => u.id === currentUserId)?.role === 'admin';
  const fixtureSlots = fixture ? data.slots.filter((s) => s.fixtureId === fixture.id) : [];

  // The same opId is reused on retry (e.g. after NETWORK), so a request that did reach the server is not repeated.
  const run = async (message: string, call: () => Promise<boolean>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setAttempts((n) => n + 1);
    try {
      if (await call()) onDone(message);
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
