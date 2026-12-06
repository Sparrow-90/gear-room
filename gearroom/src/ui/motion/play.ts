import { EASE_OUT, REDUCED_MAX, cubicBezier } from './tokens';
import { prefersReducedMotion } from './useReducedMotion';

export interface PlayOptions {
  /** Duration in ms (use DURATION.*). */
  duration: number;
  easing?: string;
  delay?: number;
  fill?: FillMode;
  /** e.g. '::backdrop' for a modal dialog's backdrop. */
  pseudoElement?: string;
}

/**
 * The one place for WAAPI animations. Reduced motion keeps only opacity (≤ 200 ms, no delay) and drops
 * animations without opacity. No-op (null) where `el.animate` is missing (jsdom), so tests never wait on time,
 * and for a `pseudoElement` the engine does not support (e.g. `::backdrop`): callers then skip that animation.
 */
export function play(el: Element, frames: Keyframe[], { duration, easing = cubicBezier(EASE_OUT), delay = 0, fill = 'backwards', pseudoElement }: PlayOptions): Animation | null {
  if (typeof el.animate !== 'function') return null;
  if (prefersReducedMotion()) {
    if (!frames.some((f) => 'opacity' in f)) return null;
    const fades = frames.map(({ opacity, offset }) => ({ ...(opacity != null && { opacity }), ...(offset != null && { offset }) }));
    return animate(el, fades, { duration: Math.min(duration, REDUCED_MAX), easing: cubicBezier(EASE_OUT), delay: 0, fill, pseudoElement });
  }
  return animate(el, frames, { duration, easing, delay, fill, pseudoElement });
}

function animate(el: Element, frames: Keyframe[], options: KeyframeAnimationOptions): Animation | null {
  if (!options.pseudoElement) return el.animate(frames, options);
  try {
    return el.animate(frames, options);
  } catch {
    return null;
  }
}
