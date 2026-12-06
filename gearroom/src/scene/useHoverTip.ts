import { useCallback, useEffect, useRef, useState } from 'react';
import { DURATION } from '../ui/motion/tokens';
import { prefersReducedMotion } from '../ui/motion/useReducedMotion';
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

/**
 * What to render for a hover tooltip, with its exit: after the pointer leaves, the tooltip stays `leaving` for
 * `--d-tip-exit` (CSS plays the fade). It goes at once when a neighbour takes over (same dispatch, or any hover during
 * the fade), so two tooltips never show together, and under reduced motion.
 */
export function useTipPresence(tip: { instant: boolean } | null, delay: HoverDelay): { instant: boolean; leaving: boolean } | null {
  const [prev, setPrev] = useState(tip);
  const [leaving, setLeaving] = useState<{ instant: boolean } | null>(null);
  if (tip !== prev) {
    setPrev(tip);
    setLeaving(!tip && prev && !delay.handedOff() && !prefersReducedMotion() ? prev : null);
  }

  useEffect(() => {
    if (!leaving) return;
    const drop = () => setLeaving(null);
    const timer = setTimeout(drop, DURATION['tip-exit']);
    const unregister = delay.leave(drop);
    return () => {
      clearTimeout(timer);
      unregister();
    };
  }, [leaving, delay]);

  if (tip) return { instant: tip.instant, leaving: false };
  return leaving ? { instant: leaving.instant, leaving: true } : null;
}
