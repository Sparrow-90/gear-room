import { useEffect, useId, useRef, useState } from 'react';
import { useAuthStore } from '../../auth/useAuthStore';
import { HISTORY_LIMIT, loadMemberHistory, type LoanHistoryEntry, type MemberHistoryResult } from '../../data/loadMemberHistory';
import type { Role } from '../../domain/types';
import { errorMessage, teamOf, useGearStore, type TeamMember } from '../../store/useGearStore';
import { Avatar } from '../Avatar';
import { ConfirmDialog } from '../ConfirmDialog';
import { fullDate } from '../formatTime';
import { dayMonth, relDays } from './teamFormat';
import { useTeamNotice } from './teamNotice';
import { REMOVE, ROLE_LABEL, takeError, textOf } from './teamShared';
import { useFocusOnOpen } from './useFocusOnOpen';
import './TeamCards.css';

/** History entries shown before „Pokaż wszystkie”. */
const HISTORY_PREVIEW = 5;

/**
 * Person card (ZESPÓŁ side panel / bottom sheet): who, role, what they hold now, loan history and (admin) removal.
 * The member is read live from the store, so a reload (role change, a return) updates the open card in place.
 */
export function PersonCard({ userId }: { userId: string }) {
  const data = useGearStore((s) => s.data);
  const member = teamOf({ data }).find((m) => m.user.id === userId);
  if (!member) return null;
  return <Card key={userId} member={member} />;
}

function Card({ member }: { member: TeamMember }) {
  const { user, loans } = member;
  const currentUserId = useGearStore((s) => s.currentUserId);
  const isAdmin = useGearStore((s) => s.data.users.find((u) => u.id === s.currentUserId)?.role === 'admin');
  const org = useAuthStore((s) => s.membership?.workspaceName ?? '');
  const headingRef = useFocusOnOpen<HTMLHeadingElement>(user.id);
  const headingId = useId();
  const [error, setError] = useState<{ at: 'role' | 'remove'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const self = user.id === currentUserId;

  // Demoted meanwhile (e.g. demoting yourself): the focused select is gone, keep focus in the card.
  const wasAdmin = useRef(isAdmin);
  useEffect(() => {
    const lost = !document.activeElement || document.activeElement === document.body;
    if (wasAdmin.current && !isAdmin && lost) headingRef.current?.focus();
    wasAdmin.current = isAdmin;
  }, [isAdmin, headingRef]);

  /** Shows `text` in the card; when the reload removed the person (MEMBER_GONE), above the list instead. */
  const fail = (at: 'role' | 'remove', text: string) => {
    if (teamOf(useGearStore.getState()).some((x) => x.user.id === user.id)) setError({ at, text });
    else useTeamNotice.getState().show(text);
  };

  const changeRole = async (role: Role) => {
    if (busy) return;
    setError(null);
    setBusy(true);
    const ok = await useGearStore.getState().setMemberRole(user.id, role);
    setBusy(false);
    if (!ok) fail('role', textOf(takeError()));
  };

  const remove = async () => {
    setConfirming(false);
    setError(null);
    setBusy(true);
    const ok = await useGearStore.getState().removeMember(user.id);
    setBusy(false);
    if (ok) {
      if (self) {
        // Same path as NOT_MEMBER in AuthGate: leave the `member` phase first, so the store is not restarted.
        void useAuthStore.getState().refreshMembership();
        useGearStore.getState().stopOnline();
        return;
      }
      // The card (and the button that opened the dialog) is gone.
      useTeamNotice.getState().focusList();
      return;
    }
    const code = takeError();
    if (code === 'HAS_LOANS') {
      // The store reloaded on HAS_LOANS: list what this person holds now (or held when asked).
      const fresh = teamOf(useGearStore.getState()).find((x) => x.user.id === user.id)?.loans ?? loans;
      const names = (fresh.length ? fresh : loans).map((l) => l.name);
      fail('remove', names.length ? `Najpierw zwróć sprzęt: ${names.join(', ')}.` : errorMessage.HAS_LOANS);
      return;
    }
    fail('remove', textOf(code));
  };

  const showAsset = (assetId: string) => {
    const s = useGearStore.getState();
    s.focusAsset(assetId);
    s.setView('explore');
  };

  // A return or a new checkout changes this set: the history reloads to match.
  const loansKey = loans.map((l) => `${l.assetId}@${l.since}`).join(',');

  return (
    <section className="team-card" aria-labelledby={headingId}>
      <div className="team-card__head">
        <Avatar id={user.id} name={user.name} size={48} avatarKey={user.avatarKey} />
        <div className="team-card__who">
          <h2 ref={headingRef} id={headingId} tabIndex={-1} className="team-card__title">{user.name}</h2>
          {user.position && <p className="team-card__position">{user.position}</p>}
          {user.email && <p className="team-card__sub">{user.email}</p>}
        </div>
      </div>

      {isAdmin ? (
        <label className="team-card__field">
          <span>Rola</span>
          {/* aria-disabled, not disabled: disabling the focused select would drop focus to <body>. */}
          <select value={user.role} aria-disabled={busy || undefined} onChange={(e) => void changeRole(e.target.value as Role)}>
            <option value="admin">{ROLE_LABEL.admin}</option>
            <option value="member">{ROLE_LABEL.member}</option>
          </select>
        </label>
      ) : (
        <div className="team-card__field">
          <span>Rola</span>
          <span className="team-card__value">{ROLE_LABEL[user.role]}</span>
        </div>
      )}
      {error?.at === 'role' && <p role="alert" className="team__error">{error.text}</p>}

      <h3 className="team-card__label">MA TERAZ · {loans.length}</h3>
      {loans.length ? (
        <ul className="team-card__items">
          {loans.map((l) => <LoanTile key={l.assetId} loan={l} onShow={() => showAsset(l.assetId)} />)}
        </ul>
      ) : (
        <p className="team__muted">Nic nie ma przy sobie.</p>
      )}

      <h3 className="team-card__label">HISTORIA POBRAŃ</h3>
      <MemberHistory userId={user.id} refreshKey={loansKey} />

      {isAdmin && (
        <>
          {error?.at === 'remove' && <p role="alert" className="team__error">{error.text}</p>}
          {/* aria-disabled, not disabled: ConfirmDialog returns focus here; disabling it would drop focus to <body>. */}
          <button
            type="button"
            className="team-card__danger"
            aria-disabled={busy || undefined}
            onClick={() => { if (!busy) setConfirming(true); }}
          >
            {REMOVE}
          </button>
        </>
      )}
      <ConfirmDialog
        open={confirming}
        title={`Usunąć ${user.name} z zespołu?`}
        message={self ? `Stracisz dostęp do magazynu ${org}.` : `Ta osoba straci dostęp do magazynu ${org}.`}
        confirmLabel={REMOVE}
        onConfirm={() => void remove()}
        onCancel={() => setConfirming(false)}
      />
    </section>
  );
}

function LoanTile({ loan, onShow }: { loan: TeamMember['loans'][number]; onShow(): void }) {
  const nameId = useId();
  return (
    <li className="team-item" aria-labelledby={nameId}>
      <div className="team-item__text">
        <b id={nameId} className="team-item__name">{loan.name}</b>
        <span>{`${loan.assetCode} · od ${dayMonth(loan.since)} (${relDays(loan.since)})`}</span>
        {loan.note && <span className="team-item__note" title={loan.note}>{loan.note}</span>}
      </div>
      <button type="button" className="btn team-item__btn" aria-label={`Pokaż ${loan.name}`} onClick={onShow}>Pokaż</button>
    </li>
  );
}

const entryText = (e: LoanHistoryEntry) => {
  const what = `${e.assetName || '—'} · ${e.assetCode || '—'}`;
  return e.returnedAt
    ? `${what} · ${fullDate(e.checkedOutAt)} → ${fullDate(e.returnedAt)}`
    : `${what} · od ${fullDate(e.checkedOutAt)} (w użyciu)`;
};

type Loaded = { scope: string; key: string; res: MemberHistoryResult };

/**
 * The member's loan history, loaded when the card opens and again whenever `refreshKey` changes (or on a retry). A
 * response only lands while its request is still the current one (the effect's cleanup drops it): unmount, a refresh,
 * another person or another account/workspace all invalidate it. A refresh keeps the loaded entries on screen.
 */
function MemberHistory({ userId, refreshKey }: { userId: string; refreshKey: string }) {
  const workspaceId = useGearStore((s) => s.workspaceId);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const scope = `${workspaceId}|${currentUserId}|${userId}`;
  const [attempt, setAttempt] = useState(0);
  const key = `${scope}#${refreshKey}#${attempt}`;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // A result of another scope counts as not loaded: nothing of the previous account/person shows up.
  const current = loaded && loaded.scope === scope ? loaded : null;
  const pending = current?.key !== key;
  const [allFor, setAllFor] = useState<string | null>(null);
  const showAll = allFor === scope;
  const listRef = useRef<HTMLUListElement>(null);
  const focusFirstHidden = useRef(false);

  useEffect(() => {
    if (!workspaceId) return;
    let live = true;
    void loadMemberHistory(workspaceId, userId).then((res) => {
      if (live) setLoaded({ scope, key, res });
    });
    return () => { live = false; };
  }, [workspaceId, userId, scope, key]);

  useEffect(() => {
    if (!showAll || !focusFirstHidden.current) return;
    focusFirstHidden.current = false;
    (listRef.current?.children[HISTORY_PREVIEW] as HTMLElement | undefined)?.focus();
  }, [showAll]);

  if (!current) return <p role="status" className="team__muted">Wczytywanie…</p>;
  if (!current.res.ok) {
    // A retry keeps the error block (and the focused button) in place.
    return (
      <div className="team-history__error">
        {pending
          ? <p role="status" className="team__muted">Wczytywanie…</p>
          : <p role="alert" className="team__error">Nie udało się wczytać historii.</p>}
        {/* aria-disabled, not disabled: disabling the focused button would drop focus to <body>. */}
        <button
          type="button"
          className="btn"
          aria-disabled={pending || undefined}
          onClick={() => { if (!pending) setAttempt((a) => a + 1); }}
        >
          Spróbuj ponownie
        </button>
      </div>
    );
  }
  const { entries } = current.res;
  if (!entries.length) return <p className="team__muted">Brak pobrań.</p>;
  const shown = showAll ? entries : entries.slice(0, HISTORY_PREVIEW);
  return (
    <div className="team-history">
      <ul ref={listRef} className="team-history__entries" aria-label="Historia pobrań">
        {shown.map((e, i) => (
          <li key={e.id} tabIndex={i === HISTORY_PREVIEW ? -1 : undefined}>{entryText(e)}</li>
        ))}
      </ul>
      {!showAll && entries.length > HISTORY_PREVIEW && (
        <button
          type="button"
          className="team-link-btn"
          onClick={() => { focusFirstHidden.current = true; setAllFor(scope); }}
        >
          Pokaż wszystkie ({entries.length})
        </button>
      )}
      {showAll && entries.length >= HISTORY_LIMIT && <p className="team__muted">Pokazano {HISTORY_LIMIT} ostatnich.</p>}
    </div>
  );
}
