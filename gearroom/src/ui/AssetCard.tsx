import { useEffect, useId, useRef, useState } from 'react';
import { categoryLabel } from '../domain/categories';
import { selectAssetView } from '../domain/selectors';
import { uuid } from '../lib/uuid';
import type { ActivityEvent } from '../domain/types';
import { errorMessage, useGearStore } from '../store/useGearStore';
import { Barcode } from './Barcode';
import { Avatar } from './Avatar';
import { actorName } from './actorName';
import { EventNote } from './EventNote';
import { formatAgo, formatRelative, formatShortTime, formatTime } from './formatTime';
import { GearThumb } from './GearThumb';
import { takeCardFocus } from './cardFocus';
import { byTimeDesc } from './compareTime';
import { eventSentence } from './stockOverview';
import { useNow } from './useNow';
import { fixtureDisplayLabel } from '../scene/fixtureLabel';
import { ActionDialog, type DialogAction } from './ActionDialog';
import { AssetFormDialog } from './AssetFormDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { LoanNoteDialog } from './LoanNoteDialog';
import { ListMotion } from './motion/ListMotion';
import { Swap } from './motion/Swap';
import { StatusBadge } from './StatusBadge';
import { archivedToast, resolveToast } from './toast/actionToasts';
import { toastScope } from './toast/toastStore';
import './shared.css';
import './AssetCard.css';
import { noBreakHyphen } from './displayName';

/** `notice`: a success message to show (and focus) when the card opens, e.g. „Dodano sprzęt.” after a create. */
export function AssetCard({ assetId, notice }: { assetId: string; notice?: string }) {
  return <AssetCardInner key={assetId} assetId={assetId} notice={notice} />;
}

function AssetCardInner({ assetId, notice }: { assetId: string; notice?: string }) {
  const data = useGearStore((s) => s.data);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const lastError = useGearStore((s) => s.lastError);
  const store = useGearStore.getState;

  const [dialog, setDialog] = useState<DialogAction | null>(null);
  const [editing, setEditing] = useState(false);
  const [editingNote, setEditingNote] = useState(false);
  const noteLabelId = useId();
  // Fresh operationId per archive confirmation; null while the confirm is closed.
  const [archiveOp, setArchiveOp] = useState<string | null>(null);
  // The id of an archive that did not succeed: the next confirmation reuses it (idempotent retry after NETWORK).
  const failedArchiveOp = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [success, setSuccess] = useState<string | null>(notice ?? null);
  // One operationId per issue until a successful resolve (see the „Zamknij zgłoszenie” handler).
  const resolveOp = useRef<{ issueId: string; id: string } | null>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const now = useNow();

  useEffect(() => {
    if (success) statusRef.current?.focus();
  }, [success]);
  // Opened from a control that went away with the selection (see cardFocus): land on the card, not on <body>. Also on
  // every focusAsset (its nonce), so a request for the card already open is taken now, not left for a later open.
  const focusNonce = useGearStore((s) => s.focus?.nonce);
  useEffect(() => {
    if (!takeCardFocus(`asset:${assetId}`)) return;
    // In the phone sheet the card head is hidden (the sheet header shows the name): land on the sheet title instead.
    const h = headingRef.current;
    const target = h?.closest('.bottom-sheet')?.querySelector<HTMLElement>('.bottom-sheet__title') ?? h;
    target?.focus({ preventScroll: true });
  }, [assetId, focusNonce]);

  const view = selectAssetView(data, assetId);
  if (!view) return <section className="asset-card"><p role="alert">{errorMessage.UNKNOWN_ASSET}</p></section>;

  const { asset, homeSlot, fixture, loan, issue } = view;
  // MIEJSCE: the home fixture as the scene labels it, then the slot („REGAŁ A · A·2·1”).
  const place = homeSlot ? [fixture && fixtureDisplayLabel(fixture.label), homeSlot.label].filter(Boolean).join(' · ') : '—';
  const user = data.users.find((u) => u.id === currentUserId);
  const isAdmin = user?.role === 'admin';
  const canReturn = asset.status === 'CHECKED_OUT' && !!loan && (isAdmin || loan.borrowerId != null && loan.borrowerId === currentUserId);
  const canEditNote = !!loan && (isAdmin || loan.borrowerId != null && loan.borrowerId === currentUserId);
  const canReport = (asset.status === 'AVAILABLE' || asset.status === 'CHECKED_OUT') && !issue;
  // Catalog actions (admin): retired gear can't be edited; gear out on loan can be edited but not archived (R5).
  const canEdit = isAdmin && asset.status !== 'ARCHIVED';
  const canArchive = canEdit && asset.status !== 'CHECKED_OUT';
  const events: ActivityEvent[] = data.events
    .filter((e) => e.assetId === assetId)
    .sort(byTimeDesc)
    .slice(0, 5);

  const primary: { action: DialogAction; label: string } | null = asset.status === 'AVAILABLE'
    ? { action: 'checkout', label: 'Pobierz' }
    : canReturn ? { action: 'return', label: 'Zwróć' } : null;

  const open = (action: DialogAction) => {
    setSuccess(null);
    setDialog(action);
  };

  const run = async (message: string, action: () => Promise<boolean>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setSuccess(null);
    setBusy(true);
    try {
      if (await action()) {
        setSuccess(message);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <section className="asset-card" aria-label={`Karta ${asset.assetCode}`}>
        <header className="asset-card__head">
          <GearThumb category={asset.category} size={96} />
          <div className="asset-card__title">
            <h2 ref={headingRef} tabIndex={-1} className="asset-card__name">{noBreakHyphen(asset.name)}</h2>
            <p className="asset-card__category">{categoryLabel(asset.category)}{asset.serial ? ` · SN ${asset.serial}` : ''}</p>
          </div>
          <span className="asset-card__code">{asset.assetCode}</span>
        </header>

        <dl className="asset-card__grid">
          <div><dt>STATUS</dt><dd><Swap k={asset.status}><StatusBadge status={asset.status} /></Swap></dd></div>
          <div><dt>MIEJSCE</dt><dd>{place}</dd></div>
          {/* Who holds it and since when: only while it is out (two cells of „—” said nothing for free gear). */}
          {loan && (
            <>
              <div><dt>TRZYMA</dt><dd>{actorName(data, loan.borrowerId)}</dd></div>
              <div>
                <dt>OD</dt>
                <dd>
                  <time dateTime={loan.checkedOutAt}>{formatRelative(loan.checkedOutAt, now)}</time>
                  <span className="asset-card__abs" title={formatTime(loan.checkedOutAt)}> · {formatShortTime(loan.checkedOutAt, now)}</span>
                </dd>
              </div>
            </>
          )}
        </dl>

        <div className="asset-card__barcode">
          <Barcode value={asset.assetCode} height={48} />
        </div>

        <div className="asset-card__actions">
          {!dialog && !editing && !editingNote && lastError && <p role="alert" className="asset-card__error">{errorMessage[lastError]}</p>}
          {asset.status === 'CHECKED_OUT' && loan && (
            <div className="asset-card__note" role="group" aria-labelledby={noteLabelId}>
              <div className="asset-card__note-top">
                <span id={noteLabelId} className="asset-card__note-label">NOTATKA</span>
                {canEditNote && (
                  <button
                    type="button"
                    className="btn btn--small"
                    onClick={() => {
                      store().clearError();
                      setSuccess(null);
                      setEditingNote(true);
                    }}
                  >
                    {loan.note ? 'Edytuj notatkę' : 'Dodaj notatkę'}
                  </button>
                )}
              </div>
              {loan.note ? (
                <>
                  <p className="asset-card__note-text">{loan.note}</p>
                  {loan.noteUpdatedAt && loan.noteUpdatedBy !== undefined && (
                    <span className="asset-card__note-meta">
                      zmieniona {formatTime(loan.noteUpdatedAt)} · {actorName(data, loan.noteUpdatedBy)}
                    </span>
                  )}
                </>
              ) : (
                <p className="asset-card__note-empty">Brak notatki.</p>
              )}
            </div>
          )}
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
                    if (busyRef.current) return;
                    store().clearError();
                    setSuccess(null);
                    // Same operationId until a success: a retry after a lost response is idempotent on the server.
                    if (resolveOp.current?.issueId !== issue.id) resolveOp.current = { issueId: issue.id, id: uuid() };
                    const op = resolveOp.current.id;
                    void run('Zgłoszenie zamknięte.', async () => {
                      const say = toastScope();
                      const ok = await store().resolveIssue(issue.id, op);
                      if (ok) say(resolveToast(store().data, assetId));
                      if (ok && resolveOp.current?.id === op) resolveOp.current = null;
                      return ok;
                    });
                  }}
                >
                  Zamknij zgłoszenie
                </button>
              )}
            </>
          )}

          {/* One button for Pobierz ↔ Zwróć, so its label can blur across instead of the button being replaced. */}
          {primary && (
            <button type="button" className="btn btn--primary" onClick={() => open(primary.action)}>
              <Swap k={primary.label}>{primary.label}</Swap>
            </button>
          )}
          {canReport && (
            <button type="button" className="btn" onClick={() => open('report')}>Zgłoś usterkę</button>
          )}
          {canEdit && (
            <div className="asset-card__manage">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setSuccess(null);
                  setEditing(true);
                }}
              >
                Edytuj
              </button>
              {canArchive && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    store().clearError();
                    setSuccess(null);
                    setArchiveOp(failedArchiveOp.current ?? uuid());
                  }}
                >
                  Wycofaj z użytku
                </button>
              )}
            </div>
          )}
        </div>

        <ListMotion rootRef={logRef} items={events} currentUserId={currentUserId}>
        <div className="asset-card__log" ref={logRef}>
          <h3>HISTORIA</h3>
          {events.length === 0 ? (
            <p className="asset-card__empty">Brak zdarzeń.</p>
          ) : (
            <ul>
              {events.map((e) => {
                const { actor, what } = eventSentence(data, e);
                return (
                  <li key={e.id} data-motion-id={e.id}>
                    <span className="asset-card__ev">
                      <span className="asset-card__actor">
                        <Avatar id={e.actorId} name={actor} size={24} avatarKey={data.users.find((u) => u.id === e.actorId)?.avatarKey} />
                        <b>{actor}</b>
                      </span>
                      {` · ${what}`}
                    </span>
                    <time dateTime={e.occurredAt} title={formatTime(e.occurredAt)}>{formatAgo(e.occurredAt, now)}</time>
                    <EventNote event={e} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        </ListMotion>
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
      <AssetFormDialog
        mode={editing ? 'edit' : null}
        assetId={assetId}
        onClose={() => {
          store().clearError();
          setEditing(false);
        }}
        onDone={(message) => {
          setEditing(false);
          setSuccess(message);
        }}
      />
      {editingNote && (
        <LoanNoteDialog
          assetId={assetId}
          onClose={() => {
            store().clearError();
            setEditingNote(false);
          }}
        />
      )}
      <ConfirmDialog
        open={archiveOp !== null}
        title="WYCOFANIE Z UŻYTKU"
        message={`Wycofać ${asset.name} (${asset.assetCode}) z użytku? Zniknie ze sceny i listy, a jego miejsce się zwolni.`}
        confirmLabel="Wycofaj"
        onConfirm={() => {
          const op = archiveOp;
          setArchiveOp(null);
          if (op) {
            void run('Wycofano z użytku.', async () => {
              const say = toastScope();
              const ok = await store().archiveAsset(assetId, op);
              if (ok) say(archivedToast(store().data, assetId));
              failedArchiveOp.current = ok ? null : op;
              return ok;
            });
          }
        }}
        onCancel={() => setArchiveOp(null)}
      />
    </>
  );
}
