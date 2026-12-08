import { wallSearchOrder, type Quarter } from '../domain/viewQuarter';

/**
 * The 3D view turns in 90° steps („Obróć widok w lewo/w prawo”). Quarter 0 is the default view (camera above the
 * front-right corner, back and left walls drawn); each ⟳ step turns the room clockwise on screen, i.e. moves the
 * camera a quarter turn counter-clockwise seen from above (azimuth + 90°). View state only: never saved.
 */
export type { Quarter };
export type Wall = 'back' | 'left' | 'front' | 'right';

/** Walls in the order the camera's far corner sweeps them: back (-z), left (-x), front (+z), right (+x). */
const WALLS: readonly Wall[] = ['back', 'left', 'front', 'right'];

/** The quarter after one ⟳ (`1`) or ⟲ (`-1`) step. */
export const nextQuarter = (q: Quarter, dir: 1 | -1): Quarter => ((q + dir + 4) % 4) as Quarter;

/**
 * Camera turn (radians about the vertical axis, + = azimuth up) from quarter `from` to `to`, the short way round:
 * one step is ±90°, two steps are 180° (sign irrelevant).
 */
export const quarterTurnAngle = (from: Quarter, to: Quarter): number => ((((to - from + 6) % 4) - 2) * Math.PI) / 2;

/** The two adjacent walls farthest from the camera in quarter `q` (the near two are cut away). */
export const visibleWalls = (q: Quarter): Wall[] => [WALLS[q], WALLS[(q + 1) % 4]];

/**
 * A wall-mounted fixture (rotation 0 back, 90 left, 180 front, 270 right) stands on a wall that is cut away in quarter
 * `q`, i.e. between the camera and the room. Uses the domain's rotation order (visible pair first).
 */
export function isNearWall(rotation: number, q: Quarter): boolean {
  const order: number[] = wallSearchOrder(q);
  const i = order.indexOf(rotation);
  return i >= 2;
}

/** Camera azimuth (radians, three.js OrbitControls convention: atan2(x, z)) of the quarter's centre view. */
export const quarterAzimuth = (q: Quarter, defaultAzimuth: number): number => defaultAzimuth + (q * Math.PI) / 2;

/**
 * A fixture label is written on the fixture's front (local +z, world azimuth = `rotation`). It is turned to read from
 * the back when that front points away from the camera of quarter `q` (centre azimuth 45° + q·90°); otherwise the
 * text would read mirrored.
 */
export function labelFlipped(rotation: number, q: Quarter): boolean {
  const diff = (((rotation - (45 + q * 90)) % 360) + 540) % 360 - 180;
  return Math.abs(diff) > 90;
}

/**
 * `p` turned about the room centre (vertical axis) by the quarter's angle, the way the camera turns: a point set up for
 * the default view (e.g. the key light) gives the same picture in every quarter.
 */
export function turnAboutCentre([x, y, z]: readonly [number, number, number], q: Quarter): [number, number, number] {
  const a = (q * Math.PI) / 2;
  const [cos, sin] = [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
  return [x * cos + z * sin, y, -x * sin + z * cos];
}
