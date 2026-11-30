import { describe, expect, it } from 'vitest';
import { createSeed } from '../domain/seed';
import type { Fixture } from '../domain/types';
import { ROOM, SHELF, slotPosition } from './layout';

const seed = createSeed();
const fixture = seed.fixtures[0];
const slot = (id: string) => seed.slots.find((s) => s.id === id)!;

describe('layout constants', () => {
  it('uses metres for room and shelf', () => {
    expect(ROOM).toEqual({ width: 8, depth: 6, wallHeight: 3 });
    expect(SHELF).toEqual({ width: 2, depth: 0.5, height: 2.1, levelHeights: [0.35, 1.0, 1.65] });
  });
});

describe('slotPosition', () => {
  it('places level 1 at its shelf height, slots left to right at rotation 0', () => {
    const [x1, y1, z1] = slotPosition(fixture, slot('A-1-1'));
    const [x3] = slotPosition(fixture, slot('A-1-3'));
    expect(y1).toBeCloseTo(0.35);
    expect(x1).toBeLessThan(x3);
    expect(z1).toBeCloseTo(fixture.z);
  });

  it('centres the middle slot on the fixture and uses level heights', () => {
    const [x, y, z] = slotPosition(fixture, slot('A-3-2'));
    expect(x).toBeCloseTo(fixture.x);
    expect(y).toBeCloseTo(1.65);
    expect(z).toBeCloseTo(fixture.z);
  });

  it('rotates slot offsets around Y with the fixture rotation (degrees)', () => {
    const rotated: Fixture = { ...fixture, rotation: 90 };
    const [x, y, z] = slotPosition(rotated, slot('A-1-1'));
    expect(x).toBeCloseTo(rotated.x);
    expect(y).toBeCloseTo(0.35);
    expect(Math.abs(z - rotated.z)).toBeCloseTo(SHELF.width / 3);
  });

  it('matches three.js rotation.y convention (+90° maps local +x to world -z)', () => {
    const rotated: Fixture = { ...fixture, rotation: 90 };
    const [, , z3] = slotPosition(rotated, slot('A-1-3'));
    expect(z3).toBeCloseTo(rotated.z - SHELF.width / 3);
  });
});
