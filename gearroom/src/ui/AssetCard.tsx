import { useEffect, useRef, useState } from 'react';
import { selectAssetView } from '../domain/selectors';
import { uuid } from '../lib/uuid';
import type { ActivityEvent, EventAction } from '../domain/types';
import { errorMessage, useGearStore } from '../store/useGearStore';
import { Barcode } from './Barcode';
import { formatTime } from './formatTime';
import { ActionDialog, type DialogAction } from './ActionDialog';
import { StatusBadge } from './StatusBadge';
import './shared.css';
import './AssetCard.css';

const ACTION_LABEL: Record<EventAction, string> = {
  CHECKOUT: 'Pobranie',
  RETURN: 'Zwrot',
  ISSUE_REPORTED: 'Zgłoszenie usterki',
  ISSUE_RESOLVED: 'Zamknięcie zgłoszenia',
  LAYOUT_SAVED: 'Zapis układu',
  ASSET_CREATED: 'Dodanie sprzętu',
  ASSET_UPDATED: 'Edycja sprzętu',
  ASSET_ARCHIVED: 'Wycofanie z użytku',
};

export function AssetCard({ assetId }: { assetId: string }) {
  return <AssetCardInner key={assetId} assetId={assetId} />;
}

function AssetCardInner({ assetId }: { assetId: string }) {
  const data = useGearStore((s) => s.data);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const lastError = useGearStore((s) => s.lastError);
  const store = useGearStore.getState;

  const [dialog, setDialog] = useState<DialogAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [resolveOp, setResolveOp] = useState(uuid);
  const statusRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (success) statusRef.current?.focus();
  }, [success]);

  const view = selectAssetView(data, assetId);
  if (!view) return <section className="asset-card"><p role="alert">{errorMessage.UNKNOWN_ASSET}</p></section>;

  const { asset, homeSlot, loan, borrower, issue } = view;
  const user = data.users.find((u) => u.id === currentUserId);
  const isAdmin = user?.role === 'admin';
  const canReturn = asset.status === 'CHECKED_OUT' && !!loan && (isAdmin || loan.borrowerId === currentUserId);
  const canReport = (asset.status === 'AVAILABLE' || asset.status === 'CHECKED_OUT') && !issue;
  const events: ActivityEvent[] = data.events
    .filter((e) => e.assetId === assetId)
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, 5);

  const open = (action: DialogAction) => {
    setSuccess(null);
    setDialog(action);
  };

  const run = (message: string, action: () => boolean) => {
    setSuccess(null);
    setBusy(true);
    try {
      if (action()) {
        setSuccess(message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="asset-card" aria-label={`Karta ${asset.assetCode}`}>
        <header className="asset-card__head">
          <h2 className="asset-card__name">{asset.name}</h2>
          <span className="asset-card__code">{asset.assetCode}</span>
        </header>

        <dl className="asset-card__grid">
          <div><dt>STATUS</dt><dd><StatusBadge status={asset.status} /></dd></div>
          <div><dt>SLOT</dt><dd>{homeSlot?.label ?? '—'}</dd></div>
          <div><dt>HOLDER</dt><dd>{borrower?.name ?? '—'}</dd></div>
          <div><dt>SINCE</dt><dd>{loan ? formatTime(loan.checkedOutAt) : '—'}</dd></div>
        </dl>

        <Barcode value={asset.assetCode} />

        <div className="asset-card__actions">
          {!dialog && lastError && <p role="alert" className="asset-card__error">{errorMessage[lastError]}</p>}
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

          {asset.status === 'AVAILABLE' && (
            <button type="button" className="btn btn--primary" onClick={() => open('checkout')}>Pobierz</button>
          )}
          {canReturn && (
            <button type="button" className="btn btn--primary" onClick={() => open('return')}>Zwróć</button>
          )}
          {canReport && (
            <button type="button" className="btn" onClick={() => open('report')}>Zgłoś usterkę</button>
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
      <ActionDialog
        action={dialog}
        assetId={assetId}
        onClose={() => {
          store().clearError();
          setDialog(null);
        }}
        onDone={(message) => {
          setDialog(null);
          setSuccess(message);
        }}
      />
    </>
  );
}
