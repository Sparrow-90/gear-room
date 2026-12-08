/** The 3D view's quarter turn: 0 is the default view, each step is 90° (see scene/viewQuarter). View state only. */
export type Quarter = 0 | 1 | 2 | 3;

/**
 * Wall rotations (0 back, 90 left, 180 front, 270 right) in the order a new wall fixture should try them in quarter `q`:
 * the two walls visible in that view first (same pair as scene/viewQuarter `visibleWalls`), then the other two.
 */
export const wallSearchOrder = (q: Quarter): (0 | 90 | 180 | 270)[] =>
  [0, 1, 2, 3].map((i) => (((q + i) % 4) * 90) as 0 | 90 | 180 | 270);
