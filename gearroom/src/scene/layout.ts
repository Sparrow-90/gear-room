import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { Fixture, Slot } from '../domain/types';

/** Units: 1 = 1 m. Room is centred on the origin (floor spans x ±width/2, z ±depth/2). */
export const ROOM = { width: 8, depth: 6, wallHeight: 3 };
const { width, depth, height, levelHeights } = FIXTURE_TYPES.shelf;
export const SHELF = { width, depth, height, levelHeights };
/** Thickness of shelf boards and side panels. */
export const SHELF_BOARD = 0.03;

export const degToRad = (deg: number): number => (deg * Math.PI) / 180;

/** Slot centre along the fixture's local +x axis: slots spread evenly across the width (shelf: -w/3, 0, +w/3). */
export function slotLocalX(fixture: Pick<Fixture, 'type'>, slotIndex: number): number {
  const { width: w, slotsPerLevel: n } = FIXTURE_TYPES[fixture.type];
  return (slotIndex - (n + 1) / 2) * (w / n);
}

/**
 * World position of the centre of the level board's top surface for a slot.
 * Rotation follows three.js `rotation.y` (counter-clockwise seen from above), then translates by fixture x/z.
 */
export function slotPosition(fixture: Fixture, slot: Slot): [number, number, number] {
  const lx = slotLocalX(fixture, slot.slotIndex);
  const y = FIXTURE_TYPES[fixture.type].levelHeights[slot.level - 1];
  const a = degToRad(fixture.rotation);
  return [fixture.x + lx * Math.cos(a), y, fixture.z - lx * Math.sin(a)];
}

/** Scene palette ("light techwear"): mirrors tokens.css where a token exists. */
export const COLORS = {
  bg: '#D3D5D0',
  floor: '#E4E5E1',
  wall: '#C9CBC6',
  cut: '#0E0E0E',
  shelf: '#F1F2EE',
  shelfBack: '#DCDED9',
  ink: '#0E0E0E',
  gear: '#1A1A1A',
  gearSoft: '#3A3B3A',
  gearMetal: '#8A8D88',
  accent: '#E8743B',
};

/** Approximate bounding box [w, h, d] of each stylised model, origin at the bottom centre. */
export const MODEL_BOUNDS = {
  camera: [0.34, 0.22, 0.32],
  lens: [0.22, 0.32, 0.22],
  microphone: [0.52, 0.12, 0.14],
} as const satisfies Record<string, readonly [number, number, number]>;

/** Camera offset from its orbit target in the default (isometric) view. */
const DEFAULT_OFFSET: [number, number, number] = [10, 10, 10];
/** The default view frames the seed shelf F-A (x -1, z -2.75) at mid-height, with the room around it. */
const DEFAULT_TARGET: [number, number, number] = [-1, SHELF.height / 2, -2.75];

/**
 * Start ("default") view of the isometric orthographic camera. At zoom 120 the shelf takes roughly
 * 40% of a 900 px tall viewport while the walls and floor around it stay visible.
 */
export const DEFAULT_CAMERA = {
  target: DEFAULT_TARGET,
  position: DEFAULT_TARGET.map((v, i) => v + DEFAULT_OFFSET[i]) as [number, number, number],
  offset: DEFAULT_OFFSET,
  zoom: 120,
};
