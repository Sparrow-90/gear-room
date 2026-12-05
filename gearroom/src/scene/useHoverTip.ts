import { useCallback, useEffect, useRef, useState } from 'react';
import type { createHoverDelay } from './tooltipModel';

type HoverDelay = ReturnType<typeof createHoverDelay>;

/**
 * Hover tooltip state for one gear model. The pointer crossing from one mesh of the model to another fires out → over
 * on the model's group in one dispatch, so the hide is deferred by a 0 ms timer that the next `hoverIn` cancels: the
 * tooltip stays and the delay is not restarted. State lives in refs so both handlers of one dispatch see it.
 */
export function useHoverTip(enabled: boolean, delay: HoverDelay) {
  const [tip, setTip] = useState<{ instant: boolean } | null>(null);
  const showTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const shown = useRef(false);

  const hoverIn = useCallback(() => {
    if (hideTimer.current !== undefined) {
      // Still on the same model: keep whatever is shown or pending.
      clearTimeout(hideTimer.current);
      hideTimer.current = undefined;
      return;
    }
    if (!enabled || showTimer.current !== undefined || shown.current) return;
    const ms = delay.open();
    showTimer.current = setTimeout(() => {
      showTimer.current = undefined;
      shown.current = true;
      setTip({ instant: ms === 0 });
    }, ms);
  }, [enabled, delay]);

  const hoverOut = useCallback(() => {
    // Mark the delay warm now, so a neighbour hovered in this same dispatch opens at once.
    if (shown.current) delay.close();
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      hideTimer.current = undefined;
      clearTimeout(showTimer.current);
      showTimer.current = undefined;
      shown.current = false;
      setTip(null);
    }, 0);
  }, [delay]);

  // Asset moved, checked out or scene left while hovered: no state update after unmount.
  useEffect(() => () => {
    clearTimeout(showTimer.current);
    clearTimeout(hideTimer.current);
  }, []);

  return { tip, hoverIn, hoverOut };
}
