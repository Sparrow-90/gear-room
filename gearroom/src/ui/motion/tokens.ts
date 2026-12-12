/**
 * Motion tokens for JS (WAAPI, Motion, R3F). Mirrors src/styles/motion.css 1:1 — tokens.test.ts checks both.
 * Easing arrays plug straight into Motion (`ease: EASE_OUT`); use `cubicBezier()` for WAAPI / CSS strings.
 */
export type Bezier = readonly [number, number, number, number];

/** Entering (`--ease-out`). */
export const EASE_OUT: Bezier = [0.23, 1, 0.32, 1];
/** Moving on screen (`--ease-in-out`). */
export const EASE_IN_OUT: Bezier = [0.77, 0, 0.175, 1];
/** Spring with bounce 0.15 as a CSS `linear()` easing (`--ease-spring`). */
export const EASE_SPRING =
  'linear(0, 0.0333, 0.1137, 0.2184, 0.3318, 0.4436, 0.5475, 0.64, 0.7198, 0.7867, 0.8415, 0.8853, 0.9197, 0.946, 0.9657, 0.9801, 0.9902, 0.9972, 1.0017, 1.0043, 1.0057, 1.0063, 1.0062, 1.0058, 1.0052, 1.0044, 1.0037, 1.0031, 1.0025, 1.0019, 1.0015, 1.0011, 1)';

/** Durations in ms; key `x` ↔ CSS `--d-x`. */
export const DURATION = {
  press: 140,
  tip: 150,
  'tip-exit': 100,
  dialog: 240,
  'dialog-exit': 160,
  panel: 280,
  'panel-exit': 120,
  tile: 360,
  status: 160,
  'status-exit': 110,
  list: 260,
  flash: 1600,
  tab: 260,
  fade: 200,
  toast: 220,
  'toast-exit': 150,
  'fade-exit': 100,
  rotate: 450,
  drop: 520,
  snap: 420,
} as const;

/** Gaps (ms) between consecutive build tiles (`--stagger`): irregular on purpose. */
export const STAGGER = [70, 85, 60, 80, 65, 75] as const;

/** Starting tilt (deg) of each build tile; it straightens as the tile lands. */
export const TILE_ROT = [-1.6, 1.3, -0.9, 1.8, -1.3, 1.0, -1.5] as const;

/** Upper bound for any reduced-motion fade (ms). */
export const REDUCED_MAX = 200;

/** `[0.23, 1, 0.32, 1]` → `cubic-bezier(0.23, 1, 0.32, 1)`. */
export const cubicBezier = (b: Bezier) => `cubic-bezier(${b.join(', ')})`;

/** Cumulative start delays for `n` items from STAGGER (the last gap repeats past its end). */
export function staggerDelays(n: number): number[] {
  const out: number[] = [];
  for (let i = 0, t = 0; i < n; i++) {
    out.push(t);
    t += STAGGER[Math.min(i, STAGGER.length - 1)];
  }
  return out;
}
