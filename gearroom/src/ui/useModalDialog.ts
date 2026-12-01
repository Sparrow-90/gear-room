import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type SyntheticEvent } from 'react';

/**
 * Shell behaviour shared by the native `<dialog>` modals (ActionDialog, ConfirmDialog, AssetFormDialog).
 * - On mount: `showModal()`, focus `initialFocus`, and on unmount return focus to the opener (if still in the page).
 * - Escape (native `cancel`) and a backdrop click call `onDismiss`. A click counts as a backdrop click only when
 *   the mousedown also started on the dialog itself, so a drag out of a field never closes it.
 * - A close the browser makes on its own (e.g. Android back gesture) also calls `onDismiss`.
 * - Escape is kept from reaching document-level handlers (e.g. BottomSheet).
 */
export function useModalDialog(onDismiss: () => void) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const initialFocus = useRef<HTMLElement | null>(null);
  const pressedOnBackdrop = useRef(false);
  const closingByUs = useRef(false);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    const returnTo = document.activeElement;
    closingByUs.current = false;
    if (!el.hasAttribute('open')) el.showModal();
    initialFocus.current?.focus();
    return () => {
      closingByUs.current = true;
      if (el.hasAttribute('open')) el.close();
      // The opener may have unmounted meanwhile; only return focus to an element still in the page.
      if (returnTo instanceof HTMLElement && returnTo.isConnected) returnTo.focus();
    };
  }, []);

  const dialogProps = {
    ref: dialogRef,
    onCancel: (e: SyntheticEvent<HTMLDialogElement>) => {
      e.preventDefault();
      onDismiss();
    },
    onClose: (e: SyntheticEvent<HTMLDialogElement>) => {
      if (!e.currentTarget.hasAttribute('open') && !closingByUs.current) onDismiss();
    },
    onKeyDown: (e: KeyboardEvent<HTMLDialogElement>) => {
      if (e.key === 'Escape') e.stopPropagation();
    },
    onMouseDown: (e: MouseEvent<HTMLDialogElement>) => {
      pressedOnBackdrop.current = e.target === e.currentTarget;
    },
    onClick: (e: MouseEvent<HTMLDialogElement>) => {
      const fromBackdrop = pressedOnBackdrop.current;
      pressedOnBackdrop.current = false;
      if (fromBackdrop && e.target === e.currentTarget) onDismiss();
    },
  };

  /** Ref callback for the element that takes focus when the dialog opens. */
  const focusFirst = (el: HTMLElement | null) => { initialFocus.current = el; };

  return { dialogProps, focusFirst };
}
