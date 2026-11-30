import { useEffect, useRef, useState } from 'react';
import { selectAssetView } from '../domain/selectors';
import { uuid } from '../lib/uuid';
import type { ActivityEvent, EventAction, ReturnCondition } from '../domain/types';
import { errorMessage, useGearStore } from '../store/useGearStore';
import { Barcode } from './Barcode';
import { formatTime } from './formatTime';
import { StatusBadge } from './StatusBadge';
import './AssetCard.css';

type Mode = 'idle' | 'checkout' | 'return' | 'report';

const ACTION_LABEL: Record<EventAction, string> = {
  CHECKOUT: 'Pobranie',
  RETURN: 'Zwrot',
  ISSUE_REPORTED: 'Zgłoszenie usterki',
  ISSUE_RESOLVED: 'Zamknięcie zgłoszenia',
};

export function AssetCard({ assetId }: { assetId: string }) {
  return <AssetCardInner key={assetId} assetId={assetId} />;
}

function AssetCardInner({ assetId }: { assetId: string }) {
  const data = useGearStore((s) => s.data);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const lastError = useGearStore((s) => s.lastError);
  const store = useGearStore.getState;

  const [mode, setMode] = useState<Mode>('idle');
  const [opId, setOpId] = useState('');
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [condition, setCondition] = useState<ReturnCondition>('OK');
  const [note, setNote] = useState('');
  const [slotId, setSlotId] = useState('');
  const [report, setReport] = useState('');
  const [resolveOp, setResolveOp] = useState(uuid);
  // The button that opened a flow unmounts with the mode change; keep keyboard focus in the card.
  const flowStart = useRef<HTMLElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (mode !== 'idle') flowStart.current?.focus();
  }, [mode]);

  useEffect(() => {
    if (success) statusRef.current?.focus();
  }, [success]);

  const view = selectAssetView(data, assetId);
  if (!view) return <section className="asset-card"><p role="alert">{errorMessage.UNKNOWN_ASSET}</p></section>;

  const { asset, homeSlot, fixture, loan, borrower, issue } = view;
  const user = data.users.find((u) => u.id === currentUserId);
  const isAdmin = user?.role === 'admin';
  const canReturn = asset.status === 'CHECKED_OUT' && !!loan && (isAdmin || loan.borrowerId === currentUserId);
  const canReport = (asset.status === 'AVAILABLE' || asset.status === 'CHECKED_OUT') && !issue;
  const fixtureSlots = data.slots.filter((s) => s.fixtureId === fixture.id);
  const events: ActivityEvent[] = data.events
    .filter((e) => e.assetId === assetId)
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, 5);

  const open = (m: Mode) => {
    store().clearError();
    setSuccess(null);
    setOpId(uuid());
    setMode(m);
    if (m === 'return') {
      setCondition('OK');
      setNote('');
      setSlotId(homeSlot.id);
    }
    if (m === 'report') setReport('');
  };

  const cancel = () => {
    store().clearError();
    setMode('idle');
  };

  const run = (message: string, action: () => boolean) => {
    setBusy(true);
    try {
      if (action()) {
        setSuccess(message);
        setMode('idle');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="asset-card" aria-label={`Karta ${asset.assetCode}`}>
      <header className="asset-card__head">
        <h2 className="asset-card__name">{asset.name}</h2>
        <span className="asset-card__code">{asset.assetCode}</span>
      </header>

      <dl className="asset-card__grid">
        <div><dt>STATUS</dt><dd><StatusBadge status={asset.status} /></dd></div>
        <div><dt>SLOT</dt><dd>{homeSlot.label}</dd></div>
        <div><dt>HOLDER</dt><dd>{borrower?.name ?? '—'}</dd></div>
        <div><dt>SINCE</dt><dd>{loan ? formatTime(loan.checkedOutAt) : '—'}</dd></div>
      </dl>

      <Barcode value={asset.assetCode} />

      <div className="asset-card__actions">
        {lastError && <p role="alert" className="asset-card__error">{errorMessage[lastError]}</p>}
        {success && <p ref={statusRef} tabIndex={-1} role="status" aria-live="polite" className="asset-card__success">{success}</p>}

        {issue && (
          <div className="asset-card__issue">
            <span className="asset-card__issue-label">Zgłoszona usterka</span>
            <p>{issue.description}</p>
          </div>
        )}
        {asset.status === 'NEEDS_ATTENTION' && (
          <>
            {!issue && <p className="asset-card__issue">Wymaga uwagi.</p>}
            {isAdmin && issue && (
              <button
                type="button"
                className="btn btn--primary"
                disabled={busy}
                onClick={() => {
                  store().clearError();
                  setSuccess(null);
                  run('Zgłoszenie zamknięte.', () => store().resolveIssue(issue.id, resolveOp));
                  setResolveOp(uuid());
                }}
              >
                Zamknij zgłoszenie
              </button>
            )}
          </>
        )}

        {mode === 'idle' && asset.status === 'AVAILABLE' && (
          <button type="button" className="btn btn--primary" onClick={() => open('checkout')}>Pobierz</button>
        )}
        {mode === 'idle' && canReturn && (
          <button type="button" className="btn btn--primary" onClick={() => open('return')}>Zwróć</button>
        )}
        {mode === 'idle' && canReport && (
          <button type="button" className="btn" onClick={() => open('report')}>Zgłoś usterkę</button>
        )}

        {mode === 'checkout' && (
          <div className="asset-card__confirm">
            <button
              ref={(el) => { flowStart.current = el; }}
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={() => run('Pobranie zapisane.', () => store().checkoutAsset(assetId, opId))}
            >
              Potwierdź pobranie
            </button>
            <button type="button" className="btn" disabled={busy} onClick={cancel}>Anuluj</button>
          </div>
        )}

        {mode === 'return' && (
          <div className="asset-card__confirm">
            <fieldset className="asset-card__field">
              <legend>Stan sprzętu</legend>
              <label><input ref={(el) => { flowStart.current = el; }} type="radio" name="condition" checked={condition === 'OK'} onChange={() => setCondition('OK')} /> Bez uwag</label>
              <label><input type="radio" name="condition" checked={condition === 'NEEDS_ATTENTION'} onChange={() => setCondition('NEEDS_ATTENTION')} /> Wymaga uwagi</label>
            </fieldset>
            {condition === 'NEEDS_ATTENTION' && (
              <label className="asset-card__field">
                Opis
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
              </label>
            )}
            {isAdmin && (
              <label className="asset-card__field">
                Slot
                <select value={slotId} onChange={(e) => setSlotId(e.target.value)}>
                  {fixtureSlots.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </label>
            )}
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
            <button type="button" className="btn" disabled={busy} onClick={cancel}>Anuluj</button>
          </div>
        )}

        {mode === 'report' && (
          <div className="asset-card__confirm">
            <label className="asset-card__field">
              Opis usterki
              <textarea ref={(el) => { flowStart.current = el; }} value={report} onChange={(e) => setReport(e.target.value)} rows={3} />
            </label>
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy || !report.trim()}
              onClick={() => run('Zgłoszenie wysłane.', () => store().reportIssue(assetId, report, opId))}
            >
              Wyślij zgłoszenie
            </button>
            <button type="button" className="btn" disabled={busy} onClick={cancel}>Anuluj</button>
          </div>
        )}
      </div>

      <div className="asset-card__log">
        <h3>OSTATNIE ZDARZENIA</h3>
        {events.length === 0 ? (
          <p className="asset-card__empty">Brak zdarzeń.</p>
        ) : (
          <ul>
            {events.map((e) => (
              <li key={e.id}>
                <span>{formatTime(e.occurredAt)}</span>
                <span>{ACTION_LABEL[e.action]}</span>
                <span>{data.users.find((u) => u.id === e.actorId)?.name ?? e.actorId}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
