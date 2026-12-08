import { describe, expect, it } from 'vitest';
import { fixtureShapeValid, saveLayout, validateLayout } from './layout';
import { onGrid } from './fixtureTypes';
import { createShelfSeed as createSeed } from './seed';
import { nextWall, snapToWall, wallSpot } from './wall';
import type { Fixture, FixtureType, OpContext } from './types';

const ctx: OpContext = { actorId: 'u-admin', now: '2026-01-01T10:00:00.000Z', operationId: 'op-1', newId: () => 'id' };
const WALLS = [0, 90, 180, 270] as const;
const TYPES: FixtureType[] = ['hanger', 'pegboard'];
const mk = (type: FixtureType, p: { x: number; z: number; rotation: 0 | 90 | 180 | 270 }): Fixture => ({
  id: 'F-W', type, prefix: 'W', label: 'ŚCIENNY W', ...p,
});

describe('onGrid', () => {
  it('min edge on the grid → true (hanger on the back wall, along x: 0.5..2)', () => {
    expect(onGrid({ type: 'hanger', rotation: 0, x: 1.25, z: -2.85 })).toBe(true);
  });
  it('max edge on the grid → true (hanger on the front wall, z max = 3; right wall, x max = 4)', () => {
    expect(onGrid({ type: 'hanger', rotation: 180, x: 1.25, z: 2.85 })).toBe(true);
    expect(onGrid({ type: 'hanger', rotation: 270, x: 3.85, z: 0.25 })).toBe(true);
    expect(onGrid({ type: 'pegboard', rotation: 270, x: 3.9, z: 0.1 })).toBe(true);
  });
  it('neither edge on an axis → false', () => {
    expect(onGrid({ type: 'shelf', rotation: 0, x: -0.9, z: -2.75 })).toBe(false);
    expect(onGrid({ type: 'hanger', rotation: 180, x: 1.25, z: 2.75 })).toBe(false);
    expect(onGrid({ type: 'hanger', rotation: 270, x: 3.75, z: 0.25 })).toBe(false);
  });
  it('each axis is checked separately', () => {
    expect(onGrid({ type: 'hanger', rotation: 180, x: 1.3, z: 2.85 })).toBe(false);
  });
});

describe('placements on all four walls are valid', () => {
  const s = createSeed();
  for (const type of TYPES) {
    it(`${type}: snapToWall / nextWall → fixtureShapeValid and no layout issues`, () => {
      for (let x = -5; x <= 5; x += 0.37) {
        for (let z = -4; z <= 4; z += 0.37) {
          const p = snapToWall(type, x, z);
          const f = mk(type, p);
          expect(fixtureShapeValid(f)).toBe(true);
          expect(validateLayout([...s.fixtures, f], s).filter((i) => i.code !== 'OVERLAP')).toEqual([]);
          const n = mk(type, nextWall(f));
          expect(fixtureShapeValid(n)).toBe(true);
          expect(validateLayout([...s.fixtures, n], s).filter((i) => i.code !== 'OVERLAP')).toEqual([]);
        }
      }
    });
    it(`${type}: wallSpot on each wall → saveLayout ok`, () => {
      for (const wall of WALLS) {
        const p = wallSpot(s.fixtures, type, [wall]);
        expect(p?.rotation).toBe(wall);
        const f = mk(type, p!);
        expect(fixtureShapeValid(f)).toBe(true);
        expect(saveLayout(s, [...s.fixtures, f], s.layoutVersion, ctx).ok).toBe(true);
      }
    });
  }
});
