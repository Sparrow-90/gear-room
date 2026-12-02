import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { useAuthStore } from '../auth/useAuthStore';
import type { Role } from '../domain/types';
import type { PendingInvitation } from '../data/loadTeamAdmin';
import { errorMessage, teamOf, useGearStore, type StoreError, type TeamMember } from '../store/useGearStore';
import { Avatar } from './Avatar';
import { ConfirmDialog } from './ConfirmDialog';
import { copyText } from './copyText';
import './shared.css';
import './TeamView.css';

const ROLE_LABEL: Record<Role, string> = { admin: 'admin', member: 'członek' };
const MANUAL_COPY = 'Zaznaczono — skopiuj ręcznie (Ctrl/Cmd+C).';
const REMOVE = 'Usuń z zespołu';

/** `dd.mm` in the viewer's time zone. */
const dayMonth = (iso: string) => new Date(iso).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit' });
/** `dd.mm.rrrr` in the viewer's time zone. */
const fullDate = (iso: string) =>
  new Date(iso).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric' });

const invitationText = (org: string, email: string) =>
  `Zapraszam Cię do ${org} w Gear Room. Załóż konto lub zaloguj się adresem ${email} na ${location.origin} — zaproszenie pojawi się od razu po zalogowaniu.`;

/**
 * The error of the action that just failed, moved from the store into this view: the store's `lastError` would
 * otherwise also show up on a selected AssetCard. `NOT_MEMBER` stays, AuthGate acts on it.
 */
function takeError(): StoreError | null {
  const code = useGearStore.getState().lastError;
  if (code && code !== 'NOT_MEMBER') useGearStore.getState().clearError();
  return code;
}
const textOf = (code: StoreError | null) => errorMessage[code ?? 'NETWORK'];

export function TeamView() {
  const data = useGearStore((s) => s.data);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const org = useAuthStore((s) => s.membership?.workspaceName ?? '');
  // The role from the loaded workspace (not the membership read at sign-in): after a demotion it updates at once.
  const isAdmin = data.users.find((u) => u.id === currentUserId)?.role === 'admin';
  const members = teamOf({ data });

  return (
    <div className="team">
      <MembersSection members={members} isAdmin={isAdmin} currentUserId={currentUserId} org={org} />
      {isAdmin && <InvitationsSection org={org} />}
      {isAdmin && <LinkSection />}
    </div>
  );
}

function Section({ title, children, headingRef }: {
  title: string; children: ReactNode; headingRef?: RefObject<HTMLHeadingElement | null>;
}) {
  const id = useId();
  return (
    <section className="team__section" aria-labelledby={id}>
      {/* tabIndex -1: a focus target once the focused element (e.g. a removed person's row) is gone. */}
      <h2 id={id} ref={headingRef} className="team__title" tabIndex={headingRef ? -1 : undefined}>{title}</h2>
      {children}
    </section>
  );
}

function MembersSection({ members, isAdmin, currentUserId, org }: {
  members: TeamMember[]; isAdmin: boolean; currentUserId: string; org: string;
}) {
  const [error, setError] = useState<{ userId: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<TeamMember | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const changeRole = async (userId: string, role: Role) => {
    if (busy) return;
    setError(null);
    setBusy(true);
    const ok = await useGearStore.getState().setMemberRole(userId, role);
    setBusy(false);
    if (!ok) fail(userId, textOf(takeError()));
  };

  /**
   * Shows `text` at the person's row; when the reload removed the row (MEMBER_GONE), at the top of the section, with
   * focus moved to the heading (the focused control went away with the row).
   */
  const fail = (userId: string, text: string) => {
    setError({ userId, text });
    if (!teamOf(useGearStore.getState()).some((x) => x.user.id === userId)) headingRef.current?.focus();
  };

  const remove = async (m: TeamMember) => {
    setRemoving(null);
    setError(null);
    setBusy(true);
    const userId = m.user.id;
    const ok = await useGearStore.getState().removeMember(userId);
    setBusy(false);
    if (ok) {
      if (userId === currentUserId) {
        // Same path as NOT_MEMBER in AuthGate: leave the `member` phase first, so the store is not restarted.
        void useAuthStore.getState().refreshMembership();
        useGearStore.getState().stopOnline();
        return;
      }
      // The row (and the button that opened the dialog) is gone: keep focus inside the list's section.
      headingRef.current?.focus();
      return;
    }
    const code = takeError();
    if (code === 'HAS_LOANS') {
      // The store reloaded on HAS_LOANS: list what this person holds now (or held when asked).
      const fresh = teamOf(useGearStore.getState()).find((x) => x.user.id === userId)?.loans ?? m.loans;
      const names = (fresh.length ? fresh : m.loans).map((l) => l.name);
      fail(userId, names.length ? `Najpierw zwróć sprzęt: ${names.join(', ')}.` : errorMessage.HAS_LOANS);
      return;
    }
    fail(userId, textOf(code));
  };

  const self = removing?.user.id === currentUserId;
  const orphanError = error && !members.some((m) => m.user.id === error.userId) ? error.text : null;
  return (
    <Section title="CZŁONKOWIE" headingRef={headingRef}>
      {orphanError && <p role="alert" className="team__error">{orphanError}</p>}
      <ul className="team__list">
        {members.map((m) => (
          <MemberRow
            key={m.user.id}
            member={m}
            isAdmin={isAdmin}
            busy={busy}
            error={error?.userId === m.user.id ? error.text : null}
            onRole={(role) => void changeRole(m.user.id, role)}
            onRemove={() => setRemoving(m)}
          />
        ))}
      </ul>
      <ConfirmDialog
        open={removing != null}
        title={`Usunąć ${removing?.user.name ?? ''} z zespołu?`}
        message={self ? `Stracisz dostęp do magazynu ${org}.` : `Ta osoba straci dostęp do magazynu ${org}.`}
        confirmLabel={REMOVE}
        onConfirm={() => removing && void remove(removing)}
        onCancel={() => setRemoving(null)}
      />
    </Section>
  );
}

function MemberRow({ member, isAdmin, busy, error, onRole, onRemove }: {
  member: TeamMember; isAdmin: boolean; busy: boolean; error: string | null;
  onRole(role: Role): void; onRemove(): void;
}) {
  const { user, loans } = member;
  const nameId = useId();
  const showAsset = (assetId: string) => {
    const s = useGearStore.getState();
    s.focusAsset(assetId);
    s.setView('explore');
  };

  return (
    <li className="team-member" aria-labelledby={nameId}>
      <div className="team-member__who">
        <Avatar id={user.id} name={user.name} size={32} />
        <div className="team-member__id">
          <span id={nameId} className="team-member__name">{user.name}</span>
          {user.email && <span className="team-member__email">{user.email}</span>}
        </div>
      </div>
      <div className="team-member__role">
        {isAdmin ? (
          <label className="team__select">
            <span className="visually-hidden">Rola</span>
            {/* aria-disabled, not disabled: disabling the focused select would drop focus to <body>. */}
            <select value={user.role} aria-disabled={busy || undefined} onChange={(e) => onRole(e.target.value as Role)}>
              <option value="admin">{ROLE_LABEL.admin}</option>
              <option value="member">{ROLE_LABEL.member}</option>
            </select>
          </label>
        ) : (
          <span className="team-member__role-text">{ROLE_LABEL[user.role]}</span>
        )}
      </div>
      <div className="team-member__gear">
        {loans.length ? (
          <ul className="team-member__loans">
            {loans.map((l) => (
              <li key={l.assetId}>
                <button type="button" className="team-member__loan" onClick={() => showAsset(l.assetId)}>
                  {`${l.name} · ${l.assetCode} · od ${dayMonth(l.since)}`}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <span className="team__muted">—</span>
        )}
      </div>
      {isAdmin && (
        <div className="team-member__actions">
          <button type="button" className="btn" disabled={busy} onClick={onRemove}>{REMOVE}</button>
        </div>
      )}
      {error && <p role="alert" className="team__error team-member__error">{error}</p>}
    </li>
  );
}

/**
 * `Kopiuj` with its feedback. Without a working clipboard the text is shown (if it was not already) in a read-only
 * field, selected for a manual copy.
 */
function Copyable({ text, label, field, multiline = false }: {
  text: string; label: string; field: 'always' | 'onManual'; multiline?: boolean;
}) {
  const [result, setResult] = useState<'copied' | 'manual' | null>(null);
  const [selectNonce, setSelectNonce] = useState(0);
  const fieldRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const setField = (el: HTMLInputElement | HTMLTextAreaElement | null) => { fieldRef.current = el; };

  // After render: the field may only just have appeared.
  useEffect(() => {
    if (!selectNonce) return;
    fieldRef.current?.focus();
    fieldRef.current?.select();
  }, [selectNonce]);

  const copy = async () => {
    const r = await copyText(text);
    setResult(r);
    if (r === 'manual') setSelectNonce((n) => n + 1);
  };

  const showField = field === 'always' || result === 'manual';
  return (
    <div className="team-copy">
      {showField && (multiline
        ? <textarea ref={setField} className="team-copy__field" readOnly rows={4} aria-label={label} value={text} />
        : <input ref={setField} className="team-copy__field" readOnly aria-label={label} value={text} />)}
      <button type="button" className="btn team-copy__btn" onClick={() => void copy()}>Kopiuj</button>
      <p role="status" className="team__note">
        {result === 'copied' ? 'Skopiowano.' : result === 'manual' ? MANUAL_COPY : ''}
      </p>
    </div>
  );
}

function InvitationsSection({ org }: { org: string }) {
  const invitations = useGearStore((s) => s.team.invitations);
  const teamStatus = useGearStore((s) => s.team.status);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('member');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setSent(null);
    const address = email.trim();
    if (!address) {
      setError('Podaj poprawny adres e-mail.');
      emailRef.current?.focus();
      return;
    }
    setBusy(true);
    const ok = await useGearStore.getState().createInvitation(address, role);
    setBusy(false);
    if (ok) {
      setSent(address);
      setEmail('');
      return;
    }
    const code = takeError();
    setError(code === 'INVALID_INPUT' ? 'Podaj poprawny adres e-mail.' : textOf(code));
    // Back to the field to correct; the alert is announced on its own.
    emailRef.current?.focus();
  };

  const revoke = async (inv: PendingInvitation) => {
    setError(null);
    setBusy(true);
    const ok = await useGearStore.getState().revokeInvitation(inv.id);
    setBusy(false);
    if (!ok) setError(textOf(takeError()));
  };

  return (
    <Section title="ZAPROSZENIA">
      <form className="team-invite" noValidate onSubmit={(e) => void submit(e)}>
        <label className="team__field team-invite__email">
          E-mail
          <input
            ref={emailRef}
            type="email"
            inputMode="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="team__field team__select">
          Rola
          <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="member">{ROLE_LABEL.member}</option>
            <option value="admin">{ROLE_LABEL.admin}</option>
          </select>
        </label>
        <button type="submit" className="btn btn--primary" disabled={busy}>Zaproś</button>
      </form>
      {error && <p role="alert" className="team__error">{error}</p>}
      {sent && (
        <Copyable key={sent} text={invitationText(org, sent)} label="Tekst zaproszenia" field="always" multiline />
      )}
      {teamStatus === 'error' && <p role="alert" className="team__error">{errorMessage.NETWORK}</p>}
      {invitations.length > 0 && (
        <ul className="team__list team-pending" aria-label="Oczekujące zaproszenia">
          {invitations.map((inv) => (
            <PendingRow key={inv.id} invitation={inv} org={org} busy={busy} onRevoke={() => void revoke(inv)} />
          ))}
        </ul>
      )}
    </Section>
  );
}

function PendingRow({ invitation, org, busy, onRevoke }: {
  invitation: PendingInvitation; org: string; busy: boolean; onRevoke(): void;
}) {
  const emailId = useId();
  return (
    <li className="team-pending__row" aria-labelledby={emailId}>
      <div className="team-pending__info">
        <span id={emailId} className="team-member__email team-pending__email">{invitation.email}</span>
        <span>{ROLE_LABEL[invitation.role]}</span>
        <span className="team__muted">ważne do {fullDate(invitation.expiresAt)}</span>
      </div>
      <div className="team-pending__actions">
        <Copyable text={invitationText(org, invitation.email)} label={`Tekst zaproszenia dla ${invitation.email}`} field="onManual" multiline />
        <button type="button" className="btn" disabled={busy} onClick={onRevoke}>Cofnij</button>
      </div>
    </li>
  );
}

function LinkSection() {
  const link = useGearStore((s) => s.team.link);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (act: () => Promise<boolean>) => {
    setError(null);
    setBusy(true);
    const ok = await act();
    setBusy(false);
    if (!ok) setError(textOf(takeError()));
  };
  const create = () => void run(() => useGearStore.getState().createInviteLink());
  const revoke = () => void run(() => useGearStore.getState().revokeInviteLink());

  return (
    <Section title="LINK DO DOŁĄCZENIA">
      {link ? (
        <div className="team-link">
          <Copyable key={link.token} text={`${location.origin}/?join=${link.token}`} label="Link do dołączenia" field="always" />
          <p className="team__muted team-link__expiry">Ważny do {fullDate(link.expiresAt)}</p>
          <div className="team-link__actions">
            <button type="button" className="btn" disabled={busy} onClick={create}>Nowy link</button>
            <button type="button" className="btn" disabled={busy} onClick={revoke}>Unieważnij</button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn--primary team-link__create" disabled={busy} onClick={create}>Utwórz link</button>
      )}
      {error && <p role="alert" className="team__error">{error}</p>}
    </Section>
  );
}
