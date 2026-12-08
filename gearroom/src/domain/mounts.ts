import { FIXTURE_TYPES, footprint } from './fixtureTypes';
import { ROOM } from './room';
import type { Category, Fixture, GearState, Mount } from './types';

/**
 * Kinds of slot each category may sit in (P3b). A tripod stands in a stand box; a light stand hangs from a hook or stands in a box; headphones and cables
 * rest on a shelf or hang from a pegboard peg; everything else rests on a shelf.
 * Ruling (P3b): demo state and server rows created before P3b hold only shelf categories on shelf fixtures, so they
 * already satisfy this map and need no migration.
 */
export const CATEGORY_MOUNTS: Record<Category, Mount[]> = {
  camera: ['shelf'],
  lens: ['shelf'],
  microphone: ['shelf'],
  wireless: ['shelf'],
  headphones: ['shelf', 'peg'],
  light: ['shelf'],
  light_stand: ['hook', 'stand'],
  tripod: ['stand'],
  battery: ['shelf'],
  recorder: ['shelf'],
  cable: ['shelf', 'peg'],
  accessory: ['shelf'],
};

/** Kind of a slot, from its fixture's type; `undefined` when the slot or its fixture is unknown. */
export function slotMount(s: GearState, slotId: string): Mount | undefined {
  const slot = s.slots.find((sl) => sl.id === slotId);
  const fixture = slot && s.fixtures.find((f) => f.id === slot.fixtureId);
  return fixture ? FIXTURE_TYPES[fixture.type].mount : undefined;
}

/** Whether gear of `category` may sit in the slot (an unknown slot accepts nothing). */
export function slotAccepts(s: GearState, slotId: string, category: Category): boolean {
  const mount = slotMount(s, slotId);
  return mount !== undefined && CATEGORY_MOUNTS[category].includes(mount);
}

/** Tolerance (m) for "the footprint's back edge lies on the wall". */
const WALL_EPS = 1e-6;

/**
 * Whether a fixture hangs on a wall it may hang on. Wall-mounted fixtures (hanger, pegboard) must have their back edge on the wall they face away from:
 * rotation 0 = back wall (minZ = -ROOM.depth/2), 90 = left (minX = -ROOM.width/2), 180 = front (maxZ = +ROOM.depth/2), 270 = right (maxX = +ROOM.width/2).
 * Other types are always `true`.
 */
export function onWall(f: Fixture): boolean {
  if (!FIXTURE_TYPES[f.type].wallMounted) return true;
  const r = footprint(f);
  if (f.rotation === 0) return Math.abs(r.minZ + ROOM.depth / 2) < WALL_EPS;
  if (f.rotation === 90) return Math.abs(r.minX + ROOM.width / 2) < WALL_EPS;
  if (f.rotation === 180) return Math.abs(r.maxZ - ROOM.depth / 2) < WALL_EPS;
  return Math.abs(r.maxX - ROOM.width / 2) < WALL_EPS;
}
