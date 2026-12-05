import { FIXTURE_TYPES, footprint, GRID, snapCenter } from './fixtureTypes';
import { ROOM } from './room';
import type { Fixture } from './types';

/** Placement of a hanger on a wall: rotation 0 = back wall (z = -ROOM.depth/2), 90 = left wall (x = -ROOM.width/2). */
export interface WallPlacement { x: number; z: number; rotation: 0 | 90 }

type Wall = WallPlacement['rotation'];

const { width: W, depth: D } = FIXTURE_TYPES.hanger;
/** Furthest the hanger's centre may go along the back (x) or left (z) wall with the whole bar inside the room. */
const MAX_ALONG: Record<Wall, number> = { 0: ROOM.width / 2 - W / 2, 90: ROOM.depth / 2 - W / 2 };

const clamp = (v: number, max: number) => Math.min(max, Math.max(-max, v));

/**
 * The hanger placed on `wall` as close to (x, z) as it goes: back against the wall, along it on the 0.5 m grid and
 * inside the room. The limits are on the grid too (a 1.5 m bar ends on grid lines), so clamping keeps it there.
 */
function placeOnWall(wall: Wall, x: number, z: number): WallPlacement {
  const snapped = snapCenter('hanger', wall, x, z);
  // `+ 0` turns a -0 into 0.
  return wall === 0
    ? { x: clamp(snapped.x, MAX_ALONG[0]) + 0, z: -ROOM.depth / 2 + D / 2, rotation: 0 }
    : { x: -ROOM.width / 2 + D / 2, z: clamp(snapped.z, MAX_ALONG[90]) + 0, rotation: 90 };
}

/** Hanger dragged to (x, z): onto the nearer of the back and left walls (a tie, e.g. in the corner, → back wall). */
export function snapToWall(x: number, z: number): WallPlacement {
  const back = z + ROOM.depth / 2;
  const left = x + ROOM.width / 2;
  return placeOnWall(back <= left ? 0 : 90, x, z);
}

/**
 * „Rotating” a hanger moves it to the other wall, as close to where it is as that wall allows: the two walls share
 * only the back-left corner, so it lands next to that corner.
 */
export function otherWall(f: Pick<Fixture, 'x' | 'z' | 'rotation'>): WallPlacement {
  return placeOnWall(f.rotation === 90 ? 0 : 90, f.x, f.z);
}

/** First free hanger spot: back wall from the left, then left wall from the back; null when both walls are full. */
export function wallSpot(draft: Fixture[]): WallPlacement | null {
  const rects = draft.map(footprint);
  for (const wall of [0, 90] as const) {
    for (let along = -MAX_ALONG[wall]; along <= MAX_ALONG[wall] + 1e-9; along += GRID) {
      const p = wall === 0 ? placeOnWall(0, along, 0) : placeOnWall(90, 0, along);
      const r = footprint({ type: 'hanger', ...p });
      // Touching edges are fine, as in validateLayout.
      const hit = rects.some((o) => r.minX < o.maxX && o.minX < r.maxX && r.minZ < o.maxZ && o.minZ < r.maxZ);
      if (!hit) return p;
    }
  }
  return null;
}
