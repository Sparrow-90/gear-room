import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../auth/useAuthStore';
import { useGearStore, type View } from '../store/useGearStore';
import { Avatar } from './Avatar';
import { LIVE_LABEL } from './liveLabels';
import { ProfileDialog } from './ProfileDialog';
import { SearchBox } from './SearchBox';

const TABS: { view: View; label: string }[] = [
  { view: 'explore', label: 'EXPLORE' },
  { view: 'list', label: 'LISTA' },
  { view: 'activity', label: 'AKTYWNOŚĆ' },
  { view: 'team', label: 'ZESPÓŁ' },
];

export interface TopBarProps {
  showExplore?: boolean;
  view?: View;
  /** Asks before an action would discard an unsaved build draft; calls `proceed` once confirmed. */
  confirmDiscard?: (proceed: () => void) => void;
}

const proceedAtOnce = (proceed: () => void) => proceed();

export function TopBar({ showExplore = true, view: shownView, confirmDiscard = proceedAtOnce }: TopBarProps) {
  const storedView = useGearStore((s) => s.view);
  const view = shownView ?? storedView;
  const setView = useGearStore((s) => s.setView);
  const users = useGearStore((s) => s.data.users);
  const currentUserId = useGearStore((s) => s.currentUserId);
  const setCurrentUser = useGearStore((s) => s.setCurrentUser);
  const resetDemo = useGearStore((s) => s.resetDemo);
  const building = useGearStore((s) => s.build != null);
  const dirty = useGearStore((s) => s.build?.dirty ?? false);
  // Leaving build mode mid-save would let the save's result land on a later build: those ways out wait for it.
  const saving = useGearStore((s) => s.build?.saving ?? false);
  const signedIn = useAuthStore((s) => s.phase === 'member');
  const online = useGearStore((s) => s.mode === 'online');
  const live = useGearStore((s) => s.live);
  const profileId = useAuthStore((s) => s.profile?.id ?? '');
  const profileName = useAuthStore((s) => s.profile?.displayName ?? s.profile?.email ?? '');
  // Online, the same name as in ZESPÓŁ and the history (profiles.display_name); the auth profile until it is loaded.
  const teamName = useGearStore((s) => (s.mode === 'online' ? s.data.users.find((u) => u.id === s.currentUserId)?.name : undefined));
  const displayName = teamName ?? profileName;
  const avatarKey = useGearStore((s) => (s.mode === 'online' ? s.data.users.find((u) => u.id === s.currentUserId)?.avatarKey : undefined));
  const position = useGearStore((s) => (s.mode === 'online' ? s.data.users.find((u) => u.id === s.currentUserId)?.position : undefined));
  const signOut = useAuthStore((s) => s.signOut);
  const store = useGearStore.getState;

  /** Runs `action`, first asking to discard the draft when it is dirty. */
  const guarded = (needed: boolean, action: () => void) => (needed && dirty ? confirmDiscard(action) : action());
  // Build mode lives in EXPLORE only: leaving it ends build mode (after a confirm when there are changes).
  const changeView = (v: View) => {
    if (!building || v === 'explore') return setView(v);
    guarded(true, () => {
      store().exitBuild();
      setView(v);
    });
  };
  const changeUser = (id: string) => {
    const toMember = users.find((u) => u.id === id)?.role !== 'admin';
    guarded(toMember, () => setCurrentUser(id));
  };
  // Mobile only: the search cell is collapsed behind an icon (the toggle is hidden on desktop by CSS).
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  // Focus after the cell has become visible; a display:none input cannot take focus.
  useEffect(() => {
    if (searchOpen) searchInput.current?.focus();
  }, [searchOpen]);

  return (
    <header className="topbar" data-search-open={searchOpen}>
      <div className="topbar__cell topbar__logo">gearroom<span className="topbar__dot">.</span></div>
      <button
        type="button"
        className="topbar__cell topbar__search-toggle"
        aria-label="Szukaj"
        aria-expanded={searchOpen}
        aria-controls="topbar-search"
        onClick={() => setSearchOpen((v) => !v)}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
          <circle cx="7.5" cy="7.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M11.5 11.5 16.5 16.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
        </svg>
      </button>
      <nav className="topbar__tabs" aria-label="Widoki">
        {TABS.filter((t) => (showExplore || t.view !== 'explore') && (online || t.view !== 'team')).map((t) => (
          <button
            key={t.view}
            type="button"
            className="topbar__cell topbar__tab"
            aria-current={view === t.view ? 'page' : undefined}
            disabled={saving && t.view !== 'explore'}
            onClick={() => changeView(t.view)}
          >
            {t.label}
          </button>
        ))}
      </nav>
      <div id="topbar-search" className="topbar__cell topbar__search"><SearchBox inputRef={searchInput} onChoose={() => setSearchOpen(false)} /></div>
      {signedIn ? (
        <div className="topbar__cell topbar__user-group">
          <button
            type="button"
            className="topbar__account"
            aria-label="Profil"
            // Who (name · position), then the action; the status dot ignores the pointer (it overlaps the avatar),
            // so its hint sits on the hovered button too.
            title={[
              [displayName, position].filter(Boolean).join(' · '),
              online && live !== 'off' ? `Profil · ${LIVE_LABEL[live]}` : 'Profil',
            ].filter(Boolean).join('\n')}
            disabled={!online}
            onClick={() => setProfileOpen(true)}
          >
            <Avatar id={profileId} name={displayName} size={32} avatarKey={avatarKey} />
            <span className="topbar__account-name">{displayName}</span>
          </button>
          {online && live !== 'off' && (
            <span className="topbar__live-dot" role="img" aria-label={LIVE_LABEL[live]} data-live={live} />
          )}
        </div>
      ) : (
        <label className="topbar__cell topbar__user">
          <span className="visually-hidden">Użytkownik</span>
          <select value={currentUserId} onChange={(e) => changeUser(e.target.value)}>
            {users.map((u) => (
              <option key={u.id} value={u.id}>{u.name} · {u.role === 'admin' ? 'admin' : 'członek'}</option>
            ))}
          </select>
        </label>
      )}
      {signedIn ? (
        <button type="button" className="topbar__cell topbar__reset" disabled={saving} onClick={() => guarded(true, () => void signOut())}>Wyloguj</button>
      ) : (
        <button type="button" className="topbar__cell topbar__reset" disabled={saving} onClick={() => guarded(true, resetDemo)}>Reset demo</button>
      )}
      {profileOpen && online && <ProfileDialog onClose={() => setProfileOpen(false)} />}
    </header>
  );
}
