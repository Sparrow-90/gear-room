import { EASE_OUT, REDUCED_MAX, cubicBezier } from './tokens';
import { prefersReducedMotion } from './useReducedMotion';

export interface PlayOptions {
  /** Duration in ms (use DURATION.*). */
  duration: number;
  easing?: string;
  delay?: number;
  fill?: FillMode;
}

/**
 * The one place for WAAPI animations. Reduced motion keeps only opacity (≤ 200 ms, no delay) and drops
 * animations without opacity. No-op (null) where `el.animate` is missing (jsdom), so tests never wait on time.
 */
export function play(el: Element, frames: Keyframe[], { duration, easing = cubicBezier(EASE_OUT), delay = 0, fill = 'backwards' }: PlayOptions): Animation | null {
  if (typeof el.animate !== 'function') return null;
  if (prefersReducedMotion()) {
    if (!frames.some((f) => 'opacity' in f)) return null;
    const fades = frames.map(({ opacity, offset }) => ({ ...(opacity != null && { opacity }), ...(offset != null && { offset }) }));
    return el.animate(fades, { duration: Math.min(duration, REDUCED_MAX), easing: cubicBezier(EASE_OUT), delay: 0, fill });
  }
  return el.animate(frames, { duration, easing, delay, fill });
}
