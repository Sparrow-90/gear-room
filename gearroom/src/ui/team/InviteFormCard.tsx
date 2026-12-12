import { useId, useRef, useState, type FormEvent } from 'react';
import { useAuthStore } from '../../auth/useAuthStore';
import type { Role } from '../../domain/types';
import { useGearStore } from '../../store/useGearStore';
import { invitationToast } from '../toast/actionToasts';
import { toastScope } from '../toast/toastStore';
import { Copyable } from './Copyable';
import { BAD_EMAIL, invitationText, ROLE_LABEL, takeError, textOf } from './teamShared';
import { useFocusOnOpen } from './useFocusOnOpen';
import './TeamCards.css';

/** `+ Zaproś osobę` (admin): e-mail and role. A sent invitation opens its own card. */
export function InviteFormCard() {
  const org = useAuthStore((s) => s.membership?.workspaceName ?? '');
  const headingRef = useFocusOnOpen<HTMLHeadingElement>('team-invite');
  const headingId = useId();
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
      setError(BAD_EMAIL);
      emailRef.current?.focus();
      return;
    }
    setBusy(true);
    const say = toastScope();
    const ok = await useGearStore.getState().createInvitation(address, role);
    setBusy(false);
    if (ok) {
      say(invitationToast(address));
      // The action reloaded the team: show the new invitation's card. Without it (the reload failed) the text
      // stays here.
      const s = useGearStore.getState();
      const created = s.team.invitations.find((i) => i.email.toLowerCase() === address.toLowerCase());
      if (created) {
        s.select({ kind: 'invitation', id: created.id });
        return;
      }
      setSent(address);
      setEmail('');
      return;
    }
    const code = takeError();
    setError(code === 'INVALID_INPUT' ? BAD_EMAIL : textOf(code));
    // Back to the field to correct; the alert is announced on its own.
    emailRef.current?.focus();
  };

  return (
    <section className="team-card" aria-labelledby={headingId}>
      <h2 ref={headingRef} id={headingId} tabIndex={-1} className="team-card__title">Zaproś osobę</h2>
      <form className="team-invite" noValidate onSubmit={(e) => void submit(e)}>
        <label className="team__field">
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
        <label className="team__field">
          Rola
          <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="member">{ROLE_LABEL.member}</option>
            <option value="admin">{ROLE_LABEL.admin}</option>
          </select>
        </label>
        <button type="submit" className="btn btn--primary" disabled={busy}>Zaproś</button>
      </form>
      {error && <p role="alert" className="team__error">{error}</p>}
      {sent && <Copyable key={sent} text={invitationText(org, sent)} label="Tekst zaproszenia" multiline />}
    </section>
  );
}
