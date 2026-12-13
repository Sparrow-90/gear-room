import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useAuthStore } from '../auth/useAuthStore';
import { useGearStore, type View } from '../store/useGearStore';
import { AccountMenu } from './AccountMenu';
import { useOnboardingStore } from '../onboarding/useOnboardingStore';
import { Avatar } from './Avatar';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import { LIVE_LABEL } from './liveLabels';
import { wasKeyboardAction } from './motion/inputModality';
import { play } from './motion/play';
import { DURATION, EASE_IN_OUT, cubicBezier } from './motion/tokens';
import { clearViewMotion, isViewMotion, markViewMotion } from './motion/viewMotion';
import { ProfileDialog } from './ProfileDialog';
import { ROLE_LABEL } from './team/teamShared';
import { SearchBox } from './SearchBox';
import { BetaBadge } from './BetaBadge';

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
  const workspaceName = useAuthStore((s) => s.membership?.workspaceName ?? '');
  const memberRole = useAuthStore((s) => s.membership?.role);
  const store = useGearStore.getState;

  /** Runs `action`, first asking to discard the draft when it is dirty. */
  const guarded = (needed: boolean, action: () => void) => (needed && dirty ? confirmDiscard(action) : action());
  // Build mode lives in EXPLORE only: leaving it ends build mode (after a confirm when there are changes).
  // `animate`: a pointer click on a tab (moves the indicator and fades the content); only while the switch happens
  // within that click, not after a „Niezapisane zmiany” confirm.
  const changeView = (v: View, animate = false) => {
    let inClick = true;
    const go = () => {
      // An instant switch also drops any stale mark (e.g. a click on the tab already shown).
      if (animate && inClick && v !== view) markViewMotion(v);
      else clearViewMotion();
      setView(v);
    };
    if (!building || v === 'explore') go();
    else {
      guarded(true, () => {
        store().exitBuild();
        go();
      });
    }
    inClick = false;
  };
  const changeUser = (id: string) => {
    const toMember = users.find((u) => u.id === id)?.role !== 'admin';
    guarded(toMember, () => setCurrentUser(id));
  };
  // Mobile only: the search cell is collapsed behind an icon (the toggle is hidden on desktop by CSS).
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const accountRef = useRef<HTMLButtonElement>(null);
  /** Closes the menu, puts the focus back on the avatar button (the dialogs return it there) and runs `action`. */
  const fromMenu = (action: () => void) => () => {
    setMenuOpen(false);
    accountRef.current?.focus();
    action();
  };

  // Tab indicator (mockup §5): an accent bar under the tabs that slides (translateX + scaleX, ease-in-out, --d-tab) on
  // a pointer click, from wherever it is drawn now, so quick clicks never jump. Everything else places it at once.
  // Until it has been measured (jsdom, first frame) the current tab keeps its own accent background.
  const navRef = useRef<HTMLElement>(null);
  const indRef = useRef<HTMLSpanElement>(null);
  const shownTabs = TABS.filter((t) => (showExplore || t.view !== 'explore') && (online || t.view !== 'team'));
  const tabsKey = shownTabs.map((t) => t.view).join();
  const placedView = useRef(view);
  useLayoutEffect(() => {
    const nav = navRef.current;
    const ind = indRef.current;
    if (!nav || !ind) return;
    const target = indicatorFor(nav);
    const animate = placedView.current !== view && isViewMotion(view);
    placedView.current = view;
    const from = ind.getBoundingClientRect();
    ind.getAnimations?.().forEach((a) => a.cancel());
    if (!target) {
      delete nav.dataset.indicator;
      return;
    }
    nav.dataset.indicator = 'on';
    ind.style.transform = target;
    if (animate && from.width > 0) {
      const navBox = nav.getBoundingClientRect();
      play(ind, [{ transform: indicatorTransform(from.left - navBox.left - nav.clientLeft, from.width) }, { transform: target }], {
        duration: DURATION.tab,
        easing: cubicBezier(EASE_IN_OUT),
      });
    }
  }, [view, tabsKey]);
  // A resize or a late font changes the tab widths: re-place (not while sliding).
  useEffect(() => {
    const nav = navRef.current;
    const ind = indRef.current;
    if (!nav || !ind || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (ind.getAnimations?.().length) return;
      const target = indicatorFor(nav);
      if (target) ind.style.transform = target;
    });
    ro.observe(nav);
    nav.querySelectorAll('.topbar__tab').forEach((t) => ro.observe(t));
    return () => ro.disconnect();
  }, [tabsKey]);
  // ←/→ move between the tabs and switch at once (keyboard: no motion). Not in build mode: there the arrows move
  // the selected fixture.
  const onTabsKey = (e: KeyboardEvent<HTMLElement>) => {
    if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || building || e.altKey || e.ctrlKey || e.metaKey) return;
    const tabs = [...(navRef.current?.querySelectorAll<HTMLButtonElement>('.topbar__tab:not(:disabled)') ?? [])];
    const at = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    e.preventDefault();
    const next = tabs[(at + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    next.focus();
    changeView(next.dataset.view as View);
  };

  // Focus after the cell has become visible; a display:none input cannot take focus.
  useEffect(() => {
    if (searchOpen) searchInput.current?.focus();
  }, [searchOpen]);

  return (
    <header className="topbar" data-search-open={searchOpen}>
      <div className="topbar__cell topbar__logo">gearroom<span className="topbar__dot">.</span><BetaBadge /></div>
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
      <nav className="topbar__tabs" aria-label="Widoki" ref={navRef} onKeyDown={onTabsKey}>
        <span className="topbar__indicator" ref={indRef} aria-hidden="true" />
        {shownTabs.map((t) => (
          <button
            key={t.view}
            type="button"
            className="topbar__cell topbar__tab"
            data-view={t.view}
            aria-current={view === t.view ? 'page' : undefined}
            disabled={saving && t.view !== 'explore'}
            // Enter/Space on the focused tab is keyboard, so instant (detail 0 in browsers; the key press as a fallback).
            onClick={(e) => changeView(t.view, e.detail > 0 && !wasKeyboardAction())}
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
            ref={accountRef}
            className="topbar__account"
            aria-label="Konto"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-controls={menuOpen ? menuId : undefined}
            // Who (name · position), then the action; the status dot ignores the pointer (it overlaps the avatar),
            // so its hint sits on the hovered button too.
            title={[
              [displayName, position].filter(Boolean).join(' · '),
              online && live !== 'off' ? `Konto · ${LIVE_LABEL[live]}` : 'Konto',
            ].filter(Boolean).join('\n')}
            disabled={!online}
            onClick={() => setMenuOpen((v) => !v)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && !menuOpen) {
                e.preventDefault();
                setMenuOpen(true);
              }
            }}
          >
            <Avatar id={profileId} name={displayName} size={32} avatarKey={avatarKey} />
            <span className="topbar__account-name">{displayName}</span>
          </button>
          {online && live !== 'off' && (
            <span className="topbar__live-dot" role="img" aria-label={LIVE_LABEL[live]} data-live={live} />
          )}
          {menuOpen && online && (
            <AccountMenu
              id={menuId}
              triggerRef={accountRef}
              onClose={() => setMenuOpen(false)}
              onEditProfile={fromMenu(() => setProfileOpen(true))}
              onHelp={fromMenu(() => useOnboardingStore.getState().openHelp())}
              name={displayName}
              roleLabel={memberRole ? ROLE_LABEL[memberRole].replace(/^./, (c) => c.toUpperCase()) : ''}
              workspaceName={workspaceName}
              avatar={<Avatar id={profileId} name={displayName} size={32} avatarKey={avatarKey} />}
              onSignOut={fromMenu(() => guarded(true, () => void signOut()))}
              onDeleteAccount={fromMenu(() => guarded(true, () => setDeleteOpen(true)))}
              signOutDisabled={saving}
            />
          )}
        </div>
      ) : (
        <label className="topbar__cell topbar__user">
          <span className="visually-hidden">Użytkownik</span>
          <select value={currentUserId} onChange={(e) => changeUser(e.target.value)}>
            {users.map((u) => (
              <option key={u.id} value={u.id}>{u.name} · {ROLE_LABEL[u.role]}</option>
            ))}
          </select>
        </label>
      )}
      {signedIn ? (
        // Online, signing out lives in the account menu; this button only covers a signed-in session that is not online.
        !online && <button type="button" className="topbar__cell topbar__reset" disabled={saving} onClick={() => guarded(true, () => void signOut())}>Wyloguj</button>
      ) : (
        <button type="button" className="topbar__cell topbar__reset" disabled={saving} onClick={() => guarded(true, resetDemo)}>Reset demo</button>
      )}
      {profileOpen && online && <ProfileDialog onClose={() => setProfileOpen(false)} />}
      {deleteOpen && online && <DeleteAccountDialog onClose={() => setDeleteOpen(false)} />}
    </header>
  );
}

/** The indicator is 100 px wide at scale 1 (CSS); it is moved and stretched to cover a tab. */
const indicatorTransform = (x: number, width: number) => `translateX(${round(x)}px) scaleX(${round(width / 100)})`;
const round = (n: number) => Math.round(n * 1000) / 1000;

/** Transform that puts the indicator over the current tab, or null when there is none (or no layout yet). */
function indicatorFor(nav: HTMLElement): string | null {
  const tab = nav.querySelector<HTMLElement>('.topbar__tab[aria-current="page"]');
  if (!tab) return null;
  const box = tab.getBoundingClientRect();
  if (box.width <= 0) return null;
  return indicatorTransform(box.left - nav.getBoundingClientRect().left - nav.clientLeft, box.width);
}
