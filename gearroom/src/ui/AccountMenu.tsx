import { useEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { legalLink } from './legal/LegalLinks';
import { focusOnOpen } from './quietFocus';

export interface AccountMenuProps {
  id: string;
  /** The avatar button: Escape and Tab return the focus there; a click on it is not "outside". */
  triggerRef: RefObject<HTMLButtonElement | null>;
  onClose(): void;
  onEditProfile(): void;
  onHelp(): void;
  onSignOut(): void;
  onDeleteAccount(): void;
  signOutDisabled: boolean;
  name: string;
  roleLabel: string;
  workspaceName: string;
  avatar: ReactNode;
}

/**
 * Dropdown under the avatar (menu-button pattern): the first item takes focus on open; ↑/↓/Home/End move the focus
 * (↑/↓ wrap), Enter/Space activate, Escape closes and refocuses the avatar button, Tab and a click outside close it.
 */
export function AccountMenu({
  id, triggerRef, onClose, onEditProfile, onHelp, onSignOut, onDeleteAccount, signOutDisabled, name, roleLabel, workspaceName, avatar,
}: AccountMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const enabled = () => [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])];

  useEffect(() => {
    focusOnOpen(enabled()[0]);
    const outside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (ref.current?.contains(target) || triggerRef.current?.contains(target)) return;
      onClose();
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A link opens a new tab and unmounts with the menu: park the focus on the avatar first.
  const closeToTrigger = () => {
    triggerRef.current?.focus();
    onClose();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const list = enabled();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const focusAt = (i: number) => {
      e.preventDefault();
      list[(i + list.length) % list.length]?.focus();
    };
    switch (e.key) {
      case 'ArrowDown': return focusAt(at + 1);
      case 'ArrowUp': return focusAt(at < 0 ? list.length - 1 : at - 1);
      case 'Home': return focusAt(0);
      case 'End': return focusAt(list.length - 1);
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        triggerRef.current?.focus();
        return onClose();
      case ' ':
        // Links answer only Enter natively; Space activates them like the button items.
        if (document.activeElement instanceof HTMLAnchorElement) {
          e.preventDefault();
          document.activeElement.click();
        }
        return;
      case 'Tab':
        // Focus moves on from the avatar button, so the menu closing never strands it.
        triggerRef.current?.focus();
        return onClose();
    }
  };

  const icon = (children: ReactNode) => (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">{children}</svg>
  );

  return (
    <div id={id} ref={ref} className="account-menu" role="menu" aria-label="Konto" onKeyDown={onKeyDown}>
      <div className="account-menu__who">
        {avatar}
        <div className="account-menu__who-text">
          <b>{name}</b>
          <span>{roleLabel} · {workspaceName}</span>
        </div>
      </div>
      <button type="button" role="menuitem" tabIndex={-1} className="account-menu__item" onClick={onEditProfile}>
        {icon(<><circle cx="8" cy="5.5" r="3" /><path d="M2.5 14c.8-2.8 3-4 5.5-4s4.7 1.2 5.5 4" /></>)}
        Edytuj profil
      </button>
      <button type="button" role="menuitem" tabIndex={-1} className="account-menu__item" onClick={onHelp}>
        {icon(<><circle cx="8" cy="8" r="6.2" /><path d="M6.2 6.3a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.1v.6" /><circle cx="8" cy="11.6" r=".5" fill="currentColor" /></>)}
        Pomoc
      </button>
      <button type="button" role="menuitem" tabIndex={-1} className="account-menu__item" disabled={signOutDisabled} onClick={onSignOut}>
        {icon(<path d="M6 2.5H3v11h3M10 5l3 3-3 3M13 8H6" />)}
        Wyloguj
      </button>
      <div role="separator" className="account-menu__sep" />
      <div className="account-menu__legal">
        <a role="menuitem" tabIndex={-1} {...legalLink('terms')} onClick={closeToTrigger}>Regulamin</a>
        <a role="menuitem" tabIndex={-1} {...legalLink('privacy')} onClick={closeToTrigger}>Polityka prywatności</a>
      </div>
      <div className="account-menu__sep-soft" />
      <button type="button" role="menuitem" tabIndex={-1} className="account-menu__item account-menu__item--small account-menu__item--danger" onClick={onDeleteAccount}>Usuń konto</button>
    </div>
  );
}
