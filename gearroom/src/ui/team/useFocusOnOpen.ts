import { useEffect, useRef } from 'react';
import { MOBILE_QUERY } from '../../styles/breakpoints';
import { useMediaQuery } from '../useMediaQuery';

/**
 * Focuses the card's heading when the card opens for `key` (a new selection).
 * - Desktop (docked side panel): always, so Enter on a row lands on the card.
 * - Phone: only when focus would otherwise be lost (the control that switched the card went away). When the sheet
 *   itself opens, it focuses its own title and, on close, returns focus to the row; focusing here first (child effects
 *   run before the sheet's) would make the sheet remember this heading instead of the row.
 */
export function useFocusOnOpen<T extends HTMLElement>(key: string) {
  const ref = useRef<T>(null);
  const mobile = useMediaQuery(MOBILE_QUERY);
  const mobileRef = useRef(mobile);
  useEffect(() => { mobileRef.current = mobile; }, [mobile]);
  useEffect(() => {
    const active = document.activeElement;
    const lost = !active || active === document.body;
    if (!mobileRef.current || lost) ref.current?.focus({ preventScroll: true });
  }, [key]);
  return ref;
}
