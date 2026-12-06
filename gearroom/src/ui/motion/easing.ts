import { EASE_SPRING, type Bezier } from './tokens';

/** An easing function: progress 0…1 → eased value (both ends exact, input clamped). */
export type Easing = (x: number) => number;

/**
 * CSS `cubic-bezier()` as a function, for motion driven frame by frame (R3F `useFrame`, rAF) where CSS/WAAPI can't
 * reach: Newton steps on x(t) with a bisection fallback, as in the mockup.
 */
export function bezierEasing([x1, y1, x2, y2]: Bezier): Easing {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t: number) => ((ax * t + bx) * t + cx) * t;
  const Y = (t: number) => ((ay * t + by) * t + cy) * t;
  const dX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = X(t) - x;
      if (Math.abs(err) < 1e-7) return Y(t);
      const d = dX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    // Newton stalled (flat x'(t)): bisect, x(t) is monotonic on [0, 1].
    let lo = 0, hi = 1;
    t = x;
    for (let i = 0; i < 40 && hi - lo > 1e-7; i++) {
      if (X(t) < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return Y(t);
  };
}

/** CSS `linear(a, b, …)` with evenly spaced points (no explicit stops) as a piecewise linear function. */
export function linearEasing(css: string): Easing {
  const pts = css.slice(css.indexOf('(') + 1, css.lastIndexOf(')')).split(',').map(Number);
  const n = pts.length - 1;
  return (x) => {
    if (x <= 0) return pts[0];
    if (x >= 1) return pts[n];
    const i = Math.floor(x * n);
    const f = x * n - i;
    return pts[i] + (pts[i + 1] - pts[i]) * f;
  };
}

/** `--ease-spring` (bounce 0.15) for JS, read from the same `linear()` token. */
export const springEasing: Easing = linearEasing(EASE_SPRING);

/** Share of `duration` (ms) elapsed since `startedAt`, clamped to 0…1; a zero duration is done at once. */
export const progress = (startedAt: number, now: number, duration: number): number =>
  duration <= 0 ? 1 : Math.min(1, Math.max(0, (now - startedAt) / duration));
