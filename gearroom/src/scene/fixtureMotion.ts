import { bezierEasing, progress, springEasing } from '../ui/motion/easing';
import { DURATION, EASE_OUT } from '../ui/motion/tokens';

/** Height (m) a newly added fixture drops in from, and its starting scale (never from 0). */
export const DROP_LIFT = 1.2;
export const DROP_SCALE = 0.96;
/** Peak opacity of the soft floor shadow that signals the landing. */
export const DROP_SHADOW = 0.28;

/**
 * Per-fixture motion in build mode, kept outside React (refs, read in useFrame). Times are performance.now().
 * - `drop`: start of the drop-in of a newly added fixture.
 * - `follow`: raw pointer position (x, z) while dragged; the fixture follows it 1:1 while the store holds the snapped one.
 * - `snap`: released position (x, z) easing to the snapped one.
 */
export interface FixtureMotion {
  drop?: number;
  follow?: [number, number];
  snap?: { x: number; z: number; startedAt: number };
}

const easeOut = bezierEasing(EASE_OUT);

/** Pose of a dropping fixture at progress `p`: lift and scale on `--ease-spring`, shadow grows (ease-out) and fades as it lands. */
export function dropPose(p: number) {
  const k = springEasing(p);
  return {
    lift: p >= 1 ? 0 : DROP_LIFT * (1 - k),
    scale: p >= 1 ? 1 : DROP_SCALE + (1 - DROP_SCALE) * k,
    shadowScale: 0.6 + 0.4 * easeOut(p),
    shadowOpacity: p >= 1 ? 0 : DROP_SHADOW * Math.sin(Math.PI * p),
  };
}

/** Remaining offset (x, z) from the snapped position at progress `p` of a snap that started `from` it. */
export function snapOffset([x, z]: readonly [number, number], p: number): [number, number] {
  if (p >= 1) return [0, 0];
  const k = 1 - springEasing(p);
  return [x * k, z * k];
}

/** Whether the fixture still needs frames at `now`. */
export function motionActive(m: FixtureMotion, now: number): boolean {
  return (
    m.follow !== undefined
    || (m.drop !== undefined && progress(m.drop, now, DURATION.drop) < 1)
    || (m.snap !== undefined && progress(m.snap.startedAt, now, DURATION.snap) < 1)
  );
}
