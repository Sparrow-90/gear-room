import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useAuthStore } from '../auth/useAuthStore';
import { useGearStore } from '../store/useGearStore';
import { actorName } from './actorName';
import { fullDate } from './formatTime';
import { useModalDialog } from './useModalDialog';
import './shared.css';
import './ActionDialog.css';

const CONFIRM_WORD = 'USUŃ';
const STALE_MESSAGE = 'Skład studia się zmienił — odśwież stronę i spróbuj ponownie.';

/**
 * Account deletion modal (online only), four situations (see the approved mockup):
 * A member, B sole admin with others (successor named), C sole person (the studio goes too, confirm = studio name),
 * D holds gear (blocked: list + „Pokaż na liście”). The server decides and re-checks everything; the client only
 * shows the likely outcome. Shell on the native `<dialog>`; Escape and the backdrop cancel unless a request runs.
 */
export function DeleteAccountDialog({ onClose }: { onClose(): void }) {
  const titleId = useId();
  const inputId = useId();
  const data = useGearStore((s) => s.data);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const membership = useAuthStore((s) => s.membership);
  const studioName = membership?.workspaceName ?? '';
  // Signed in without a studio (onboarding screen): there is no gear data to show, only the plain account deletion.
  const noStudio = !membership;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const { dialogProps, focusFirst, exit } = useModalDialog((close) => {
    if (busyRef.current) return;
    close(onClose);
  });

  const held = useMemo(
    () => data.loans
      .filter((l) => l.borrowerId === currentUserId && !l.returnedAt)
      .map((l) => ({ loan: l, asset: data.assets.find((a) => a.id === l.assetId) })),
    [data.loans, data.assets, currentUserId],
  );
  const others = data.users.filter((u) => u.id !== currentUserId);
  const me = data.users.find((u) => u.id === currentUserId);
  const blocked = !noStudio && held.length > 0;
  const soleOne = !noStudio && !blocked && others.length === 0;
  const soleAdmin = !noStudio && !blocked && !soleOne && me?.role === 'admin' && !others.some((u) => u.role === 'admin');
  // Only for display: the server picks the successor (earliest membership, tie: smallest user id).
  const successor = soleAdmin ? pickSuccessor(others) : null;
  const assetCount = data.assets.filter((a) => a.status !== 'ARCHIVED').length;

  const expected = soleOne ? studioName : CONFIRM_WORD;
  const matches = text.trim() === expected.trim() && expected.trim() !== '';

  const showOnList = () => {
    const first = held.find((h) => h.asset)?.asset;
    const store = useGearStore.getState();
    store.setView('list');
    if (first) store.select({ kind: 'asset', id: first.id });
    exit(onClose);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!matches || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    const res = await useAuthStore.getState().deleteAccount(text.trim());
    busyRef.current = false;
    if (!alive.current) return;
    setBusy(false);
    // On success the store signs out and the login screen takes over; nothing else to do here.
    if (!res.ok) {
      // The button only enables for the text the client expects, so a server mismatch means the studio changed meanwhile.
      setError(res.code === 'CONFIRM_MISMATCH' ? STALE_MESSAGE : res.message);
    }
  };

  return (
    <dialog {...dialogProps} className="action-dialog" aria-labelledby={titleId}>
      <form className="action-dialog__inner" onSubmit={submit} noValidate>
        <header className="action-dialog__head">
          <h2 id={titleId} className="action-dialog__title">{soleOne ? 'USUŃ KONTO I STUDIO' : 'USUŃ KONTO'}</h2>
        </header>

        {blocked ? (
          <>
            <div className="action-dialog__body">
              <p className="action-dialog__notice">Najpierw zwróć pobrany sprzęt — inaczej studio nie będzie wiedziało, gdzie jest.</p>
              <ul className="action-dialog__list">
                {held.map(({ loan, asset }) => (
                  <li key={loan.id}>
                    <span>{asset ? `${asset.assetCode} · ${asset.name}` : loan.assetId}</span>
                    <span className="action-dialog__hint">od {fullDate(loan.checkedOutAt)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="action-dialog__body">
              <div className="action-dialog__actions">
                <button ref={focusFirst} type="button" className="btn" onClick={() => exit(onClose)}>Zamknij</button>
                <button type="button" className="btn btn--primary" onClick={showOnList}>Pokaż na liście</button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="action-dialog__body">
              {soleOne ? (
                <p className="action-dialog__text">
                  Jesteś jedyną osobą w studiu <b>{studioName}</b>. Razem z kontem usuniemy całe studio: pokój, <b>{assetCount} {assetNoun(assetCount)}</b>, zaproszenia i całą historię.
                </p>
              ) : (
                <p className="action-dialog__text">
                  Usuniemy Twoje imię, e-mail, avatar i stanowisko. W historii studia {soleAdmin ? 'zostaniesz' : 'Twoje pobrania i zgłoszenia zostaną'} jako <b>„Usunięty użytkownik”</b>.
                </p>
              )}
              {soleAdmin && (
                <p className="action-dialog__notice">
                  {successor?.joinedAt
                    ? <>Jesteś jedynym adminem. Rolę admina dostanie <b>{actorName(data, successor.id)}</b> — w studiu najdłużej (od {fullDate(successor.joinedAt)}).</>
                    : 'Jesteś jedynym adminem. Rolę admina dostanie osoba najdłużej w studiu.'}
                </p>
              )}
              <p className="action-dialog__warn">Tej operacji nie można cofnąć.</p>
            </div>
            <div className="action-dialog__body">
              <div className="action-dialog__field">
                <label htmlFor={inputId}>{soleOne ? `WPISZ NAZWĘ STUDIA „${studioName}”, ABY POTWIERDZIĆ` : `WPISZ „${CONFIRM_WORD}”, ABY POTWIERDZIĆ`}</label>
                <input
                  id={inputId}
                  ref={focusFirst}
                  type="text"
                  className="action-dialog__input"
                  value={text}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  disabled={busy}
                  onChange={(e) => setText(e.target.value)}
                />
              </div>
              {error && <p role="alert" className="action-dialog__error">{error}</p>}
            </div>
            <div className="action-dialog__body">
              <div className="action-dialog__actions">
                <button type="button" className="btn" disabled={busy} onClick={() => exit(onClose)}>Anuluj</button>
                <button type="submit" className="btn btn--danger" disabled={busy || !matches}>
                  {busy ? 'Usuwanie…' : soleOne ? 'Usuń konto i studio' : 'Usuń konto na zawsze'}
                </button>
              </div>
            </div>
          </>
        )}
      </form>
    </dialog>
  );
}

/** Earliest `joinedAt` wins; ties (and members without a date, last) go to the smallest id. */
function pickSuccessor<T extends { id: string; joinedAt?: string }>(members: T[]): T | null {
  const ts = (m: { joinedAt?: string }) => {
    const t = m.joinedAt ? Date.parse(m.joinedAt) : NaN;
    return Number.isNaN(t) ? Infinity : t;
  };
  const sorted = [...members].sort((a, b) => {
    const ta = ts(a), tb = ts(b);
    if (ta !== tb) return ta < tb ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return sorted[0] ?? null;
}

/** Polish plural: 1 sprzęt, 2–4 sprzęty, 0/5+ sprzętów (mockup: „20 sprzętów”). */
function assetNoun(n: number): string {
  if (n === 1) return 'sprzęt';
  const last = n % 10;
  const teen = n % 100 >= 12 && n % 100 <= 14;
  return last >= 2 && last <= 4 && !teen ? 'sprzęty' : 'sprzętów';
}
