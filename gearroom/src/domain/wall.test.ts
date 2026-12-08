import { describe, expect, it } from 'vitest';
import { validateLayout } from './layout';
import { footprint, snapCenter } from './fixtureTypes';
import { onWall } from './mounts';
import { createShelfSeed as createSeed } from './seed';
import type { Fixture } from './types';
import { faceRoom, nextWall, snapToWall, wallSpot } from './wall';

const hanger = (over: Partial<Fixture> = {}): Fixture => ({
  id: 'F-H', type: 'hanger', prefix: 'H', label: 'WIESZAK H', x: 1.25, z: -2.85, rotation: 0, ...over,
});

/** Layout problems of the seed plus one hanger at `p`, other than OVERLAP (the seed shelf may be in the way). */
const issuesAt = (p: { x: number; z: number; rotation: 0 | 90 | 180 | 270 }) => {
  const s = createSeed();
  return validateLayout([...s.fixtures, hanger(p)], s).filter((i) => i.code !== 'OVERLAP');
};

describe('snapToWall', () => {
  it('gdziekolwiek w pokoju i poza nim → na ścianie, w pokoju, na siatce', () => {
    for (let x = -5; x <= 5; x += 0.37) {
      for (let z = -4; z <= 4; z += 0.37) {
        const p = snapToWall('hanger', x, z);
        expect(onWall(hanger(p))).toBe(true);
        expect(issuesAt(p)).toEqual([]);
        // Along the wall the 1.5 m bar's centre sits at n·0.5 + 0.25.
        const along = p.rotation % 180 === 0 ? p.x : p.z;
        expect(Math.abs(((along - 0.25) / 0.5) % 1)).toBeCloseTo(0);
      }
    }
  });

  it('bliżej tylnej ściany → tylna (obrót 0), x wg siatki', () => {
    const p = snapToWall('hanger', 0.9, -2);
    expect(p.rotation).toBe(0);
    expect(p.x).toBeCloseTo(0.75);
    expect(p.z).toBeCloseTo(-2.85);
  });

  it('bliżej lewej ściany → lewa (obrót 90), z wg siatki', () => {
    const p = snapToWall('hanger', -3.5, 0.6);
    expect(p.rotation).toBe(90);
    expect(p.x).toBeCloseTo(-3.85);
    expect(p.z).toBeCloseTo(0.75);
  });

  it('bliżej przedniej ściany → przednia (obrót 180), x wg siatki', () => {
    const p = snapToWall('hanger', 0.9, 2);
    expect(p.rotation).toBe(180);
    expect(p.x).toBeCloseTo(0.75);
    expect(p.z).toBeCloseTo(2.85);
  });

  it('bliżej prawej ściany → prawa (obrót 270), z wg siatki', () => {
    const p = snapToWall('hanger', 3.5, 0.6);
    expect(p.rotation).toBe(270);
    expect(p.x).toBeCloseTo(3.85);
    expect(p.z).toBeCloseTo(0.75);
  });

  it('remis w rogach: tył, lewa, przód, prawa (kolejność)', () => {
    expect(snapToWall('hanger', -4, -3).rotation).toBe(0);
    expect(snapToWall('hanger', -4, 3).rotation).toBe(90);
    expect(snapToWall('hanger', 4, 3).rotation).toBe(180);
    expect(snapToWall('hanger', 4, -3).rotation).toBe(0);
  });

  it('w rogu — jedna ściana (tylna), wieszak cały w pokoju', () => {
    const p = snapToWall('hanger', -4, -3);
    expect(p.rotation).toBe(0);
    expect(p.x).toBeCloseTo(-3.25);
    expect(p.z).toBeCloseTo(-2.85);
    expect(snapToWall('hanger', -4.5, -3.5)).toEqual(p);
  });

  it('daleko wzdłuż ściany — przy końcu ściany, nie poza pokojem', () => {
    expect(snapToWall('hanger', 3.6, -2.95).x).toBeCloseTo(3.25);
    expect(snapToWall('hanger', -3.95, 2.6).z).toBeCloseTo(2.25);
    // front wall (z = 3 side) and right wall far along.
    const front = snapToWall('hanger', 3.6, 2.95);
    expect(front).toEqual({ x: expect.closeTo(3.25), z: expect.closeTo(2.85), rotation: 180 });
    const right = snapToWall('hanger', 3.95, 2.6);
    expect(right).toEqual({ x: expect.closeTo(3.85), z: expect.closeTo(2.25), rotation: 270 });
  });
});

describe('nextWall', () => {
  it('z tylnej ściany → lewa ściana przy narożniku', () => {
    const p = nextWall(hanger({ x: 2.25, z: -2.85, rotation: 0 }));
    expect(p.rotation).toBe(90);
    expect(p.x).toBeCloseTo(-3.85);
    expect(p.z).toBeCloseTo(-2.25);
    expect(onWall(hanger(p))).toBe(true);
  });

  it('z lewej ściany → przednia ściana przy narożniku', () => {
    const p = nextWall(hanger({ x: -3.85, z: 1.25, rotation: 90 }));
    expect(p.rotation).toBe(180);
    expect(p.x).toBeCloseTo(-3.25);
    expect(p.z).toBeCloseTo(2.85);
    expect(onWall(hanger(p))).toBe(true);
  });

  it('cykl: tył → lewa → przód → prawa → tył, zawsze na ścianie i w pokoju', () => {
    let f = hanger({ x: 0.75, z: -2.85, rotation: 0 });
    const seen: number[] = [];
    for (let i = 0; i < 8; i++) {
      const p = nextWall(f);
      seen.push(p.rotation);
      f = hanger(p);
      expect(onWall(f)).toBe(true);
      expect(issuesAt(p)).toEqual([]);
    }
    expect(seen).toEqual([90, 180, 270, 0, 90, 180, 270, 0]);
  });

  it('z przedniej ściany → prawa, z prawej → tylna (przy narożniku)', () => {
    const r = nextWall(hanger({ x: 2.25, z: 2.85, rotation: 180 }));
    expect(r).toEqual({ x: 3.85, z: 2.25, rotation: 270 });
    const b = nextWall(hanger({ x: 3.85, z: -1.25, rotation: 270 }));
    expect(b.rotation).toBe(0);
    expect(b.z).toBeCloseTo(-2.85);
    expect(b.x).toBeCloseTo(3.25);
  });
});

describe('wallSpot', () => {
  it('pierwsze wolne miejsce na tylnej ścianie od lewej', () => {
    // Seed shelf F-A covers x -2..0 at the back wall; the corner left of it is free.
    const p = wallSpot(createSeed().fixtures, 'hanger', [0, 90])!;
    expect(p.rotation).toBe(0);
    expect(p.x).toBeCloseTo(-3.25);
    expect(p.z).toBeCloseTo(-2.85);
  });

  it('pomija zajęte miejsca; po zapełnieniu tylnej ściany → lewa od tyłu', () => {
    const draft: Fixture[] = [...createSeed().fixtures];
    const placed: { x: number; z: number; rotation: 0 | 90 | 180 | 270 }[] = [];
    for (let n = 0; n < 20; n++) {
      const p = wallSpot(draft, 'hanger', [0, 90]);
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
    expect(wallSpot(draft, 'hanger', [0, 90])).toBeNull();
    const s = createSeed();
    expect(validateLayout(draft, s)).toEqual([]);
  });
});

describe('wallSpot — kolejność ścian', () => {
  it('szuka w podanej kolejności, każda ściana od swojego początku', () => {
    const seed = createSeed().fixtures;
    expect(wallSpot(seed, 'hanger', [180, 0])).toEqual({ x: expect.closeTo(-3.25), z: expect.closeTo(2.85), rotation: 180 });
    expect(wallSpot(seed, 'hanger', [270, 0])).toEqual({ x: expect.closeTo(3.85), z: expect.closeTo(-2.25), rotation: 270 });
    expect(wallSpot(seed, 'hanger', [90, 0])?.rotation).toBe(90);
  });

  it('null, gdy wszystkie podane ściany zajęte; wolna dalsza ściana nie jest brana pod uwagę', () => {
    const draft: Fixture[] = [...createSeed().fixtures];
    for (let n = 0; n < 40; n++) {
      const p = wallSpot(draft, 'hanger', [180, 270]);
      if (!p) break;
      draft.push(hanger({ id: `F-${n}`, prefix: `H${n}`, label: `W${n}`, ...p }));
    }
    expect(wallSpot(draft, 'hanger', [180, 270])).toBeNull();
    expect(wallSpot(draft, 'hanger', [180, 270, 0])?.rotation).toBe(0);
    expect(validateLayout(draft, createSeed())).toEqual([]);
  });
});

describe('tablica na ścianie', () => {
  const peg = (over: Partial<Fixture> = {}): Fixture => ({
    id: 'F-P', type: 'pegboard', prefix: 'P', label: 'Tablica P', x: 0.6, z: -2.9, rotation: 0, ...over,
  });
  /** Distance of a grid-edge coordinate from the nearest 0.5 m line, in grid steps. */
  const offGrid = (v: number) => Math.abs(v / 0.5 - Math.round(v / 0.5));
  const pegIssues = (p: { x: number; z: number; rotation: 0 | 90 | 180 | 270 }) => {
    const s = createSeed();
    return validateLayout([...s.fixtures, peg(p)], s).filter((i) => i.code !== 'OVERLAP');
  };

  it('snapToWall: tył przy ścianie, krawędzie na siatce 0,5, w pokoju', () => {
    for (let x = -5; x <= 5; x += 0.37) {
      for (let z = -4; z <= 4; z += 0.37) {
        const p = snapToWall('pegboard', x, z);
        expect(onWall(peg(p))).toBe(true);
        expect(pegIssues(p)).toEqual([]);
        if (p.rotation % 180 === 0) {
          expect(p.z).toBeCloseTo(p.rotation === 0 ? -3 + 0.1 : 3 - 0.1);
          expect(offGrid(p.x - 0.6)).toBeCloseTo(0);
        } else {
          expect(p.x).toBeCloseTo(p.rotation === 90 ? -4 + 0.1 : 4 - 0.1);
          expect(offGrid(p.z - 0.6)).toBeCloseTo(0);
        }
      }
    }
  });

  it('snapToWall: daleko wzdłuż ściany — przy końcu ściany, krawędź startowa na siatce', () => {
    expect(snapToWall('pegboard', 3.6, -2.95).x).toBeCloseTo(3.1);
    expect(snapToWall('pegboard', -3.95, 2.6).z).toBeCloseTo(2.1);
    // front and right walls: 1.2 m board stays inside, start edge on the grid.
    expect(snapToWall('pegboard', 3.6, 2.95)).toEqual({ x: expect.closeTo(3.1), z: expect.closeTo(2.9), rotation: 180 });
    expect(snapToWall('pegboard', 3.95, 2.6)).toEqual({ x: expect.closeTo(3.9), z: expect.closeTo(2.1), rotation: 270 });
  });

  it('nextWall przenosi tablicę na kolejną ścianę przy narożniku', () => {
    const p = nextWall(peg({ x: 2.1, z: -2.9, rotation: 0 }));
    expect(p.rotation).toBe(90);
    expect(p.x).toBeCloseTo(-3.9);
    expect(onWall(peg(p))).toBe(true);
    const q = nextWall(peg({ x: -3.9, z: 1.1, rotation: 90 }));
    expect(q.rotation).toBe(180);
    expect(q.z).toBeCloseTo(2.9);
    expect(onWall(peg(q))).toBe(true);
  });

  it('wallSpot: pierwsze wolne miejsce i null przy zapełnionych ścianach', () => {
    const first = wallSpot(createSeed().fixtures, 'pegboard', [0, 90])!;
    expect(first.rotation).toBe(0);
    expect(first.x).toBeCloseTo(-3.4);
    const draft: Fixture[] = [...createSeed().fixtures];
    for (let n = 0; n < 30; n++) {
      const p = wallSpot(draft, 'pegboard', [0, 90]);
      if (!p) break;
      draft.push(peg({ id: `F-${n}`, prefix: `P${n}`, label: `T${n}`, ...p }));
    }
    expect(wallSpot(draft, 'pegboard', [0, 90])).toBeNull();
    expect(validateLayout(draft, createSeed())).toEqual([]);
  });
});

describe('faceRoom', () => {
  const at = (type: Fixture['type'], rotation: Fixture['rotation'], x: number, z: number) => {
    const p = snapCenter(type, rotation, x, z);
    return { type, rotation, ...p };
  };
  const fix = (f: ReturnType<typeof at>): Fixture => ({ id: 'F-X', prefix: 'X', label: 'X', ...f });
  const noOutOfRoom = (f: Fixture) => {
    const s = createSeed();
    expect(validateLayout([fix(f)], s).filter((i) => i.code === 'OUT_OF_ROOM')).toEqual([]);
  };

  it('regał przy każdej ścianie ma tył na niej', () => {
    const cases: [number, number, number, keyof ReturnType<typeof footprint>, number][] = [
      [0, -2.75, 0, 'minZ', -3], [-3.75, 0, 90, 'minX', -4], [0, 2.75, 180, 'maxZ', 3], [3.75, 0, 270, 'maxX', 4],
    ];
    for (const [x, z, rotation, edge, wall] of cases) {
      const p = faceRoom(at('shelf', 0, x, z));
      expect(p.rotation).toBe(rotation);
      const f = { type: 'shelf' as const, ...p };
      expect(footprint(f)[edge]).toBeCloseTo(wall);
      noOutOfRoom(fix(f));
    }
  });

  it('regał z rotation 0 przy lewej ścianie → 90, przylega i jest w pokoju', () => {
    const p = faceRoom(at('shelf', 0, -3, 1));
    expect(p.rotation).toBe(90);
    const r = footprint({ type: 'shelf', ...p });
    expect(r.minX).toBeCloseTo(-4);
    expect(r.minZ).toBeGreaterThanOrEqual(-3);
    expect(r.maxZ).toBeLessThanOrEqual(3);
    noOutOfRoom(fix({ type: 'shelf', ...p }));
  });

  it('narożnik tylna+lewa z rotation 0 → bez zmian; z 180 → wg dłuższego boku', () => {
    const a = at('shelf', 0, -3, -2.75);
    expect(faceRoom(a)).toEqual({ x: a.x, z: a.z, rotation: 0 });
    const b = faceRoom(at('shelf', 180, -3, -2.75));
    expect(b.rotation).toBe(0);
    const c = faceRoom(at('shelf', 180, -3.75, -2));
    expect(c.rotation).toBe(90);
  });

  it('narożnik przeciągnięty poza pokój z rotation 0 → tył na ścianie, w pokoju', () => {
    const p = faceRoom(at('shelf', 0, -3.9, -2.9));
    expect(p).toEqual({ x: -3, z: -2.75, rotation: 0 });
    noOutOfRoom(fix({ type: 'shelf', ...p }));
  });

  it('środek pokoju → identycznie jak wejście', () => {
    for (const rotation of [0, 90, 180, 270] as const) {
      const a = at('table', rotation, 0.3, -0.4);
      expect(faceRoom(a)).toEqual({ x: a.x, z: a.z, rotation });
    }
  });

  it('stół 1,5 × 1 przy prawej ścianie → 270, krawędzie na siatce', () => {
    const p = faceRoom(at('table', 0, 3.5, 0.3));
    expect(p.rotation).toBe(270);
    const r = footprint({ type: 'table', ...p });
    expect(r.maxX).toBeCloseTo(4);
    for (const e of [r.minX, r.minZ]) expect(Math.abs(e / 0.5 - Math.round(e / 0.5))).toBeLessThan(1e-9);
    noOutOfRoom(fix({ type: 'table', ...p }));
  });
});

describe('czyste liczby (bez szumu float)', () => {
  const clean = (v: number) => Number.isInteger(Math.round(v * 1e9)) && v === Math.round(v * 1e9) / 1e9;
  const types = ['hanger', 'pegboard', 'shelf'] as const;
  const walls = [0, 90, 180, 270] as const;

  it('snapToWall, nextWall, wallSpot, faceRoom i snapCenter dają czyste współrzędne', () => {
    for (const type of types) {
      for (let x = -5; x <= 5; x += 0.37) {
        for (let z = -4; z <= 4; z += 0.37) {
          for (const rotation of walls) {
            const c = snapCenter(type, rotation, x, z);
            expect([c.x, c.z].every(clean)).toBe(true);
            const n = nextWall({ type, x, z, rotation });
            expect([n.x, n.z].every(clean)).toBe(true);
            const f = faceRoom({ type, x: c.x, z: c.z, rotation });
            expect([f.x, f.z].every(clean)).toBe(true);
          }
          const p = snapToWall(type, x, z);
          expect([p.x, p.z].every(clean)).toBe(true);
        }
      }
      for (const wall of walls) {
        const p = wallSpot([], type, [wall])!;
        expect([p.x, p.z].every(clean)).toBe(true);
      }
    }
  });

  it('tablica obok regału wg wallSpot ma środek 0.1 (nie 0.09999999999999998)', () => {
    const shelf: Fixture = { id: 'F-A', type: 'shelf', prefix: 'A', label: 'REGAŁ A', x: -1.5, z: -2.75, rotation: 0 };
    const left = hanger({ id: 'F-L', prefix: 'L', x: -3.25, z: -2.85 });
    const p = wallSpot([left, shelf], 'pegboard', [0])!;
    expect(p.x).toBe(0.1);
    const peg: Fixture = { id: 'F-P', type: 'pegboard', prefix: 'P', label: 'TABLICA P', ...p };
    const s = createSeed();
    expect(validateLayout([left, shelf, peg], s)).toEqual([]);
  });
});
