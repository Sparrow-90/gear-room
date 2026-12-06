import type { Quarter } from '../domain/viewQuarter';
import { bezierEasing, progress } from '../ui/motion/easing';
import { DURATION, EASE_IN_OUT } from '../ui/motion/tokens';

/**
 * A view turn in progress (radians about the room's vertical axis, accumulated since the rig mounted: quarter q
 * sits at q·90° mod 360°). Timed with performance.now(): R3F's clock doesn't tick while a demand canvas is idle.
 */
export interface Turn {
  from: number;
  goal: number;
  startedAt: number;
  duration: number;
}

const easeInOut = bezierEasing(EASE_IN_OUT);

/**
 * Start a turn by `delta` from the `current` angle. A click during a turn extends it: the new goal is one more step
 * from the previous goal (two quick ⟳ make 180°), and it eases on from wherever the view is now.
 */
export function startTurn(prev: Turn | null, current: number, delta: number, now: number, duration: number = DURATION.rotate): Turn {
  return { from: current, goal: (prev ? prev.goal : current) + delta, startedAt: now, duration };
}

/** Angle at `now` (`--ease-in-out`); exactly the goal once the time is up. */
export function turnAngle(t: Turn, now: number): number {
  const p = progress(t.startedAt, now, t.duration);
  return p >= 1 ? t.goal : t.from + (t.goal - t.from) * easeInOut(p);
}

export const turnDone = (t: Turn, now: number): boolean => progress(t.startedAt, now, t.duration) >= 1;

/** The quarter whose centre view is nearest to `angle`: the walls and labels switch half way through a turn. */
export const nearestQuarter = (angle: number): Quarter => ((((Math.round(angle / (Math.PI / 2)) % 4) + 4) % 4) as Quarter);
