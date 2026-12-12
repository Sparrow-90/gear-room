import { useEffect, useRef, type FocusEvent, type KeyboardEvent } from 'react';
import { MOBILE_QUERY } from '../../styles/breakpoints';
import { useMediaQuery } from '../useMediaQuery';
import { dismissToast, holdToasts, releaseToasts, useToastStore } from './toastStore';
import './Toaster.css';

/** How often the live region checks that no modal dialog is open (its backdrop makes the page inert). */
const ANNOUNCE_POLL_MS = 100;
const ANNOUNCE_MAX_TRIES = 30;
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
    if (!announce || !region) return;
    region.textContent = '';
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const write = () => {
      if (document.querySelector('dialog[open]') && ++tries < ANNOUNCE_MAX_TRIES) {
        timer = setTimeout(write, ANNOUNCE_POLL_MS);
        return;
      }
      region.textContent = announce.text;
    };
    timer = setTimeout(write, ANNOUNCE_POLL_MS);
    return () => clearTimeout(timer);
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

  const onBlur = (e: FocusEvent) => {
    if (!stackRef.current?.contains(e.relatedTarget as Node | null)) releaseToasts('focus');
  };
  const onKeyDown = (e: KeyboardEvent, id: number) => {
    if (e.key !== 'Escape') return;
    // The sheet closes on a document-level Escape unless it was handled here.
    e.preventDefault();
    dismissToast(id);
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
        onFocus={() => holdToasts('focus')}
        onBlur={onBlur}
      >
        {toasts.map((t) => (
          <div key={t.id} className="toast" data-tone={t.tone} data-leaving={t.leaving || undefined} onKeyDown={(e) => onKeyDown(e, t.id)}>
            <span className="toast__text">
              {t.text}
              {t.strong && <b>{t.strong}</b>}
              {t.after}
            </span>
            <button type="button" className="toast__close" aria-label="Zamknij" onClick={() => dismissToast(t.id)}>
              <span aria-hidden="true">×</span>
            </button>
          </div>
        ))}
      </div>
      <div ref={liveRef} className="visually-hidden" aria-live="polite" aria-atomic="true" />
    </>
  );
}
