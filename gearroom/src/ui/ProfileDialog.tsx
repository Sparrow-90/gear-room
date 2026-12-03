import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { errorMessage, useGearStore, type StoreError } from '../store/useGearStore';
import { Avatar } from './Avatar';
import { AVATAR_KEYS, AVATAR_LABELS, isAvatarKey } from './avatars/presets';
import { ConfirmDialog } from './ConfirmDialog';
import { useModalDialog } from './useModalDialog';
import './shared.css';
import './ProfileDialog.css';

/** Name errors differ from the shared texts ("Nazwa…" is for fixtures and assets). */
const nameError = (code: StoreError | null): string =>
  code === 'EMPTY_NAME' ? 'Podaj imię.'
    : code === 'INVALID_INPUT' ? 'Imię może mieć najwyżej 60 znaków.'
      : errorMessage[code ?? 'NETWORK'];

/**
 * Profile modal (online only). Name and avatar are a draft: picking a tile only previews, one "Zapisz" sends
 * whatever differs from the server state. Cancel and Escape ask before discarding a dirty draft.
 */
export function ProfileDialog({ onClose }: { onClose(): void }) {
  const titleId = useId();
  const store = useGearStore.getState;
  const currentUserId = useGearStore((s) => s.currentUserId);
  const me = useGearStore((s) => s.data.users.find((u) => u.id === s.currentUserId));
  const serverKey = me && isAvatarKey(me.avatarKey) ? me.avatarKey : null;

  const [name, setName] = useState(me?.name ?? '');
  const [selected, setSelected] = useState<string | null>(serverKey);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  // An untouched field follows an external change (realtime, another tab); an edited one keeps the draft.
  const baseName = useRef(me?.name ?? '');
  const baseKey = useRef(serverKey);
  const serverName = me?.name ?? '';
  useEffect(() => {
    const prev = baseName.current;
    baseName.current = serverName;
    if (prev !== serverName) setName((draft) => (draft === prev ? serverName : draft));
  }, [serverName]);
  useEffect(() => {
    const prev = baseKey.current;
    baseKey.current = serverKey;
    if (prev !== serverKey) setSelected((draft) => (draft === prev ? serverKey : draft));
  }, [serverKey]);

  const nameDirty = name.trim() !== (me?.name ?? '');
  const avatarDirty = selected !== serverKey;
  const dirty = nameDirty || avatarDirty;
  const changes = [nameDirty && 'imię', avatarDirty && 'avatar'].filter(Boolean).join(', ');

  const requestClose = () => (dirty ? setConfirming(true) : onClose());
  const { dialogProps, focusFirst } = useModalDialog(requestClose);

  const edited = () => { setStatus(null); setError(null); };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !dirty) return;
    setBusy(true);
    edited();
    // Name first, then avatar; the first failure stops and leaves the rest dirty against the server state.
    let failure: string | null = null;
    try {
      if (nameDirty && !(await store().updateProfile(name.trim()))) failure = nameError(store().lastError);
      else if (avatarDirty && !(await store().setAvatar(selected))) failure = errorMessage[store().lastError ?? 'NETWORK'];
    } catch {
      failure = errorMessage.NETWORK;
    } finally {
      if (alive.current) setBusy(false);
    }
    if (!alive.current) return;
    if (failure) setError(failure);
    else setStatus('Zapisano.');
  };

  return (
    <>
      <dialog {...dialogProps} className="action-dialog profile-dialog" aria-labelledby={titleId}>
        <form className="action-dialog__inner" onSubmit={save}>
          <header className="action-dialog__head profile-dialog__head">
            <Avatar id={currentUserId} name={name.trim() || me?.name || ''} size={64} avatarKey={selected} />
            <div>
              <h2 id={titleId} className="action-dialog__title">PROFIL</h2>
              <small className="profile-dialog__hint">Podgląd zmienia się od razu, zapis po kliknięciu „Zapisz”.</small>
            </div>
          </header>
          <div className="action-dialog__body">
            <label className="action-dialog__field">
              Imię
              <input
                ref={focusFirst}
                className="profile-dialog__input"
                value={name}
                maxLength={80}
                onChange={(e) => { setName(e.target.value); edited(); }}
              />
            </label>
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
                      onClick={() => { setSelected(key); edited(); }}
                    >
                      <Avatar id={currentUserId} name={me?.name ?? ''} size={72} avatarKey={key} />
                      <span aria-hidden="true">{label}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <p role="status" className="profile-dialog__status">{status}</p>
            {error && <p key={error} role="alert" className="action-dialog__error">{error}</p>}
          </div>
          <footer className="profile-dialog__foot">
            <small className="profile-dialog__dirty">{dirty ? `Niezapisane zmiany: ${changes}` : ''}</small>
            <button type="button" className="btn" onClick={requestClose}>Anuluj</button>
            <button type="submit" className="btn btn--primary" disabled={!dirty || busy}>Zapisz</button>
          </footer>
        </form>
      </dialog>
      <ConfirmDialog
        open={confirming}
        title="NIEZAPISANE ZMIANY"
        message="Odrzucić zmiany?"
        confirmLabel="Odrzuć zmiany"
        cancelLabel="Wróć do edycji"
        onConfirm={onClose}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
