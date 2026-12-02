import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { errorMessage, useGearStore, type StoreError } from '../store/useGearStore';
import { Avatar } from './Avatar';
import { AVATAR_KEYS, AVATAR_LABELS, isAvatarKey } from './avatars/presets';
import { useModalDialog } from './useModalDialog';
import './shared.css';
import './ProfileDialog.css';

/** Name errors differ from the shared texts ("Nazwa…" is for fixtures and assets). */
const nameError = (code: StoreError | null): string =>
  code === 'EMPTY_NAME' ? 'Podaj imię.'
    : code === 'INVALID_INPUT' ? 'Imię może mieć najwyżej 60 znaków.'
      : errorMessage[code ?? 'NETWORK'];

/** Profile modal (online only): own display name and the 90s avatar picker. A picked avatar saves at once. */
export function ProfileDialog({ onClose }: { onClose(): void }) {
  const titleId = useId();
  const store = useGearStore.getState;
  const currentUserId = useGearStore((s) => s.currentUserId);
  const me = useGearStore((s) => s.data.users.find((u) => u.id === s.currentUserId));
  const serverKey = me && isAvatarKey(me.avatarKey) ? me.avatarKey : null;
  const { dialogProps, focusFirst } = useModalDialog(onClose);

  const [name, setName] = useState(me?.name ?? '');
  const [nameBusy, setNameBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(serverKey);
  const [status, setStatus] = useState<string | null>(null);
  const [nameErr, setNameErr] = useState<string | null>(null);
  const [avatarErr, setAvatarErr] = useState<string | null>(null);

  // Avatar saves are serialised: while one is in flight a new pick only moves `wanted`, and the loop sends the
  // latest one afterwards, so the last click wins and the tile never flips back.
  const wanted = useRef<string | null>(serverKey);
  const sent = useRef<string | null>(serverKey);
  const flying = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  // An external change (another tab, a reload) shows up when nothing of ours is pending.
  useEffect(() => {
    if (flying.current || wanted.current !== sent.current) return;
    wanted.current = sent.current = serverKey;
    setSelected(serverKey);
  }, [serverKey]);

  const pick = async (key: string | null) => {
    setSelected(key);
    wanted.current = key;
    setStatus(null);
    setAvatarErr(null);
    if (flying.current) return;
    flying.current = true;
    let ok = true;
    try {
      while (wanted.current !== sent.current) {
        const target = wanted.current;
        ok = await store().setAvatar(target);
        if (ok) sent.current = target;
        // A failed save does not drop a newer queued pick: the loop goes on to send it; only a failed final pick stops.
        else if (wanted.current === target) break;
      }
    } finally {
      flying.current = false;
    }
    if (!alive.current) return;
    if (ok) setStatus('Avatar zmieniony.');
    else {
      const current = store().data.users.find((u) => u.id === store().currentUserId)?.avatarKey;
      const back = isAvatarKey(current) ? current : null;
      wanted.current = sent.current = back;
      setSelected(back);
      setAvatarErr(errorMessage[store().lastError ?? 'NETWORK']);
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (nameBusy) return;
    setNameBusy(true);
    setStatus(null);
    setNameErr(null);
    const ok = await store().updateProfile(name);
    if (!alive.current) return;
    setNameBusy(false);
    if (ok) setStatus('Zapisano.');
    else setNameErr(nameError(store().lastError));
  };

  return (
    <dialog {...dialogProps} className="action-dialog profile-dialog" aria-labelledby={titleId}>
      <div className="action-dialog__inner">
        <header className="action-dialog__head">
          <h2 id={titleId} className="action-dialog__title">PROFIL</h2>
        </header>
        <form className="action-dialog__body" onSubmit={save}>
          <label className="action-dialog__field">
            Imię
            <input ref={focusFirst} className="profile-dialog__input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="action-dialog__actions">
            <button type="submit" className="btn btn--primary" disabled={nameBusy}>Zapisz</button>
          </div>
        </form>
        <div className="action-dialog__body">
          <fieldset className="profile-dialog__picker">
            <legend>AVATAR</legend>
            <div className="profile-dialog__grid">
              {[...AVATAR_KEYS, null].map((key) => {
                const label = key ? AVATAR_LABELS[key] : 'Inicjały';
                return (
                  <button
                    key={label}
                    type="button"
                    className="profile-dialog__tile"
                    aria-pressed={selected === key}
                    aria-label={label}
                    onClick={() => void pick(key)}
                  >
                    <Avatar id={currentUserId} name={me?.name ?? ''} size={48} avatarKey={key} />
                    <span aria-hidden="true">{label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <p role="status" className="profile-dialog__status">{status}</p>
          {(nameErr ?? avatarErr) && <p key={nameErr ?? avatarErr} role="alert" className="action-dialog__error">{nameErr ?? avatarErr}</p>}
          <div className="action-dialog__actions">
            <button type="button" className="btn" onClick={onClose}>Zamknij</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
