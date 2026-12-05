import { describe, expect, it } from 'vitest';
import { CATEGORIES } from './categories';
import { slotsFor } from './fixtureTypes';
import { CATEGORY_MOUNTS, onWall, slotAccepts, slotMount } from './mounts';
import { createSeed } from './seed';
import type { Fixture, GearState } from './types';

/** Seed + a hanger F-H on the back wall (x 0.5..2, z -3..-2.7). */
function withHanger(s: GearState = createSeed()): GearState {
  const hanger: Fixture = { id: 'F-H', type: 'hanger', prefix: 'H', label: 'WIESZAK H', x: 1.25, z: -2.85, rotation: 0 };
  return { ...s, fixtures: [...s.fixtures, hanger], slots: [...s.slots, ...slotsFor(hanger)], nextFixturePrefix: 'I' };
}

const hanger = (over: Partial<Fixture> = {}): Fixture => ({
  id: 'F-H', type: 'hanger', prefix: 'H', label: 'WIESZAK H', x: 1.25, z: -2.85, rotation: 0, ...over,
});

describe('CATEGORY_MOUNTS', () => {
  it('statyw oświetleniowy na haczyku, słuchawki i kabel na półce albo kołku, reszta na półce', () => {
    for (const { value } of CATEGORIES) {
      const expected = value === 'light_stand' ? ['hook'] : value === 'headphones' || value === 'cable' ? ['shelf', 'peg'] : ['shelf'];
      expect(CATEGORY_MOUNTS[value]).toEqual(expected);
    }
  });
});

describe('slotMount / slotAccepts', () => {
  it('rodzaj slotu wynika z typu mebla; nieznany slot → undefined', () => {
    const s = withHanger();
    expect(slotMount(s, 'A-1-1')).toBe('shelf');
    expect(slotMount(s, 'H-1-1')).toBe('hook');
    expect(slotMount(s, 'Z-9-9')).toBeUndefined();
  });

  it('statyw na haczyku tak, na półce nie; kamera odwrotnie', () => {
    const s = withHanger();
    expect(slotAccepts(s, 'H-1-1', 'light_stand')).toBe(true);
    expect(slotAccepts(s, 'A-1-1', 'light_stand')).toBe(false);
    expect(slotAccepts(s, 'A-1-1', 'camera')).toBe(true);
    expect(slotAccepts(s, 'H-1-1', 'camera')).toBe(false);
  });

  it('tablica: słuchawki i kabel tak; statyw, kamera, akcesorium nie; wieszak nie przyjmuje słuchawek', () => {
    const peg: Fixture = { id: 'F-P', type: 'pegboard', prefix: 'P', label: 'Tablica P', x: 0.6, z: -2.9, rotation: 0 };
    const s0 = withHanger();
    const s = { ...s0, fixtures: [...s0.fixtures, peg], slots: [...s0.slots, ...slotsFor(peg)] };
    expect(slotMount(s, 'P-2-4')).toBe('peg');
    expect(slotAccepts(s, 'P-1-1', 'headphones')).toBe(true);
    expect(slotAccepts(s, 'P-2-4', 'cable')).toBe(true);
    expect(slotAccepts(s, 'P-1-1', 'light_stand')).toBe(false);
    expect(slotAccepts(s, 'P-1-1', 'camera')).toBe(false);
    expect(slotAccepts(s, 'P-1-1', 'accessory')).toBe(false);
    expect(slotAccepts(s, 'H-1-1', 'headphones')).toBe(false);
    expect(slotAccepts(s, 'H-1-1', 'cable')).toBe(false);
    expect(slotAccepts(s, 'A-1-1', 'headphones')).toBe(true);
    expect(slotAccepts(s, 'A-1-1', 'cable')).toBe(true);
  });

  it('nieznany slot nie przyjmuje niczego', () => {
    expect(slotAccepts(withHanger(), 'Z-9-9', 'camera')).toBe(false);
  });
});

describe('onWall — tablica', () => {
  const peg = (over: Partial<Fixture> = {}): Fixture => ({ id: 'F-P', type: 'pegboard', prefix: 'P', label: 'Tablica P', x: 0.6, z: -2.9, rotation: 0, ...over });
  it('tyłem do tylnej albo lewej ściany tak; w pokoju nie', () => {
    expect(onWall(peg())).toBe(true);
    expect(onWall(peg({ rotation: 90, x: -3.9, z: 0.6 }))).toBe(true);
    expect(onWall(peg({ z: 0.1 }))).toBe(false);
    expect(onWall(peg({ rotation: 180 }))).toBe(false);
  });
});

describe('onWall', () => {
  it('wieszak tyłem do tylnej ściany (rotation 0) albo lewej (rotation 90)', () => {
    expect(onWall(hanger())).toBe(true);
    expect(onWall(hanger({ rotation: 90, x: -3.85, z: 0.25 }))).toBe(true);
  });

  it('wieszak na środku, przy złej rotacji albo przy innej ścianie → false', () => {
    expect(onWall(hanger({ z: 0.15 }))).toBe(false);
    expect(onWall(hanger({ rotation: 180 }))).toBe(false);
    expect(onWall(hanger({ rotation: 270, x: -3.85, z: 0.25 }))).toBe(false);
    // rotation 90 at the back wall: its back faces -x, not the wall.
    expect(onWall(hanger({ rotation: 90, x: 0.15, z: -2.25 }))).toBe(false);
    // rotation 0 against the left wall only.
    expect(onWall(hanger({ x: -3.25, z: 0.15 }))).toBe(false);
  });

  it('inne typy zawsze true', () => {
    expect(onWall({ id: 'F-B', type: 'cabinet', prefix: 'B', label: 'B', x: 0.5, z: 0.25, rotation: 180 })).toBe(true);
  });
});
