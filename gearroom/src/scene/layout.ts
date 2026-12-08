import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { Category, Fixture, FixtureType, Mount, Slot } from '../domain/types';

export { ROOM } from '../domain/room';

const { width, depth, height, levelHeights } = FIXTURE_TYPES.shelf;
export const SHELF = { width, depth, height, levelHeights };
/** Thickness of fixture boards and side panels. */
export const FIXTURE_BOARD = 0.03;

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
  const { levelHeights, levelZ } = FIXTURE_TYPES[fixture.type];
  const y = levelHeights[slot.level - 1];
  const lz = levelZ?.[slot.level - 1] ?? 0;
  const a = degToRad(fixture.rotation);
  return [fixture.x + lx * Math.cos(a) + lz * Math.sin(a), y, fixture.z - lx * Math.sin(a) + lz * Math.cos(a)];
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
  /** Layout problem in build mode (CSS token --danger). */
  danger: '#C0392B',
  grid: '#9A9C97',
};

/**
 * Bounding box [w, h, d] of each stylised model, origin at the bottom (shelf models) or at the top (hanging models). Highlight is centred on the origin, so w and d are
 * the SYMMETRIC extent 2·max(|min|, |max|) of the model on x and z (not max − min), h is the top. Rounded up to 0.01 m;
 * Highlight adds another 0.02 m on every side. The gallery (?gallery) measures and flags any model that exceeds these.
 * Every shelf model fits the tightest slot of any shelf-mount fixture type (cabinet: 0.47 m between walls, 0.42 m clear
 * height). MODEL_BOUNDS holds the shelf bounds of every category; the light stand, which has no shelf model, keeps its
 * hanging bounds here too, and the tripod (standing model only) the bounds of the accessory model drawn for it on a shelf.
 * Models that hang have their bounds in HANGING_BOUNDS, models standing in the box in STAND_BOUNDS.
 */
export const MODEL_BOUNDS = {
  camera: [0.31, 0.22, 0.35],
  lens: [0.18, 0.32, 0.18],
  microphone: [0.38, 0.13, 0.1],
  wireless: [0.3, 0.28, 0.23],
  headphones: [0.31, 0.06, 0.29],
  light: [0.24, 0.29, 0.32],
  light_stand: [0.13, 0.99, 0.12],
  tripod: [0.31, 0.07, 0.21],
  battery: [0.27, 0.21, 0.08],
  recorder: [0.16, 0.05, 0.27],
  cable: [0.24, 0.03, 0.22],
  accessory: [0.31, 0.07, 0.21],
} as const satisfies Record<Category, readonly [number, number, number]>;

/**
 * Bounds [w, h, d] of the hanging models, per mount (`hook`: hanger, `peg`: pegboard). The origin is the suspension
 * point (hook: the top of the hanger bar; peg: the top of the peg), the model extends DOWN and h is its drop below the
 * origin. A spigot, headband or cable may rise at most 0.02 m above the origin (inside the Highlight margin). The
 * outline, tooltip and checked-out ghost are placed from the origin down (`hangsDown`, `boundsFor(category, mount)`).
 * - hook: w fits the hanger's hook pitch (0.25 m) and d its depth (0.3 m).
 * - peg: w ≤ 0.28 (peg pitch 0.3 m), d ≤ 0.2 (the strip under the board) and the drop ≤ 0.38, so the top row (0.44 m
 *   higher) stays clear of the bottom row's pegs and gear. The board front lies PEGBOARD.boardFront behind the origin;
 *   every peg model keeps its back in front of it.
 */
export const HANGING_BOUNDS = {
  hook: { light_stand: MODEL_BOUNDS.light_stand },
  peg: {
    headphones: [0.26, 0.37, 0.11],
    cable: [0.2, 0.34, 0.05],
  },
} as const satisfies Record<Exclude<Mount, 'shelf' | 'stand'>, Partial<Record<Category, readonly [number, number, number]>>>;

/**
 * Stand box body in its local frame (front = +z): panel thicknesses and wall heights. The compartment floors (both rows)
 * are at `floor` = FIXTURE_TYPES.stand_box.levelHeights; the box stands on casters below `base`. The side walls and the
 * dividers rise in a slope from the low front wall (`frontH`) to the back wall (`backH`, the fixture height).
 */
export const STAND_BOX = {
  /** Outer panels (sides, front, back). */
  wall: 0.016,
  /** Row divider (z = 0) and compartment dividers. */
  divider: 0.012,
  /** Underside of the box body (the casters fill the gap to the floor). */
  base: 0.05,
  floor: FIXTURE_TYPES.stand_box.levelHeights[0],
  frontH: 0.5,
  backH: FIXTURE_TYPES.stand_box.height,
};

/**
 * Transport case body in its local frame (front = +z): a hard shell open at the top, filled with foam up to just below
 * the rim, with one pocket per slot cut down to `floor` = FIXTURE_TYPES.case.levelHeights (the gear stands in it).
 * A pocket [w, d] fits every shelf model plus the Highlight margin (widest: microphone 0.38, deepest: camera 0.35).
 */
export const CASE = {
  /** Shell walls and bottom. */
  wall: 0.02,
  floor: FIXTURE_TYPES.case.levelHeights[0],
  /** Top of the foam, a little below the rim. */
  foamTop: FIXTURE_TYPES.case.height - 0.008,
  pocket: [0.42, 0.4] as const,
};

/**
 * Bounds [w, h, d] of the models standing in the stand box (`stand` mount), origin at the compartment floor, the model
 * grows up. w and d are symmetric extents like MODEL_BOUNDS and fit the narrowest compartment (outer column: 0.218 m
 * between divider and side wall; 0.228 m between row divider and front/back wall).
 */
export const STAND_BOUNDS = {
  tripod: [0.15, 0.85, 0.19],
  light_stand: [0.13, 1.01, 0.12],
} as const satisfies Partial<Record<Category, readonly [number, number, number]>>;

/**
 * Pegboard body in its local frame (z = 0 is the peg hang line, the wall is at -depth/2 = -0.1): battens on the wall,
 * the board in front of them, pegs reaching out to just past z = 0. Board spans y `bottom`…`top`.
 */
export const PEGBOARD = {
  batten: 0.02,
  thickness: 0.012,
  /** z of the board's front face. */
  boardFront: -FIXTURE_TYPES.pegboard.depth / 2 + 0.02 + 0.012,
  bottom: 1.03,
  top: FIXTURE_TYPES.pegboard.height,
  /** Peg rod radius and how far in front of the hang line its upturned tip stands. */
  pegR: 0.0045,
  pegTipZ: 0.03,
};

/** Overall bounding box [w, h, d] of a fixture body (a case's lid opens upright, as tall as the case is deep). */
export function fixtureBounds(type: FixtureType): [number, number, number] {
  const { width, depth, height } = FIXTURE_TYPES[type];
  return [width, type === 'case' ? height + depth : height, depth];
}

const EMPTY_SLOT_SIZES = Object.fromEntries(
  Object.values(FIXTURE_TYPES).map(({ type, width, depth, slotsPerLevel, levelZ, mount }) =>
    // Two rows in depth (stand box): each compartment is half the depth, minus the walls. A box compartment's ghost is
    // as tall as a standing tripod: a 0.25 m one would hide (and lose clicks) behind the walls.
    [type, [width / slotsPerLevel - 0.08, mount === 'stand' ? STAND_BOUNDS.tripod[1] : 0.25, levelZ ? depth / 2 - 0.04 : depth - 0.1] as const]),
) as Record<FixtureType, readonly [number, number, number]>;

/**
 * Hit/ghost box [w, h, d] for a slot with no asset assigned, sized to the fixture type's slot.
 * Returns a stable reference per type, so memoised outlines are not rebuilt on every render.
 */
export function emptySlotSize(type: FixtureType): readonly [number, number, number] {
  return EMPTY_SLOT_SIZES[type];
}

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
