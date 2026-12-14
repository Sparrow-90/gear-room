import { useCallback, useEffect, useRef, type KeyboardEvent, type MouseEvent, type SyntheticEvent } from 'react';
import { play } from './motion/play';
import { DURATION } from './motion/tokens';
import { prefersReducedMotion } from './motion/useReducedMotion';
import { focusOnOpen } from './quietFocus';

const ENTER: Keyframe[] = [
  { opacity: 0, transform: 'scale(0.96)', filter: 'blur(4px)' },
  { opacity: 1, transform: 'none', filter: 'blur(0)' },
];
const EXIT: Keyframe[] = [
  { opacity: 1, transform: 'none', filter: 'blur(0)' },
  { opacity: 0, transform: 'scale(0.98)', filter: 'blur(2px)' },
];
const BACKDROP = '::backdrop';

/** Plays the dialog's exit, then calls `after` (see `useModalDialog`). */
export type DialogExit = (after: () => void) => void;
/** What asked the dialog to dismiss itself. */
export type DismissVia = 'escape' | 'backdrop' | 'native';
/** How long after `after` a dialog still in the page counts as kept open (React may commit its unmount a frame later). */
const KEPT_OPEN_MS = 50;

/**
 * Shell behaviour shared by the native `<dialog>` modals (ActionDialog, ConfirmDialog, AssetFormDialog, …).
 * - On mount: `showModal()`, the entry animation (blur + scale on the box, fade on the backdrop), focus `initialFocus`,
 *   and on unmount return focus to the opener (if still in the page).
 * - Escape (native `cancel`) and a backdrop click call `onDismiss(exit, via)`. A click counts as a backdrop click only when
 *   the mousedown also started on the dialog itself, so a drag out of a field never closes it.
 * - A close the browser makes on its own (e.g. Android back gesture) also calls `onDismiss`.
 * - Escape is kept from reaching document-level handlers (e.g. BottomSheet).
 * - `exit(after)` plays the (shorter) exit and then calls `after` once; the component wraps its actual close in it
 *   (not a „discard changes?” prompt). It is instant inside an Escape / native close, under reduced motion and
 *   without WAAPI (tests). One exit at a time; Escape during it closes at once; an unmount drops it.
 */
export function useModalDialog(onDismiss: (exit: DialogExit, via: DismissVia) => void) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const initialFocus = useRef<HTMLElement | null>(null);
  const pressedOnBackdrop = useRef(false);
  const closingByUs = useRef(false);
  const anims = useRef<Animation[]>([]);
  /** The running exit: `done` calls its `after` (once). */
  const exiting = useRef<{ done(): void } | null>(null);
  /** Set while handling Escape / a native close: an exit asked for meanwhile is instant. */
  const instant = useRef(false);
  const keptOpenTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const stopAnims = () => {
    anims.current.forEach((a) => a.cancel());
    anims.current = [];
  };

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    const returnTo = document.activeElement;
    closingByUs.current = false;
    if (!el.hasAttribute('open')) el.showModal();
    anims.current = [
      play(el, ENTER, { duration: DURATION.dialog }),
      play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: DURATION.dialog, pseudoElement: BACKDROP }),
    ].filter((a): a is Animation => a !== null);
    focusOnOpen(initialFocus.current);
    return () => {
      exiting.current = null;
      clearTimeout(keptOpenTimer.current);
      stopAnims();
      el.removeAttribute('inert');
      closingByUs.current = true;
      if (el.hasAttribute('open')) el.close();
      // The opener may have unmounted meanwhile; only return focus to an element still in the page.
      if (returnTo instanceof HTMLElement && returnTo.isConnected) returnTo.focus();
    };
  }, []);

  const exit = useCallback<DialogExit>((after) => {
    if (exiting.current) return;
    const el = dialogRef.current;
    if (!el || instant.current || prefersReducedMotion()) {
      after();
      return;
    }
    stopAnims();
    const box = play(el, EXIT, { duration: DURATION['dialog-exit'], fill: 'forwards' });
    if (!box) {
      after();
      return;
    }
    const backdrop = play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: DURATION['dialog-exit'], fill: 'forwards', pseudoElement: BACKDROP });
    anims.current = backdrop ? [box, backdrop] : [box];
    // Nothing in a closing dialog takes input (e.g. a second submit while `after` waits).
    el.setAttribute('inert', '');
    const run = {
      done: () => {
        if (exiting.current !== run) return;
        exiting.current = null;
        after();
        // `after` normally unmounts the dialog (the cleanup clears this timer). If it is still here a little later
        // (not just one frame, which could come before React commits the unmount), show it again.
        keptOpenTimer.current = setTimeout(() => {
          if (el.isConnected && !exiting.current) {
            stopAnims();
            el.removeAttribute('inert');
          }
        }, KEPT_OPEN_MS);
      },
    };
    exiting.current = run;
    box.finished.then(run.done, () => {});
  }, []);

  const dismissNow = (via: DismissVia) => {
    instant.current = true;
    try {
      onDismiss(exit, via);
    } finally {
      instant.current = false;
    }
  };

  const dialogProps = {
    ref: dialogRef,
    onCancel: (e: SyntheticEvent<HTMLDialogElement>) => {
      e.preventDefault();
      // Escape: no animation. During an exit it completes that close now (exactly once).
      if (exiting.current) exiting.current.done();
      else dismissNow('escape');
    },
    onClose: (e: SyntheticEvent<HTMLDialogElement>) => {
      if (e.currentTarget.hasAttribute('open') || closingByUs.current) return;
      if (exiting.current) exiting.current.done();
      else dismissNow('native');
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
      if (fromBackdrop && e.target === e.currentTarget && !exiting.current) onDismiss(exit, 'backdrop');
    },
  };

  /** Ref callback for the element that takes focus when the dialog opens. */
  const focusFirst = (el: HTMLElement | null) => { initialFocus.current = el; };

  return { dialogProps, focusFirst, exit };
}
