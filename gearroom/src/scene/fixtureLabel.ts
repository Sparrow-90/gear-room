import { assetInSlot } from '../domain/selectors';
import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { Category, Fixture, FixtureType, GearState, Mount } from '../domain/types';
import { fixtureBounds } from './layout';
import { boundsFor, hangsDown } from './models';
import { labelFlipped, type Quarter } from './viewQuarter';

/** A fixture label as drawn in the scene: one convention for seed and user-entered names (stored text is untouched). */
export const fixtureDisplayLabel = (label: string): string => label.toLocaleUpperCase('pl-PL');

/**
 * Extra lift of a fixture's label above its height. A wall-mounted fixture's label stands on the front edge of the
 * footprint while the bar (hanger) or board (pegboard) lies further back, so in the isometric view the fixture would
 * otherwise run across the text. The box's label sits above its back wall, clear of the stands reaching above it.
 */
const LABEL_LIFT: Partial<Record<FixtureType, number>> = { hanger: 0.12, pegboard: 0.16, stand_box: 0.26 };
/** Gap between the fixture's top and its label's baseline. */
const LABEL_GAP = 0.06;

/** Fixtures whose label sits on the back edge of the footprint (above the back wall) instead of the front edge. */
const LABEL_AT_BACK: ReadonlySet<FixtureType> = new Set(['stand_box']);
/** Height of the label text (drei <Text fontSize>). */
const LABEL_TEXT_HEIGHT = 0.13;

/** Gap between a gear's top (or, below a hanging one, its bottom) and the centre of its attention diamond. */
const MARKER_GAP = 0.16;
/**
 * Vertical reach of an attention marker around its centre: the diamond (half height 0.1) and the „Wymaga uwagi” tag
 * centred on it (a fixed-size DOM box, about 22 px tall: half of it is 0.11 m of height at the default zoom 120).
 */
export const MARKER_REACH = 0.12;
/** Space kept between a marker and a label it would otherwise touch. */
const MARKER_CLEARANCE = 0.06;
/**
 * The label stands on the footprint's edge, the gear further in. In the isometric view (35.3° elevation, every fixture
 * at 45° to the view) a point 1 m closer to the camera appears as much lower as a point 0.5 m lower would.
 */
const DEPTH_DROP = 0.5;

/** Local z of a fixture's label: the front edge, or the back edge (LABEL_AT_BACK). Fixture3D mirrors it when flipped. */
export function labelEdgeZ(type: FixtureType): number {
  const [, , d] = fixtureBounds(type);
  return LABEL_AT_BACK.has(type) ? -d / 2 + 0.03 : d / 2;
}

/**
 * Vertical band a label with baseline `y` covers on screen, as heights over the footprint's centre line (where the gear
 * stands). The edge facing the camera (front, or the mirrored back when flipped) appears lower by DEPTH_DROP per metre.
 */
export function labelBand(type: FixtureType, y: number): [number, number] {
  const drop = labelEdgeZ(type) * DEPTH_DROP;
  return [y - drop, y - drop + LABEL_TEXT_HEIGHT];
}

/**
 * Vertical offset of the attention diamond's centre from the slot point. A hanging model (hook or peg slot) extends
 * down from the slot point: on the top row its diamond sits above the point (nothing hangs above it), on lower rows
 * below the model (above it hangs the row above's gear). Standing gear gets it above its top.
 */
export function attentionMarkerOffset(category: Category, mount: Mount, topRow: boolean): number {
  const [, h] = boundsFor(category, mount);
  if (!hangsDown(category, mount)) return h + MARKER_GAP;
  return topRow ? MARKER_GAP : -h - MARKER_GAP;
}

/** Heights (fixture-local, metres) of the attention diamonds drawn on the fixture's gear, lowest first. */
export function attentionMarkers(data: GearState, fixture: Fixture): number[] {
  const { levelHeights, levels, mount } = FIXTURE_TYPES[fixture.type];
  const ys: number[] = [];
  for (const slot of data.slots) {
    if (slot.fixtureId !== fixture.id) continue;
    const asset = assetInSlot(data, slot.id);
    if (asset?.status !== 'NEEDS_ATTENTION') continue;
    ys.push(levelHeights[slot.level - 1] + attentionMarkerOffset(asset.category, mount, slot.level === levels));
  }
  return ys.sort((a, b) => a - b);
}

/**
 * Baseline height of a fixture's label: above the fixture (see LABEL_LIFT). Where an attention marker on its gear
 * (`markers`, the diamonds' centres) would touch the label, the label rises just above that marker and its tag, so the
 * tag never covers it; markers well below or well above the label leave it in place.
 */
export function fixtureLabelY(type: FixtureType, markers: readonly number[] = []): number {
  const [, h] = fixtureBounds(type);
  let y = h + LABEL_GAP + (LABEL_LIFT[type] ?? 0);
  for (const marker of [...markers].sort((a, b) => a - b)) {
    const [lo, hi] = labelBand(type, y);
    const touches = marker + MARKER_REACH + MARKER_CLEARANCE > lo && marker - MARKER_REACH - MARKER_CLEARANCE < hi;
    if (touches) y += marker + MARKER_REACH + MARKER_CLEARANCE - lo;
  }
  return y;
}

/**
 * Side of its diamond the „Wymaga uwagi” tag takes: the side towards which the fixture's label rises on screen. The
 * label runs along the fixture at 30° in the isometric view; on its high side the tag stays clear of it, on the low
 * side the tag (about 100 px wide) would run into it. The label reads left to right (flipped when the fixture faces
 * away, see labelFlipped); it slopes down when its direction points towards the camera (azimuth 45° + q·90°).
 */
export function attentionTagSide(rotation: number, q: Quarter): 'left' | 'right' {
  const toCamera = Math.sin(((45 + q * 90 - rotation) * Math.PI) / 180);
  const slopesDown = labelFlipped(rotation, q) ? toCamera < 0 : toCamera > 0;
  return slopesDown ? 'left' : 'right';
}
