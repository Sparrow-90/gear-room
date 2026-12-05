import { describe, expect, it } from 'vitest';
import { validateLayout } from './layout';
import { onWall } from './mounts';
import { createSeed } from './seed';
import type { Fixture } from './types';
import { otherWall, snapToWall, wallSpot } from './wall';

const hanger = (over: Partial<Fixture> = {}): Fixture => ({
  id: 'F-H', type: 'hanger', prefix: 'H', label: 'WIESZAK H', x: 1.25, z: -2.85, rotation: 0, ...over,
});

/** Layout problems of the seed plus one hanger at `p`, other than OVERLAP (the seed shelf may be in the way). */
const issuesAt = (p: { x: number; z: number; rotation: 0 | 90 }) => {
  const s = createSeed();
  return validateLayout([...s.fixtures, hanger(p)], s).filter((i) => i.code !== 'OVERLAP');
};

describe('snapToWall', () => {
  it('gdziekolwiek w pokoju i poza nim → na ścianie, w pokoju, na siatce', () => {
    for (let x = -5; x <= 5; x += 0.37) {
      for (let z = -4; z <= 4; z += 0.37) {
        const p = snapToWall(x, z);
        expect(onWall(hanger(p))).toBe(true);
        expect(issuesAt(p)).toEqual([]);
        // Along the wall the 1.5 m bar's centre sits at n·0.5 + 0.25.
        const along = p.rotation === 0 ? p.x : p.z;
        expect(Math.abs(((along - 0.25) / 0.5) % 1)).toBeCloseTo(0);
      }
    }
  });

  it('bliżej tylnej ściany → tylna (obrót 0), x wg siatki', () => {
    const p = snapToWall(0.9, -2);
    expect(p.rotation).toBe(0);
    expect(p.x).toBeCloseTo(0.75);
    expect(p.z).toBeCloseTo(-2.85);
  });

  it('bliżej lewej ściany → lewa (obrót 90), z wg siatki', () => {
    const p = snapToWall(-3.5, 0.6);
    expect(p.rotation).toBe(90);
    expect(p.x).toBeCloseTo(-3.85);
    expect(p.z).toBeCloseTo(0.75);
  });

  it('w rogu — jedna ściana (tylna), wieszak cały w pokoju', () => {
    const p = snapToWall(-4, -3);
    expect(p.rotation).toBe(0);
    expect(p.x).toBeCloseTo(-3.25);
    expect(p.z).toBeCloseTo(-2.85);
    expect(snapToWall(-4.5, -3.5)).toEqual(p);
  });

  it('daleko wzdłuż ściany — przy końcu ściany, nie poza pokojem', () => {
    expect(snapToWall(9, -2.9).x).toBeCloseTo(3.25);
    expect(snapToWall(-3.9, 9).z).toBeCloseTo(2.25);
  });
});

describe('otherWall', () => {
  it('z tylnej ściany → lewa ściana przy narożniku', () => {
    const p = otherWall(hanger({ x: 2.25, z: -2.85, rotation: 0 }));
    expect(p.rotation).toBe(90);
    expect(p.x).toBeCloseTo(-3.85);
    expect(p.z).toBeCloseTo(-2.25);
    expect(onWall(hanger(p))).toBe(true);
  });

  it('z lewej ściany → tylna ściana przy narożniku', () => {
    const p = otherWall(hanger({ x: -3.85, z: 1.25, rotation: 90 }));
    expect(p.rotation).toBe(0);
    expect(p.x).toBeCloseTo(-3.25);
    expect(p.z).toBeCloseTo(-2.85);
    expect(onWall(hanger(p))).toBe(true);
  });
});

describe('wallSpot', () => {
  it('pierwsze wolne miejsce na tylnej ścianie od lewej', () => {
    // Seed shelf F-A covers x -2..0 at the back wall; the corner left of it is free.
    const p = wallSpot(createSeed().fixtures)!;
    expect(p.rotation).toBe(0);
    expect(p.x).toBeCloseTo(-3.25);
    expect(p.z).toBeCloseTo(-2.85);
  });

  it('pomija zajęte miejsca; po zapełnieniu tylnej ściany → lewa od tyłu', () => {
    const draft: Fixture[] = [...createSeed().fixtures];
    const placed: { x: number; z: number; rotation: 0 | 90 }[] = [];
    for (let n = 0; n < 20; n++) {
      const p = wallSpot(draft);
      if (!p) break;
      placed.push(p);
      draft.push(hanger({ id: `F-${n}`, prefix: `H${n}`, label: `W${n}`, ...p }));
    }
    // Back wall: -4..-2.5, then 0..1.5, 1.5..3 (from x = 0, right of the shelf); 3..4 is too short.
    expect(placed.filter((p) => p.rotation === 0).map((p) => p.x)).toEqual([-3.25, 0.75, 2.25]);
    // Left wall from the back: z -2.7.. is blocked by the corner hanger (x -4..-2.5, z -3..-2.7), so z starts at -2.7
    // rounded up to the grid: -2.5..-1, -1..0.5, 0.5..2.
    expect(placed.filter((p) => p.rotation === 90).map((p) => p.z)).toEqual([-1.75, -0.25, 1.25]);
    expect(placed).toHaveLength(6);
    expect(wallSpot(draft)).toBeNull();
    const s = createSeed();
    expect(validateLayout(draft, s)).toEqual([]);
  });
});
