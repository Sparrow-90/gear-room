import { useEffect, useRef, type FocusEvent, type KeyboardEvent } from 'react';
import { MOBILE_QUERY } from '../../styles/breakpoints';
import { useMediaQuery } from '../useMediaQuery';
import { dismissToast, holdToasts, releaseToasts, useToastStore } from './toastStore';
import './Toaster.css';

/** How often the live region checks that no modal dialog is open (its backdrop makes the page inert). */
const ANNOUNCE_POLL_MS = 100;
/** After this many checks (3 s) it stops polling and waits for the open dialog's `close` event instead. */
const ANNOUNCE_MAX_TRIES = 30;
/**
 * The newest announcement already written (module level: it outlives a remount of the Toaster, e.g. by an error
 * boundary or an App branch switch, which must not read the last toast out again).
 */
let lastAnnounced = 0;
/** Gap between a toast and the phone sheet / peek bar under it. */
const PHONE_GAP = 8;

/**
 * Toasts after a successful action (mockup 2026-12-09 premium, „Fala 4”). Desktop: bottom-left of the main column;
 * phone: above the bottom sheet or the „Stan magazynu” bar. Mounted once in the app shell.
 *
 * Screen readers get one polite live region, present from the start, with the plain sentence; it is written once no
 * modal dialog is open (a toast usually comes from a dialog closing, and the page is inert until it does). The visible
 * stack is not live, so „Zamknij” is not read out with every toast, and a toast never takes focus.
 */
export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  const announce = useToastStore((s) => s.announce);
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const stackRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef<HTMLDivElement>(null);

  // Clear, then write: the same sentence twice in a row is announced twice. Written straight into the DOM (the live
  // region is the external system here; a state round-trip would only add renders).
  useEffect(() => {
    const region = liveRef.current;
    if (!announce || !region || announce.n <= lastAnnounced) return;
    region.textContent = '';
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let waitingOn: HTMLDialogElement | null = null;
    const write = () => {
      waitingOn = null;
      const open = document.querySelector<HTMLDialogElement>('dialog[open]');
      if (open) {
        // Never into an inert page: poll a little, then wait for that dialog to close.
        if (++tries < ANNOUNCE_MAX_TRIES) timer = setTimeout(write, ANNOUNCE_POLL_MS);
        else {
          waitingOn = open;
          open.addEventListener('close', write, { once: true });
        }
        return;
      }
      lastAnnounced = Math.max(lastAnnounced, announce.n);
      region.textContent = announce.text;
    };
    timer = setTimeout(write, ANNOUNCE_POLL_MS);
    return () => {
      clearTimeout(timer);
      (waitingOn as HTMLDialogElement | null)?.removeEventListener('close', write);
    };
  }, [announce]);

  useEffect(() => {
    const onVisibility = () => (document.visibilityState === 'hidden' ? holdToasts('hidden') : releaseToasts('hidden'));
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      releaseToasts('hidden');
    };
  }, []);

  // A removed toast under the pointer or with focus fires no leave / blur: the next move over the stack holds again.
  const count = toasts.length;
  const prevCount = useRef(count);
  useEffect(() => {
    const fewer = count < prevCount.current;
    prevCount.current = count;
    if (!fewer) return;
    releaseToasts('hover');
    if (!stackRef.current?.contains(document.activeElement)) releaseToasts('focus');
  }, [count]);
  useEffect(() => () => {
    releaseToasts('hover');
    releaseToasts('focus');
  }, []);

  // Phone: sit just above whatever is pinned to the bottom edge (the sheet, expanded or not, or the peek bar).
  useEffect(() => {
    const stack = stackRef.current;
    if (!isMobile || !stack || count === 0) return;
    let frame = 0;
    let last = -1;
    const place = () => {
      const pinned = [...document.querySelectorAll<HTMLElement>('.bottom-sheet, .stock-peek:not([hidden])')];
      const top = Math.min(window.innerHeight, ...pinned.map((el) => el.getBoundingClientRect().top));
      const bottom = Math.max(0, Math.round(window.innerHeight - top));
      if (bottom !== last) {
        last = bottom;
        stack.style.setProperty('--toaster-pinned', `${bottom}px`);
      }
      frame = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [isMobile, count]);

  // Where focus came from when it entered the stack: closing the last toast returns it there.
  const returnTo = useRef<HTMLElement | null>(null);
  const onFocus = (e: FocusEvent) => {
    holdToasts('focus');
    const from = e.relatedTarget;
    if (from instanceof HTMLElement && !stackRef.current?.contains(from)) returnTo.current = from;
  };
  const onBlur = (e: FocusEvent) => {
    if (!stackRef.current?.contains(e.relatedTarget as Node | null)) releaseToasts('focus');
  };
  /** Closes a toast; if it held focus, focus moves to the next toast's close (else the previous), else back out. */
  const close = (id: number) => {
    const stack = stackRef.current;
    const hadFocus = !!stack && stack.contains(document.activeElement);
    const staying = useToastStore.getState().toasts.filter((t) => !t.leaving);
    const at = staying.findIndex((t) => t.id === id);
    dismissToast(id);
    if (!hadFocus || !stack) return;
    const neighbour = staying[at + 1] ?? staying[at - 1];
    const next = neighbour && stack.querySelector<HTMLElement>(`[data-toast-id="${neighbour.id}"] .toast__close`);
    if (next) {
      next.focus({ preventScroll: true });
      return;
    }
    const back = returnTo.current;
    returnTo.current = null;
    if (back?.isConnected) {
      back.focus({ preventScroll: true });
      return;
    }
    const main = document.querySelector<HTMLElement>('.app-shell__main');
    if (main) {
      if (!main.hasAttribute('tabindex')) main.tabIndex = -1;
      main.focus({ preventScroll: true });
    }
  };
  const onKeyDown = (e: KeyboardEvent, id: number) => {
    if (e.key !== 'Escape') return;
    // The sheet closes on a document-level Escape unless it was handled here.
    e.preventDefault();
    close(id);
  };

  return (
    <>
      <div
        ref={stackRef}
        className="toaster"
        style={isMobile ? { bottom: `calc(max(var(--toaster-pinned, 0px), env(safe-area-inset-bottom, 0px)) + ${PHONE_GAP}px)` } : undefined}
        data-phone={isMobile || undefined}
        onPointerEnter={() => holdToasts('hover')}
        onPointerMove={() => holdToasts('hover')}
        onPointerLeave={() => releaseToasts('hover')}
        onFocus={onFocus}
        onBlur={onBlur}
      >
        {toasts.map((t) => (
          <div key={t.id} className="toast" data-toast-id={t.id} data-tone={t.tone} data-leaving={t.leaving || undefined} onKeyDown={(e) => onKeyDown(e, t.id)}>
            <span className="toast__text">
              {t.text}
              {t.strong && <b>{t.strong}</b>}
              {t.after}
            </span>
            <button type="button" className="toast__close" aria-label="Zamknij" onClick={() => close(t.id)}>
              <span aria-hidden="true">×</span>
            </button>
          </div>
        ))}
      </div>
      <div ref={liveRef} className="visually-hidden" aria-live="polite" aria-atomic="true" />
    </>
  );
}
