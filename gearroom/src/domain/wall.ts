import { FIXTURE_TYPES, footprint, GRID, snapCenter } from './fixtureTypes';
import { ROOM } from './room';
import type { Fixture, FixtureType } from './types';

/** Placement of a wall-mounted fixture: rotation 0 = back wall (z = -ROOM.depth/2), 90 = left wall (x = -ROOM.width/2). */
export interface WallPlacement { x: number; z: number; rotation: 0 | 90 }

type Wall = WallPlacement['rotation'];

/**
 * Range of the fixture's centre along the back (x) or left (z) wall: the whole fixture inside the room and its start
 * edge on the 0.5 m grid (a width that is no multiple of the grid, like 1.2 m, thus stops short of the far corner).
 */
function alongRange(type: FixtureType, wall: Wall): { min: number; max: number } {
  const { width } = FIXTURE_TYPES[type];
  const half = (wall === 0 ? ROOM.width : ROOM.depth) / 2;
  return { min: -half + width / 2, max: Math.floor((half - width) / GRID + 1e-9) * GRID + width / 2 };
}

const clamp = (v: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, v));

/**
 * The fixture placed on `wall` as close to (x, z) as it goes: back against the wall, along it on the 0.5 m grid and
 * inside the room (see `alongRange`).
 */
function placeOnWall(type: FixtureType, wall: Wall, x: number, z: number): WallPlacement {
  const { depth } = FIXTURE_TYPES[type];
  const snapped = snapCenter(type, wall, x, z);
  const range = alongRange(type, wall);
  // `+ 0` turns a -0 into 0.
  return wall === 0
    ? { x: clamp(snapped.x, range) + 0, z: -ROOM.depth / 2 + depth / 2, rotation: 0 }
    : { x: -ROOM.width / 2 + depth / 2, z: clamp(snapped.z, range) + 0, rotation: 90 };
}

/** Wall-mounted fixture dragged to (x, z): onto the nearer of the back and left walls (a tie, e.g. in the corner, → back wall). */
export function snapToWall(type: FixtureType, x: number, z: number): WallPlacement {
  const back = z + ROOM.depth / 2;
  const left = x + ROOM.width / 2;
  return placeOnWall(type, back <= left ? 0 : 90, x, z);
}

/**
 * „Rotating” a wall-mounted fixture moves it to the other wall, as close to where it is as that wall allows: the two
 * walls share only the back-left corner, so it lands next to that corner.
 */
export function otherWall(f: Pick<Fixture, 'type' | 'x' | 'z' | 'rotation'>): WallPlacement {
  return placeOnWall(f.type, f.rotation === 90 ? 0 : 90, f.x, f.z);
}

/** First free spot for the type: back wall from the left, then left wall from the back; null when both walls are full. */
export function wallSpot(draft: Fixture[], type: FixtureType): WallPlacement | null {
  const rects = draft.map(footprint);
  for (const wall of [0, 90] as const) {
    const { min, max } = alongRange(type, wall);
    for (let along = min; along <= max + 1e-9; along += GRID) {
      const p = wall === 0 ? placeOnWall(type, 0, along, 0) : placeOnWall(type, 90, 0, along);
      const r = footprint({ type, ...p });
      // Touching edges are fine, as in validateLayout.
      const hit = rects.some((o) => r.minX < o.maxX && o.minX < r.maxX && r.minZ < o.maxZ && o.minZ < r.maxZ);
      if (!hit) return p;
    }
  }
  return null;
}
