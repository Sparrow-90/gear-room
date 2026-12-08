import type { Fixture, FixtureType, Mount, Slot } from './types';

/**
 * Catalogue entry of a fixture type. Units: metres; `levelHeights[i]` is the top of level i+1's board (for a hanger:
 * the top of the bar the gear hangs from; for a pegboard: the peg row's hang point). `mount` is the kind of every slot
 * of the type. `wallMounted` fixtures hang on any of the four walls (back edge on the wall).
 */
export interface FixtureTypeSpec {
  type: FixtureType;
  label: string;
  width: number;
  depth: number;
  height: number;
  levels: number;
  slotsPerLevel: number;
  levelHeights: number[];
  /** Local z of each level's slot row (fixture frame, + toward the front); absent = every row on the centre line. */
  levelZ?: number[];
  mount: Mount;
  wallMounted: boolean;
}

export const FIXTURE_TYPES: Record<FixtureType, FixtureTypeSpec> = {
  shelf: { type: 'shelf', label: 'Regał', width: 2, depth: 0.5, height: 2.1, levels: 3, slotsPerLevel: 3, levelHeights: [0.35, 1.0, 1.65], mount: 'shelf', wallMounted: false },
  cabinet: { type: 'cabinet', label: 'Szafa', width: 1, depth: 0.5, height: 2.0, levels: 4, slotsPerLevel: 2, levelHeights: [0.1, 0.55, 1.0, 1.45], mount: 'shelf', wallMounted: false },
  table: { type: 'table', label: 'Stół', width: 1.5, depth: 1, height: 0.75, levels: 1, slotsPerLevel: 3, levelHeights: [0.75], mount: 'shelf', wallMounted: false },
  // Transport case: foam with one pocket per slot; the gear stands on the pocket floor, 0.15 m below the rim.
  case: { type: 'case', label: 'Walizka', width: 1, depth: 0.5, height: 0.35, levels: 1, slotsPerLevel: 2, levelHeights: [0.2], mount: 'shelf', wallMounted: false },
  // Wall rack for light stands: a notched bar on two L-brackets; the footprint is the floor strip under the hanging stands.
  hanger: { type: 'hanger', label: 'Wieszak', width: 1.5, depth: 0.3, height: 2.0, levels: 1, slotsPerLevel: 6, levelHeights: [1.9], mount: 'hook', wallMounted: true },
  // Pegboard: a 1.2 m panel on the wall with two rows of four pegs (0.3 m pitch); the footprint is the floor strip under it.
  pegboard: { type: 'pegboard', label: 'Tablica', width: 1.2, depth: 0.2, height: 1.85, levels: 2, slotsPerLevel: 4, levelHeights: [1.32, 1.76], mount: 'peg', wallMounted: true },
  // Floor box on wheels for stands: two rows of four 0.25 m compartments; level 1 = front (low) row, level 2 = back row.
  stand_box: { type: 'stand_box', label: 'Box', width: 1, depth: 0.5, height: 0.8, levels: 2, slotsPerLevel: 4, levelHeights: [0.08, 0.08], levelZ: [0.12, -0.12], mount: 'stand', wallMounted: false },
};

/** Floor grid step (m). Footprint edges of a placed fixture lie on this grid. */
export const GRID = 0.5;

type Placement = Pick<Fixture, 'type' | 'x' | 'z' | 'rotation'>;

/** Footprint extents along world x and z; at 90/270 width and depth swap. */
function extents(f: Pick<Fixture, 'type' | 'rotation'>): { sx: number; sz: number } {
  const { width, depth } = FIXTURE_TYPES[f.type];
  return f.rotation % 180 === 0 ? { sx: width, sz: depth } : { sx: depth, sz: width };
}

/** Axis-aligned footprint rectangle on the floor. */
export function footprint(f: Placement): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const { sx, sz } = extents(f);
  return { minX: f.x - sx / 2, maxX: f.x + sx / 2, minZ: f.z - sz / 2, maxZ: f.z + sz / 2 };
}

/**
 * Placement coordinates are rounded to 1e-9 so the app sends clean decimals (0.1, not 0.09999999999999998): the server
 * compares edges exactly. `+ 0` turns a -0 into 0.
 */
export const roundPos = (v: number): number => Math.round(v * 1e9) / 1e9 + 0;

/** Centre position whose footprint edges are snapped to the nearest grid lines. */
export function snapToGrid(f: Placement): { x: number; z: number } {
  const { sx, sz } = extents(f);
  const snap = (min: number) => Math.round(min / GRID) * GRID;
  return { x: roundPos(snap(f.x - sx / 2) + sx / 2), z: roundPos(snap(f.z - sz / 2) + sz / 2) };
}

/** Tolerance (m) for "this footprint edge lies on the grid" (centres like 2.85 + 0.15 are not exact floats). */
const GRID_EPS = 1e-6;
const onGridLine = (v: number) => Math.abs(v / GRID - Math.round(v / GRID)) * GRID < GRID_EPS;

/**
 * Whether a placement is valid on the grid: on EACH axis separately, the footprint's min OR max edge lies on the 0.5 m
 * grid. Floor fixtures (sizes in multiples of 0.5) are unaffected; a wall fixture flush with the front or right wall
 * (thin depth, far edge on the wall) qualifies by its max edge. Mirrored in save_layout (20261208000021_walls_all.sql).
 */
export function onGrid(f: Placement): boolean {
  const r = footprint(f);
  return (onGridLine(r.minX) || onGridLine(r.maxX)) && (onGridLine(r.minZ) || onGridLine(r.maxZ));
}

/** `snapToGrid` for a type and rotation: odd half-sizes (e.g. a 1.5 m side) put the centre at n·0.5 + 0.25. */
export function snapCenter(type: FixtureType, rotation: Fixture['rotation'], x: number, z: number): { x: number; z: number } {
  return snapToGrid({ type, rotation, x, z });
}

/** Slots of a fixture: `${prefix}-${level}-${index}`, labelled `${prefix}·${level}·${index}`, level-major order. */
export function slotsFor(f: Fixture): Slot[] {
  const { levels, slotsPerLevel } = FIXTURE_TYPES[f.type];
  const slots: Slot[] = [];
  for (let level = 1; level <= levels; level++) {
    for (let slotIndex = 1; slotIndex <= slotsPerLevel; slotIndex++) {
      slots.push({
        id: `${f.prefix}-${level}-${slotIndex}`,
        fixtureId: f.id,
        label: `${f.prefix}·${level}·${slotIndex}`,
        level,
        slotIndex,
      });
    }
  }
  return slots;
}

/** Next fixture prefix in spreadsheet-column order: A…Z, AA, AB…, AZ, BA… */
export function nextPrefix(p: string): string {
  const chars = p.split('');
  let i = chars.length - 1;
  while (i >= 0 && chars[i] === 'Z') {
    chars[i] = 'A';
    i--;
  }
  if (i < 0) return `A${chars.join('')}`;
  chars[i] = String.fromCharCode(chars[i].charCodeAt(0) + 1);
  return chars.join('');
}

/** Orders prefixes as nextPrefix produces them (shorter first, then alphabetical). */
export function comparePrefix(a: string, b: string): number {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}
