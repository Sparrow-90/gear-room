import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../auth/useAuthStore';
import { useGearStore, type LiveStatus, type View } from '../store/useGearStore';
import { MOBILE_QUERY } from '../styles/breakpoints';
import { Avatar } from './Avatar';
import { ProfileDialog } from './ProfileDialog';
import { SearchBox } from './SearchBox';
import { useMediaQuery } from './useMediaQuery';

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

/** Realtime connection labels (the phone shows only the dot, labelled with the same text). */
const LIVE_LABEL: Record<Exclude<LiveStatus, 'off'>, string> = { live: 'Na żywo', connecting: 'Łączenie…', offline: 'Offline' };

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
  const signedIn = useAuthStore((s) => s.phase === 'member');
  const online = useGearStore((s) => s.mode === 'online');
  const live = useGearStore((s) => s.live);
  const profileId = useAuthStore((s) => s.profile?.id ?? '');
  const profileName = useAuthStore((s) => s.profile?.displayName ?? s.profile?.email ?? '');
  // Online, the same name as in ZESPÓŁ and the history (profiles.display_name); the auth profile until it is loaded.
  const teamName = useGearStore((s) => (s.mode === 'online' ? s.data.users.find((u) => u.id === s.currentUserId)?.name : undefined));
  const displayName = teamName ?? profileName;
  const avatarKey = useGearStore((s) => (s.mode === 'online' ? s.data.users.find((u) => u.id === s.currentUserId)?.avatarKey : undefined));
  const signOut = useAuthStore((s) => s.signOut);
  const isAdmin = users.find((u) => u.id === currentUserId)?.role === 'admin';
  const isMobile = useMediaQuery(MOBILE_QUERY);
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
            onClick={() => changeView(t.view)}
          >
            {t.label}
          </button>
        ))}
      </nav>
      <div id="topbar-search" className="topbar__cell topbar__search"><SearchBox inputRef={searchInput} onChoose={() => setSearchOpen(false)} /></div>
      {signedIn ? (
        <button
          type="button"
          className="topbar__cell topbar__user topbar__account"
          aria-label="Profil"
          disabled={!online}
          onClick={() => setProfileOpen(true)}
        >
          <Avatar id={profileId} name={displayName} size={24} avatarKey={avatarKey} />
          <span className="topbar__account-name">{displayName}</span>
        </button>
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
      {online && live !== 'off' && (
        isMobile
          ? (
            <span className="topbar__cell topbar__live" data-live={live} role="img" aria-label={LIVE_LABEL[live]}>
              <span className="topbar__live-dot" aria-hidden="true" />
            </span>
          )
          : (
            <span className="topbar__cell topbar__live" data-live={live}>
              <span className="topbar__live-dot" aria-hidden="true" />
              {LIVE_LABEL[live]}
            </span>
          )
      )}
      {isAdmin && view === 'explore' && !building && (
        isMobile
          ? <span className="topbar__cell topbar__build-note">Tryb budowy jest dostępny na komputerze</span>
          : (
            <button type="button" className="topbar__cell topbar__build" onClick={() => store().enterBuild()}>
              TRYB BUDOWY
            </button>
          )
      )}
      {signedIn ? (
        <button type="button" className="topbar__cell topbar__reset" onClick={() => guarded(true, () => void signOut())}>Wyloguj</button>
      ) : (
        <button type="button" className="topbar__cell topbar__reset" onClick={() => guarded(true, resetDemo)}>Reset demo</button>
      )}
      {profileOpen && online && <ProfileDialog onClose={() => setProfileOpen(false)} />}
    </header>
  );
}
