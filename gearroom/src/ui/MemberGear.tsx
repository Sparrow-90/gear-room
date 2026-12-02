import { useEffect, useId, useRef, useState } from 'react';
import { HISTORY_LIMIT, loadMemberHistory, type LoanHistoryEntry } from '../data/loadMemberHistory';
import { useGearStore, type TeamMember } from '../store/useGearStore';
import { fullDate } from './formatTime';

/** `dd.mm` in the viewer's time zone. */
const dayMonth = (iso: string) => new Date(iso).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit' });

const entryText = (e: LoanHistoryEntry) => {
  const who = `${e.assetName || '—'} · ${e.assetCode || '—'}`;
  return e.returnedAt
    ? `${who} · ${fullDate(e.checkedOutAt)} → ${fullDate(e.returnedAt)}`
    : `${who} · od ${fullDate(e.checkedOutAt)} (w użyciu)`;
};

type History =
  | { scope: string; status: 'loading' }
  | { scope: string; status: 'error'; retrying: boolean }
  | { scope: string; status: 'ready'; entries: LoanHistoryEntry[] };

/**
 * A member's gear: what they hold now (click shows it in EXPLORE) and an expandable loan history, loaded on every
 * expand. A response only lands while the request is still current: collapse, unmount, another person or another
 * account/workspace all invalidate it (`scope` + `token`).
 */
export function MemberGear({ userId, loans }: { userId: string; loans: TeamMember['loans'] }) {
  const workspaceId = useGearStore((s) => s.workspaceId);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const panelId = useId();
  const scope = `${workspaceId}|${currentUserId}|${userId}`;
  // `history` of another scope counts as collapsed: nothing of the previous account/person shows up.
  const [history, setHistory] = useState<History | null>(null);
  const active = history && history.scope === scope ? history : null;
  const token = useRef(0);

  // Any scope change and unmount invalidate in-flight requests.
  useEffect(() => () => { token.current++; setHistory(null); }, [scope]);

  const load = async () => {
    if (!workspaceId) return;
    const mine = ++token.current;
    // A retry keeps the error block (and the focused button) in place; only a first load shows plain `loading`.
    setHistory(active?.status === 'error' ? { scope, status: 'error', retrying: true } : { scope, status: 'loading' });
    const res = await loadMemberHistory(workspaceId, userId);
    if (mine !== token.current) return;
    setHistory(res.ok ? { scope, status: 'ready', entries: res.entries } : { scope, status: 'error', retrying: false });
  };

  const toggle = () => {
    if (active) {
      token.current++;
      setHistory(null);
    } else {
      void load();
    }
  };

  const showAsset = (assetId: string) => {
    const s = useGearStore.getState();
    s.focusAsset(assetId);
    s.setView('explore');
  };

  return (
    <div className="member-gear">
      <p className="member-gear__caption">{loans.length ? `Pobrany sprzęt (${loans.length})` : 'Brak pobranego sprzętu'}</p>
      {loans.length > 0 && (
        <ul className="team-member__loans">
          {loans.map((l) => (
            <li key={l.assetId}>
              <button type="button" className="team-member__loan" onClick={() => showAsset(l.assetId)}>
                {`${l.name} · ${l.assetCode} · od ${dayMonth(l.since)}`}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="member-gear__toggle"
        aria-expanded={active != null}
        aria-controls={panelId}
        onClick={toggle}
      >
        Historia pobrań
      </button>
      <div id={panelId} className="member-gear__history">
        {(active?.status === 'loading' || (active?.status === 'error' && active.retrying)) && (
          <p role="status" className="team__muted">Wczytywanie…</p>
        )}
        {active?.status === 'error' && (
          <div className="member-gear__error">
            {!active.retrying && <p role="alert" className="team__error">Nie udało się wczytać historii.</p>}
            {/* aria-disabled, not disabled: disabling the focused button would drop focus to <body>. */}
            <button
              type="button"
              className="btn"
              aria-disabled={active.retrying || undefined}
              onClick={() => { if (!active.retrying) void load(); }}
            >
              Spróbuj ponownie
            </button>
          </div>
        )}
        {active?.status === 'ready' && (active.entries.length === 0 ? (
          <p className="team__muted">Brak pobrań.</p>
        ) : (
          <>
            <ul className="member-gear__entries">
              {active.entries.map((e) => <li key={e.id}>{entryText(e)}</li>)}
            </ul>
            {active.entries.length >= HISTORY_LIMIT && <p className="team__muted">Pokazano {HISTORY_LIMIT} ostatnich.</p>}
          </>
        ))}
      </div>
    </div>
  );
}
