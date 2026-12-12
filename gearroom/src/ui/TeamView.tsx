import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../auth/useAuthStore';
import type { PendingInvitation } from '../data/loadTeamAdmin';
import { errorMessage, teamOf, useGearStore, type Selection, type TeamMember } from '../store/useGearStore';
import { Avatar } from './Avatar';
import { compareIso } from './compareTime';
import { copyText } from './copyText';
import { GearThumb } from './GearThumb';
import { dayMonth, invitationsWaiting, peopleCount, relDays } from './team/teamFormat';
import { useTeamNotice } from './team/teamNotice';
import { invitationText, ROLE_LABEL } from './team/teamShared';
import './shared.css';
import './team/TeamCards.css';
import './TeamView.css';

type Filter = 'all' | 'holders';

/** Thumbnails of held gear shown in a row before „+N”. */
const MAX_THUMBS = 3;

/** The gear held the longest (timestamps compared as instants, not as text). */
const oldest = (m: TeamMember) => m.loans.reduce((a, l) => (compareIso(l.since, a.since) < 0 ? l : a));

/** People holding gear first (the longest-held first), then the rest by name. */
function ordered(members: TeamMember[]): TeamMember[] {
  const holders = members.filter((m) => m.loans.length)
    .sort((a, b) => compareIso(oldest(a).since, oldest(b).since) || a.user.name.localeCompare(b.user.name, 'pl'));
  const rest = members.filter((m) => !m.loans.length).sort((a, b) => a.user.name.localeCompare(b.user.name, 'pl'));
  return [...holders, ...rest];
}

const sameSelection = (a: Selection, kind: string, id?: string) =>
  !!a && a.kind === kind && (id === undefined || ('id' in a && a.id === id));

/**
 * ZESPÓŁ (online): the summary, people holding gear first, then the rest and (admin) the pending invitations. A row
 * opens its card in the side panel (the bottom sheet on a phone); the admin forms open there too.
 */
export function TeamView() {
  const data = useGearStore((s) => s.data);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const selection = useGearStore((s) => s.selection);
  const invitations = useGearStore((s) => s.team.invitations);
  const teamStatus = useGearStore((s) => s.team.status);
  const org = useAuthStore((s) => s.membership?.workspaceName ?? '');
  const notice = useTeamNotice((s) => s.notice);
  const focusNonce = useTeamNotice((s) => s.focusNonce);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [filter, setFilter] = useState<Filter>('all');
  // The role from the loaded workspace (not the membership read at sign-in): after a demotion it updates at once.
  const isAdmin = data.users.find((u) => u.id === currentUserId)?.role === 'admin';

  const members = ordered(teamOf({ data }));
  const holders = members.filter((m) => m.loans.length);
  const out = holders.reduce((n, m) => n + m.loans.length, 0);
  const pending = isAdmin ? invitations : [];
  const shownMembers = filter === 'holders' ? holders : members;
  const shownInvitations = filter === 'holders' ? [] : pending;

  // A card that went away (removal, MEMBER_GONE, revoked invitation) hands focus to the list's heading.
  const seenNonce = useRef(focusNonce);
  useEffect(() => {
    if (focusNonce === seenNonce.current) return;
    seenNonce.current = focusNonce;
    headingRef.current?.focus();
  }, [focusNonce]);
  // A new selection replaces the notice; leaving the tab drops it.
  useEffect(() => {
    if (selection) useTeamNotice.getState().clear();
  }, [selection]);
  useEffect(() => () => useTeamNotice.getState().clear(), []);

  const select = (sel: Selection) => useGearStore.getState().select(sel);

  return (
    <div className="team">
      <div className="team__summary">
        {/* tabIndex -1: a focus target once the focused element (a closed card's control) is gone. */}
        <h2 ref={headingRef} tabIndex={-1} className="team__org">{org || 'Zespół'}</h2>
        <ul className="team__chips" aria-label="Podsumowanie">
          <li className="team-chip">{peopleCount(members.length)}</li>
          {out > 0
            ? <li className="team-chip team-chip--out">{out} szt. poza magazynem</li>
            : <li className="team-chip">Cały sprzęt w magazynie</li>}
          {pending.length > 0 && <li className="team-chip">{invitationsWaiting(pending.length)}</li>}
        </ul>
        <div className="team-seg" role="group" aria-label="Filtr osób">
          <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Wszyscy</button>
          <button type="button" aria-pressed={filter === 'holders'} onClick={() => setFilter('holders')}>
            Mają sprzęt · {holders.length}
          </button>
        </div>
      </div>

      {notice && <p role="alert" className="team__error">{notice}</p>}
      {isAdmin && teamStatus === 'error' && <p role="alert" className="team__error">{errorMessage.NETWORK}</p>}

      {shownMembers.length + shownInvitations.length > 0 ? (
        <ul className="team__list" aria-label="Osoby">
          {shownMembers.map((m) => (
            <MemberRow
              key={m.user.id}
              member={m}
              selected={sameSelection(selection, 'member', m.user.id)}
              onOpen={() => select({ kind: 'member', id: m.user.id })}
            />
          ))}
          {shownInvitations.map((inv) => (
            <InvitationRow
              key={inv.id}
              invitation={inv}
              org={org}
              selected={sameSelection(selection, 'invitation', inv.id)}
              onOpen={() => select({ kind: 'invitation', id: inv.id })}
            />
          ))}
        </ul>
      ) : (
        <p className="team__empty">Nikt nie ma teraz pobranego sprzętu.</p>
      )}

      {isAdmin && (
        <div className="team__actions">
          <button
            type="button"
            className="btn btn--primary"
            aria-current={sameSelection(selection, 'team-invite') || undefined}
            onClick={() => select({ kind: 'team-invite' })}
          >
            + Zaproś osobę
          </button>
          <button
            type="button"
            className="btn"
            aria-current={sameSelection(selection, 'team-link') || undefined}
            onClick={() => select({ kind: 'team-link' })}
          >
            Link do dołączenia
          </button>
        </div>
      )}
    </div>
  );
}

function MemberRow({ member, selected, onOpen }: { member: TeamMember; selected: boolean; onOpen(): void }) {
  const { user, loans } = member;
  const assets = useGearStore((s) => s.data.assets);
  const first = loans.length ? oldest(member) : null;
  // Held gear, the longest-held first, as category thumbnails (decorative: the count and the first name are text).
  const held = [...loans].sort((a, b) => compareIso(a.since, b.since));
  const more = held.length - MAX_THUMBS;
  return (
    <li className="team__item">
      <button type="button" className="team-row" aria-current={selected || undefined} onClick={onOpen}>
        <Avatar id={user.id} name={user.name} size={32} avatarKey={user.avatarKey} />
        <span className="team-row__who">
          <span className="team-row__name-line">
            <span className="team-row__name">{user.name}</span>
            {user.role === 'admin' && <span className="team-tag">admin</span>}
          </span>
          {user.position && <span className="team-row__position">{user.position}</span>}
          <span className="team-row__sub">{user.email || ROLE_LABEL[user.role]}</span>
        </span>
        <span className="team-row__gear">
          {first ? (
            <>
              <span className="team-row__thumbs" aria-hidden="true">
                {held.slice(0, MAX_THUMBS).map((l) => (
                  <GearThumb key={l.assetId} category={assets.find((a) => a.id === l.assetId)?.category ?? 'accessory'} size={30} round />
                ))}
                {more > 0 && <span className="team-row__more">+{more}</span>}
              </span>
              <span className="team-tag team-tag--out">{loans.length} szt.</span>
              <span className="team-row__held">{`${first.name} · od ${relDays(first.since)}`}</span>
            </>
          ) : (
            <span className="team__muted">—</span>
          )}
        </span>
        <span className="team-row__chev" aria-hidden="true">›</span>
      </button>
    </li>
  );
}

/**
 * A pending invitation (admin). The row button and `Kopiuj tekst` are siblings (a button inside a button is invalid);
 * without a working clipboard `Kopiuj tekst` opens the card, where the text can be selected and copied by hand.
 */
function InvitationRow({ invitation, org, selected, onOpen }: {
  invitation: PendingInvitation; org: string; selected: boolean; onOpen(): void;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    // Cleared first, so a second copy is announced again.
    setCopied(false);
    const r = await copyText(invitationText(org, invitation.email));
    if (r === 'copied') setCopied(true);
    else onOpen();
  };
  return (
    <li className="team__item team__item--pending">
      <button type="button" className="team-row team-row--pending" aria-current={selected || undefined} onClick={onOpen}>
        <span className="team-pending-avatar" aria-hidden="true">?</span>
        <span className="team-row__who">
          <span className="team-row__name">{invitation.email}</span>
          <span className="team-row__sub">zaproszenie · ważne do {dayMonth(invitation.expiresAt)}</span>
        </span>
        <span className="team-row__copy-space" />
        <span className="team-row__chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="team-row__copy" onClick={() => void copy()}>Kopiuj tekst</button>
      <p role="status" className="team__note team-row__note">{copied ? 'Skopiowano.' : ''}</p>
    </li>
  );
}
