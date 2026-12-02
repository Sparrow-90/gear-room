import { useId, useState } from 'react';
import { useAuthStore } from '../../auth/useAuthStore';
import type { PendingInvitation } from '../../data/loadTeamAdmin';
import { useGearStore } from '../../store/useGearStore';
import { fullDate } from '../formatTime';
import { Copyable } from './Copyable';
import { useTeamNotice } from './teamNotice';
import { invitationText, ROLE_LABEL, takeError, textOf } from './teamShared';
import { useFocusOnOpen } from './useFocusOnOpen';
import './TeamCards.css';

/** A pending invitation (admin): who, role, expiry, the text to copy and `Cofnij zaproszenie`. */
export function InvitationCard({ invitationId }: { invitationId: string }) {
  const invitation = useGearStore((s) => s.team.invitations.find((i) => i.id === invitationId));
  if (!invitation) return null;
  return <Card key={invitation.id} invitation={invitation} />;
}

function Card({ invitation }: { invitation: PendingInvitation }) {
  const org = useAuthStore((s) => s.membership?.workspaceName ?? '');
  const headingRef = useFocusOnOpen<HTMLHeadingElement>(invitation.id);
  const headingId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const revoke = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    const ok = await useGearStore.getState().revokeInvitation(invitation.id);
    setBusy(false);
    // Revoked: the reload closed this card; keep focus in the list.
    if (ok) {
      useTeamNotice.getState().focusList();
      return;
    }
    const text = textOf(takeError());
    // Gone meanwhile (accepted or revoked elsewhere: INVITE_INVALID): the reload closed this card, so the message
    // goes above the list.
    if (useGearStore.getState().team.invitations.some((i) => i.id === invitation.id)) setError(text);
    else useTeamNotice.getState().show(text);
  };

  return (
    <section className="team-card" aria-labelledby={headingId}>
      <div className="team-card__head">
        <span className="team-pending-avatar team-pending-avatar--48" aria-hidden="true">?</span>
        <div className="team-card__who">
          <h2 ref={headingRef} id={headingId} tabIndex={-1} className="team-card__title team-card__title--email">
            {invitation.email}
          </h2>
          <p className="team-card__sub">zaproszenie</p>
        </div>
      </div>
      <div className="team-card__field">
        <span>Rola</span>
        <span className="team-card__value">{ROLE_LABEL[invitation.role]}</span>
      </div>
      <p className="team__muted">ważne do {fullDate(invitation.expiresAt)}</p>
      <h3 className="team-card__label">TEKST ZAPROSZENIA</h3>
      <Copyable text={invitationText(org, invitation.email)} label="Tekst zaproszenia" multiline />
      {error && <p role="alert" className="team__error">{error}</p>}
      {/* aria-disabled, not disabled: disabling the focused button would drop focus to <body>. */}
      <button type="button" className="team-card__danger" aria-disabled={busy || undefined} onClick={() => void revoke()}>
        Cofnij zaproszenie
      </button>
    </section>
  );
}
