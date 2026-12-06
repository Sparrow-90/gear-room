import { describe, expect, it } from 'vitest';
import { DURATION } from '../ui/motion/tokens';
import { DROP_LIFT, DROP_SCALE, dropPose, motionActive, snapOffset, type FixtureMotion } from './fixtureMotion';

describe('dropPose', () => {
  it('start: uniesiony, skala .96, cień skala .6 i niewidoczny', () => {
    const p = dropPose(0);
    expect(p.lift).toBe(DROP_LIFT);
    expect(p.scale).toBe(DROP_SCALE);
    expect(DROP_SCALE).toBe(0.96);
    expect(p.shadowScale).toBeCloseTo(0.6);
    expect(p.shadowOpacity).toBe(0);
  });

  it('koniec: w spoczynku, skala 1, cień znika (spoczynek jak u innych mebli)', () => {
    const p = dropPose(1);
    expect(p.lift).toBe(0);
    expect(p.scale).toBe(1);
    expect(p.shadowScale).toBe(1);
    expect(p.shadowOpacity).toBe(0);
  });

  it('w trakcie: opada, cień widoczny', () => {
    const p = dropPose(0.4);
    expect(p.lift).toBeGreaterThan(-0.05);
    expect(p.lift).toBeLessThan(DROP_LIFT);
    expect(p.shadowOpacity).toBeGreaterThan(0);
  });
});

describe('snapOffset', () => {
  it('od pozycji puszczenia do kratki (sprężyna)', () => {
    expect(snapOffset([0.3, -0.2], 0)).toEqual([0.3, -0.2]);
    expect(snapOffset([0.3, -0.2], 1)).toEqual([0, 0]);
    const [x] = snapOffset([0.3, -0.2], 0.5);
    expect(Math.abs(x)).toBeLessThan(0.3);
  });
});

describe('motionActive', () => {
  const now = 10_000;
  it('spoczynek bez ruchu', () => {
    expect(motionActive({}, now)).toBe(false);
  });
  it('opadanie trwa --d-drop, dociąganie --d-snap, przeciąganie do puszczenia', () => {
    const drop: FixtureMotion = { drop: now };
    expect(motionActive(drop, now + DURATION.drop - 1)).toBe(true);
    expect(motionActive(drop, now + DURATION.drop)).toBe(false);
    const snap: FixtureMotion = { snap: { x: 1, z: 1, startedAt: now } };
    expect(motionActive(snap, now + DURATION.snap - 1)).toBe(true);
    expect(motionActive(snap, now + DURATION.snap)).toBe(false);
    expect(motionActive({ follow: [1, 1] }, now + 1e6)).toBe(true);
  });
});
