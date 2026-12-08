import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../domain/categories';
import { FIXTURE_TYPES, slotsFor } from '../domain/fixtureTypes';
import { createSeed } from '../domain/seed';
import type { Fixture } from '../domain/types';
import { CASE, emptySlotSize, FIXTURE_BOARD, fixtureBounds, HANGING_BOUNDS, MODEL_BOUNDS, ROOM, SHELF, slotLocalX, slotPosition, STAND_BOUNDS, STAND_BOX } from './layout';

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

describe('slotPosition of the stand box (levelZ)', () => {
  const box: Fixture = { id: 'F-B', type: 'stand_box', prefix: 'B', label: 'BOX B', x: 3.5, z: 2.75, rotation: 0 };
  const at = (f: Fixture, level: number, slotIndex: number) =>
    slotPosition(f, { id: `B-${level}-${slotIndex}`, fixtureId: f.id, label: '', level, slotIndex });

  it('rząd 1 jest z przodu, rząd 2 z tyłu; x co 0,25 m; wysokość z levelHeights', () => {
    const [x1, y1, z1] = at(box, 1, 1);
    const [x2, , z2] = at(box, 2, 1);
    const [x4] = at(box, 1, 4);
    expect(y1).toBeCloseTo(FIXTURE_TYPES.stand_box.levelHeights[0]);
    expect(z1).toBeGreaterThan(box.z);
    expect(z2).toBeLessThan(box.z);
    expect(z1 - box.z).toBeCloseTo(-(z2 - box.z));
    expect(x2).toBeCloseTo(x1);
    expect(at(box, 1, 2)[0] - x1).toBeCloseTo(0.25);
    expect(x4 - x1).toBeCloseTo(0.75);
  });

  it('przy rotation 90 przesunięcie rzędów obraca się razem z meblem', () => {
    const rotated: Fixture = { ...box, rotation: 90 };
    const [xf, , zf] = at(rotated, 1, 2);
    const [xb, , zb] = at(rotated, 2, 2);
    // Local +z (front) maps to world +x at 90°, the slot spread along local x maps to world -z.
    expect(xf).toBeGreaterThan(rotated.x);
    expect(xb).toBeLessThan(rotated.x);
    expect(xf - rotated.x).toBeCloseTo(0.12);
    expect(xb - rotated.x).toBeCloseTo(-0.12);
    expect(zf).toBeCloseTo(zb);
    expect(at(rotated, 1, 1)[2] - at(rotated, 1, 4)[2]).toBeCloseTo(0.75);
  });

  it('przy rotation 180 rząd przedni jest po -z, a sloty biegną w -x', () => {
    const rotated: Fixture = { ...box, rotation: 180 };
    const [xf, , zf] = at(rotated, 1, 1);
    const [, , zb] = at(rotated, 2, 1);
    expect(zf - rotated.z).toBeCloseTo(-0.12);
    expect(zb - rotated.z).toBeCloseTo(0.12);
    expect(xf - at(rotated, 1, 4)[0]).toBeCloseTo(0.75);
    expect(at(rotated, 1, 1)[0]).toBeGreaterThan(rotated.x);
  });

  it('przy rotation 270 rząd przedni jest po -x, a sloty biegną w +z', () => {
    const rotated: Fixture = { ...box, rotation: 270 };
    const [xf, , zf] = at(rotated, 1, 1);
    const [xb] = at(rotated, 2, 1);
    expect(xf - rotated.x).toBeCloseTo(-0.12);
    expect(xb - rotated.x).toBeCloseTo(0.12);
    expect(at(rotated, 1, 4)[2] - zf).toBeCloseTo(0.75);
  });
});

describe('slotPosition for every fixture type', () => {
  const cabinet: Fixture = { id: 'F-B', type: 'cabinet', prefix: 'B', label: 'SZAFA B', x: 2, z: 1, rotation: 0 };
  const table: Fixture = { id: 'F-C', type: 'table', prefix: 'C', label: 'STÓŁ C', x: 0.25, z: 0.5, rotation: 0 };
  const cabSlots = slotsFor(cabinet);
  const cabSlot = (id: string) => cabSlots.find((s) => s.id === id)!;

  it('spreads a cabinet’s 2 slots across its width at each of the 4 level heights (rotation 0)', () => {
    expect(slotPosition(cabinet, cabSlot('B-1-1'))).toEqual([expect.closeTo(1.75), expect.closeTo(0.1), expect.closeTo(1)]);
    expect(slotPosition(cabinet, cabSlot('B-2-2'))).toEqual([expect.closeTo(2.25), expect.closeTo(0.55), expect.closeTo(1)]);
    expect(slotPosition(cabinet, cabSlot('B-3-1'))[1]).toBeCloseTo(1.0);
    expect(slotPosition(cabinet, cabSlot('B-4-2'))[1]).toBeCloseTo(1.45);
  });

  it('rotates cabinet slots at 90° (local +x maps to world -z)', () => {
    const rotated: Fixture = { ...cabinet, rotation: 90 };
    expect(slotPosition(rotated, cabSlot('B-1-1'))).toEqual([expect.closeTo(2), expect.closeTo(0.1), expect.closeTo(1.25)]);
    expect(slotPosition(rotated, cabSlot('B-4-2'))).toEqual([expect.closeTo(2), expect.closeTo(1.45), expect.closeTo(0.75)]);
  });

  it('puts all table slots on the table top at y 0.75', () => {
    for (const s of slotsFor(table)) expect(slotPosition(table, s)[1]).toBeCloseTo(0.75);
    expect(slotPosition(table, slotsFor(table)[0])[0]).toBeCloseTo(0.25 - 0.5);
  });

  it('keeps the seed shelf positions (only z moved to the grid, -2.75)', () => {
    expect(slotPosition(fixture, slot('A-1-1'))).toEqual([expect.closeTo(-1 - 2 / 3), expect.closeTo(0.35), expect.closeTo(-2.75)]);
    expect(slotPosition(fixture, slot('A-2-2'))).toEqual([expect.closeTo(-1), expect.closeTo(1.0), expect.closeTo(-2.75)]);
    expect(slotPosition(fixture, slot('A-3-3'))).toEqual([expect.closeTo(-1 + 2 / 3), expect.closeTo(1.65), expect.closeTo(-2.75)]);
  });
});

/** Tightest slot over all fixture types: inner width between side walls, depth, and clear height between levels. */
function tightestSlot() {
  let w = Infinity, d = Infinity, h = Infinity;
  // Hook fixtures (hanger) hold hanging models only; they have no boards to fit between.
  for (const t of Object.values(FIXTURE_TYPES).filter((x) => x.mount === 'shelf')) {
    w = Math.min(w, (t.width - 2 * FIXTURE_BOARD) / t.slotsPerLevel);
    d = Math.min(d, t.depth);
    for (let i = 1; i < t.levelHeights.length; i++) h = Math.min(h, t.levelHeights[i] - t.levelHeights[i - 1] - FIXTURE_BOARD);
    // A top level counts only when something closes it from above (shelf, cabinet); table and case are open (the case's
    // level is its pocket floor, below the rim, with nothing above it).
    const top = t.levelHeights[t.levelHeights.length - 1];
    if (t.type !== 'case' && t.height > top) h = Math.min(h, t.height - top - FIXTURE_BOARD);
  }
  return { w, d, h };
}

describe('MODEL_BOUNDS', () => {
  it('has bounds for every category', () => {
    for (const { value } of CATEGORIES) expect(MODEL_BOUNDS).toHaveProperty(value);
  });

  it('every shelf model fits the tightest slot (cabinet / case) with a margin', () => {
    const { w, d, h } = tightestSlot();
    for (const { value } of CATEGORIES.filter((c) => c.value !== 'light_stand')) {
      const [bw, bh, bd] = (MODEL_BOUNDS as Record<string, readonly number[]>)[value] ?? [Infinity, Infinity, Infinity];
      expect(bw, `${value} width`).toBeLessThanOrEqual(w - 0.02);
      // A case's open lid stands on the back edge: keep a lid's thickness (0.03) clear on both sides of the slot centre.
      expect(bd, `${value} depth`).toBeLessThanOrEqual(d - 2 * 0.03 - 0.02);
      expect(bh, `${value} height`).toBeLessThanOrEqual(h - 0.02);
    }
  });
});

describe('CASE', () => {
  it('pockets sit inside the shell, apart from each other, at the case level, 0.15 m below the rim', () => {
    const t = FIXTURE_TYPES.case;
    const [pw, pd] = CASE.pocket;
    expect(CASE.floor).toBeCloseTo(t.height - 0.15);
    expect(CASE.foamTop).toBeLessThan(t.height);
    expect(pd).toBeLessThanOrEqual(t.depth - 2 * CASE.wall);
    const x1 = slotLocalX({ type: 'case' }, 1), x2 = slotLocalX({ type: 'case' }, 2);
    expect(x2 - pw / 2).toBeGreaterThan(x1 + pw / 2);
    expect(x2 + pw / 2).toBeLessThanOrEqual(t.width / 2 - CASE.wall);
  });

  it('every shelf model fits a pocket with the Highlight margin', () => {
    const [pw, pd] = CASE.pocket;
    for (const { value } of CATEGORIES.filter((c) => c.value !== 'light_stand')) {
      const [bw, , bd] = (MODEL_BOUNDS as Record<string, readonly number[]>)[value];
      expect(bw + 0.04, `${value} width`).toBeLessThanOrEqual(pw + 1e-9);
      expect(bd + 0.04, `${value} depth`).toBeLessThanOrEqual(pd + 1e-9);
    }
  });
});

describe('MODEL_BOUNDS.light_stand', () => {
  it('is about 1 m long and fits between the hanger hooks and inside its depth', () => {
    const b = (MODEL_BOUNDS as Record<string, readonly number[]>).light_stand;
    expect(b).toBeDefined();
    const [w, h, d] = b;
    const hanger = FIXTURE_TYPES.hanger;
    expect(h).toBeGreaterThanOrEqual(0.95);
    expect(h).toBeLessThanOrEqual(1.05);
    expect(w).toBeLessThanOrEqual(hanger.width / hanger.slotsPerLevel - 0.02);
    expect(d).toBeLessThanOrEqual(hanger.depth - 0.02);
    // Hanging from the bar, the feet stay well clear of the floor.
    expect(hanger.levelHeights[0] - h).toBeGreaterThan(0.5);
  });
});

describe('MODEL_BOUNDS.headphones', () => {
  it('fits the cabinet slot (0.47 m wide and deep at most, 0.42 m tall at most)', () => {
    const b = (MODEL_BOUNDS as Record<string, readonly number[]>).headphones;
    expect(b).toBeDefined();
    const [w, h, d] = b;
    expect(w).toBeLessThanOrEqual(0.47);
    expect(d).toBeLessThanOrEqual(0.47);
    expect(h).toBeLessThanOrEqual(0.42);
  });
});

describe('emptySlotSize', () => {
  it('fits the slot of each type', () => {
    for (const t of Object.values(FIXTURE_TYPES)) {
      const [w, h, d] = emptySlotSize(t.type);
      expect(w).toBeCloseTo(t.width / t.slotsPerLevel - 0.08);
      expect(d).toBeCloseTo(t.levelZ ? t.depth / 2 - 0.04 : t.depth - 0.1);
      expect(h).toBeGreaterThan(0);
      // A box compartment's ghost is as tall as a standing tripod, so it shows (and takes clicks) above the walls.
      if (t.mount === 'stand') expect(h).toBe(STAND_BOUNDS.tripod[1]);
      else expect(h).toBeLessThanOrEqual(0.25);
    }
    expect(STAND_BOX.floor + emptySlotSize('stand_box')[1]).toBeGreaterThan(STAND_BOX.backH);
    expect(emptySlotSize('cabinet')).toBe(emptySlotSize('cabinet'));
    expect(emptySlotSize('cabinet')).toEqual([expect.closeTo(0.42), expect.closeTo(0.25), expect.closeTo(0.4)]);
  });
});

describe('fixtureBounds', () => {
  it('uses the type footprint and height; the case adds its upright open lid', () => {
    expect(fixtureBounds('cabinet')).toEqual([1, 2, 0.5]);
    expect(fixtureBounds('table')).toEqual([1.5, 0.75, 1]);
    expect(fixtureBounds('case')).toEqual([1, 0.85, 0.5]);
  });
});

describe('MODEL_BOUNDS.accessory and .cable (shelf models)', () => {
  it('fit the cabinet slot (0.47 m wide and deep at most, 0.42 m tall at most)', () => {
    for (const category of ['accessory', 'cable'] as const) {
      const [w, h, d] = MODEL_BOUNDS[category];
      expect(w, `${category} width`).toBeLessThanOrEqual(0.47);
      expect(d, `${category} depth`).toBeLessThanOrEqual(0.47);
      expect(h, `${category} height`).toBeLessThanOrEqual(0.42);
    }
  });
});

describe('pegboard slots', () => {
  const board: Fixture = { id: 'F-P', type: 'pegboard', prefix: 'P', label: 'TABLICA P', x: 0.6, z: -2.9, rotation: 0 };
  const slots = slotsFor(board);
  const at = (id: string) => slotPosition(board, slots.find((s) => s.id === id)!);

  it('puts the bottom row (level 1) and the top row (level 2) at the level heights', () => {
    for (let i = 1; i <= 4; i++) {
      expect(at(`P-1-${i}`)[1]).toBeCloseTo(FIXTURE_TYPES.pegboard.levelHeights[0]);
      expect(at(`P-2-${i}`)[1]).toBeCloseTo(FIXTURE_TYPES.pegboard.levelHeights[1]);
    }
  });
  it('spaces the pegs 0.3 m apart, centred on the board', () => {
    expect(at('P-1-1')[0]).toBeCloseTo(0.6 - 0.45);
    for (let i = 1; i < 4; i++) expect(at(`P-2-${i + 1}`)[0] - at(`P-2-${i}`)[0]).toBeCloseTo(0.3);
    expect(at('P-1-4')[2]).toBeCloseTo(-2.9);
  });
  it('the top row hangs clear of the bottom row pegs, the bottom row stays above 0.9 m', () => {
    const [low, high] = FIXTURE_TYPES.pegboard.levelHeights;
    for (const [, h] of Object.values(HANGING_BOUNDS.peg)) {
      expect(high - h).toBeGreaterThan(low + 0.03);
      expect(low - h).toBeGreaterThanOrEqual(0.9);
    }
  });
});

describe('stand box compartments (STAND_BOX)', () => {
  const t = FIXTURE_TYPES.stand_box;
  const box: Fixture = { id: 'F-B', type: 'stand_box', prefix: 'B', label: 'BOX B', x: 0, z: 0, rotation: 0 };

  it('compartment floors are the level heights; the front wall is low (~0.5 m), the back one the box height', () => {
    for (const y of t.levelHeights) expect(y).toBeCloseTo(STAND_BOX.floor);
    expect(STAND_BOX.frontH).toBeGreaterThanOrEqual(0.45);
    expect(STAND_BOX.frontH).toBeLessThanOrEqual(0.55);
    expect(STAND_BOX.backH).toBeCloseTo(t.height);
    expect(fixtureBounds('stand_box')).toEqual([1, 0.8, 0.5]);
  });

  it('every standing model stays between the walls and dividers of every compartment (rows kept apart)', () => {
    const { wall, divider } = STAND_BOX;
    for (const s of slotsFor(box)) {
      const x = slotLocalX(box, s.slotIndex);
      const z = t.levelZ![s.level - 1];
      // Compartment faces: x between the dividers (slot pitch) or the side wall, z between the row divider and the wall.
      const pitch = t.width / t.slotsPerLevel;
      const left = Math.max(x - pitch / 2 + divider / 2, -t.width / 2 + wall);
      const right = Math.min(x + pitch / 2 - divider / 2, t.width / 2 - wall);
      const [zMin, zMax] = s.level === 1 ? [divider / 2, t.depth / 2 - wall] : [-t.depth / 2 + wall, -divider / 2];
      for (const [category, [w, , d]] of Object.entries(STAND_BOUNDS)) {
        const at = `${category} in ${s.id}`;
        expect(x - w / 2, at).toBeGreaterThanOrEqual(left);
        expect(x + w / 2, at).toBeLessThanOrEqual(right);
        expect(z - d / 2, at).toBeGreaterThanOrEqual(zMin);
        expect(z + d / 2, at).toBeLessThanOrEqual(zMax);
      }
    }
  });

  it('a front-row tripod shows above the low front wall', () => {
    expect(STAND_BOX.floor + STAND_BOUNDS.tripod[1] - STAND_BOX.frontH).toBeGreaterThan(0.3);
  });
});
