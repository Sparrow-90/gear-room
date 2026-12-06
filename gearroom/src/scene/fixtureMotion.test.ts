import { describe, expect, it } from 'vitest';
import { DURATION } from '../ui/motion/tokens';
import { GRID } from '../domain/fixtureTypes';
import { DROP_LIFT, DROP_SCALE, dropPose, followOffset, motionActive, snapOffset, type FixtureMotion } from './fixtureMotion';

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
    const snap: FixtureMotion = { snap: { x: 1, z: 1, tx: 0, tz: 0, startedAt: now } };
    expect(motionActive(snap, now + DURATION.snap - 1)).toBe(true);
    expect(motionActive(snap, now + DURATION.snap)).toBe(false);
    expect(motionActive({ follow: [1, 1] }, now + 1e6)).toBe(true);
  });
});

describe('followOffset', () => {
  const shelf = { type: 'shelf' as const, x: 1, z: 0.5, rotation: 0 as const };

  it('drobne odchylenie od kratki podąża 1:1', () => {
    const [x, z] = followOffset([1.2, 0.4], shelf);
    expect(x).toBeCloseTo(0.2);
    expect(z).toBeCloseTo(-0.1);
  });

  it('najwyżej pół kratki od pozycji ze store (nie wisi poza pokojem)', () => {
    expect(followOffset([3, -2], shelf)).toEqual([GRID / 2, -GRID / 2]);
  });

  it('mebel ścienny ślizga się tylko wzdłuż ściany', () => {
    const back = { type: 'hanger' as const, x: 0, z: -3, rotation: 0 as const };
    expect(followOffset([0.1, -1], back)).toEqual([0.1, 0]);
    const left = { type: 'pegboard' as const, x: -4, z: 0, rotation: 90 as const };
    const [x, z] = followOffset([-2, 0.15], left);
    expect(x).toBe(0);
    expect(z).toBeCloseTo(0.15);
  });
});
