import { useId, useState } from 'react';
import { useGearStore } from '../../store/useGearStore';
import { fullDate } from '../formatTime';
import { LINK_TOAST } from '../toast/actionToasts';
import { toastScope } from '../toast/toastStore';
import { Copyable } from './Copyable';
import { takeError, textOf } from './teamShared';
import { useFocusOnOpen } from './useFocusOnOpen';
import './TeamCards.css';

/** The workspace join link (admin): create, copy, replace (`Nowy link` invalidates the old one), revoke. */
export function JoinLinkCard() {
  const link = useGearStore((s) => s.team.link);
  const headingRef = useFocusOnOpen<HTMLHeadingElement>('team-link');
  const headingId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (act: () => Promise<boolean>, onOk?: (say: ReturnType<typeof toastScope>) => void) => {
    setError(null);
    setBusy(true);
    const say = toastScope();
    const ok = await act();
    setBusy(false);
    if (ok) onOk?.(say);
    else setError(textOf(takeError()));
  };
  const create = () => void run(() => useGearStore.getState().createInviteLink(), (say) => say(LINK_TOAST));
  const revoke = () => void run(() => useGearStore.getState().revokeInviteLink());

  return (
    <section className="team-card" aria-labelledby={headingId}>
      <h2 ref={headingRef} id={headingId} tabIndex={-1} className="team-card__title">Link do dołączenia</h2>
      {link ? (
        <>
          <Copyable key={link.token} text={`${location.origin}/?join=${link.token}`} label="Link do dołączenia" />
          <p className="team__muted">Ważny do {fullDate(link.expiresAt)}</p>
          <div className="team-card__actions">
            <button type="button" className="btn" disabled={busy} onClick={create}>Nowy link</button>
            <button type="button" className="btn" disabled={busy} onClick={revoke}>Unieważnij</button>
          </div>
        </>
      ) : (
        <button type="button" className="btn btn--primary team-card__start" disabled={busy} onClick={create}>Utwórz link</button>
      )}
      {error && <p role="alert" className="team__error">{error}</p>}
    </section>
  );
}
