import { legalLink } from './legal/LegalLinks'
import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react';

export interface AccountMenuProps {
  id: string;
  /** The avatar button: Escape and Tab return the focus there; a click on it is not "outside". */
  triggerRef: RefObject<HTMLButtonElement | null>;
  onClose(): void;
  onEditProfile(): void;
  onSignOut(): void;
  onDeleteAccount(): void;
  signOutDisabled: boolean;
}

/**
 * Dropdown under the avatar (menu-button pattern): the first item takes focus on open; ↑/↓/Home/End move the focus
 * (↑/↓ wrap), Enter/Space activate, Escape closes and refocuses the avatar button, Tab and a click outside close it.
 */
export function AccountMenu({ id, triggerRef, onClose, onEditProfile, onSignOut, onDeleteAccount, signOutDisabled }: AccountMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const enabled = () => [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])];

  useEffect(() => {
    enabled()[0]?.focus();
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

  return (
    <div id={id} ref={ref} className="account-menu" role="menu" aria-label="Konto" onKeyDown={onKeyDown}>
      <button type="button" role="menuitem" tabIndex={-1} className="account-menu__item" onClick={onEditProfile}>Edytuj profil</button>
      <a role="menuitem" tabIndex={-1} className="account-menu__item" {...legalLink('terms')} onClick={closeToTrigger}>Regulamin</a>
      <a role="menuitem" tabIndex={-1} className="account-menu__item" {...legalLink('privacy')} onClick={closeToTrigger}>Polityka prywatności</a>
      <button type="button" role="menuitem" tabIndex={-1} className="account-menu__item" disabled={signOutDisabled} onClick={onSignOut}>Wyloguj</button>
      <div role="separator" className="account-menu__sep" />
      <button type="button" role="menuitem" tabIndex={-1} className="account-menu__item account-menu__item--danger" onClick={onDeleteAccount}>Usuń konto</button>
    </div>
  );
}
