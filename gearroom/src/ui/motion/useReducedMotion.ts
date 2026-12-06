import { useMediaQuery } from '../useMediaQuery';

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** Live `prefers-reduced-motion: reduce`; false without matchMedia (jsdom, SSR). */
export function useReducedMotion(): boolean {
  return useMediaQuery(REDUCED_MOTION_QUERY);
}

/** One-off read for imperative code (effects, event handlers). */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && (window.matchMedia?.(REDUCED_MOTION_QUERY)?.matches ?? false);
}
