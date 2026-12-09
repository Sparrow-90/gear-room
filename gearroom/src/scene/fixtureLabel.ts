import { assetInSlot } from '../domain/selectors';
import { FIXTURE_TYPES } from '../domain/fixtureTypes';
import type { Category, Fixture, FixtureType, GearState, Mount } from '../domain/types';
import { fixtureBounds } from './layout';
import { boundsFor, hangsDown } from './models';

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

/** Gap between a gear's top (or, below a hanging one, its bottom) and the centre of its attention diamond. */
const MARKER_GAP = 0.16;
/** Half the height of the attention diamond (its octahedron is scaled 0.1 vertically). */
export const MARKER_HALF_HEIGHT = 0.1;
/**
 * Room kept between the diamond's top and the label's baseline. The „Wymaga uwagi” tag is a fixed-size DOM overlay
 * centred vertically on the diamond (about 22 px tall, i.e. 0.09 m at the default zoom 120), so this clears its upper
 * half plus a small margin.
 */
export const LABEL_CLEARANCE_MIN = 0.12;
/**
 * Screen drop of a point moved 1 m horizontally towards the isometric camera, per metre (sin of the 35.3° elevation).
 * The label stands on the footprint's edge, up to depth/2 closer to the camera than the gear, so it appears lower.
 */
const DEPTH_DROP = 0.58;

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

/**
 * Height (fixture-local, metres) of the highest attention diamond drawn on the fixture's gear, or undefined when no
 * gear on it needs attention.
 */
export function highestAttentionMarker(data: GearState, fixture: Fixture): number | undefined {
  const { levelHeights, levels, mount } = FIXTURE_TYPES[fixture.type];
  let top: number | undefined;
  for (const slot of data.slots) {
    if (slot.fixtureId !== fixture.id) continue;
    const asset = assetInSlot(data, slot.id);
    if (asset?.status !== 'NEEDS_ATTENTION') continue;
    const y = levelHeights[slot.level - 1] + attentionMarkerOffset(asset.category, mount, slot.level === levels);
    if (top === undefined || y > top) top = y;
  }
  return top;
}

/**
 * Baseline height of a fixture's label: above the fixture (see LABEL_LIFT) and, when gear on it needs attention, above
 * the highest attention diamond (`marker`, its centre) and its tag, so the tag never covers the label. The clearance
 * grows with the fixture's depth: the label on the footprint's edge appears lower on screen than the gear further in.
 */
export function fixtureLabelY(type: FixtureType, marker?: number): number {
  const [, h, d] = fixtureBounds(type);
  const base = h + LABEL_GAP + (LABEL_LIFT[type] ?? 0);
  if (marker === undefined) return base;
  return Math.max(base, marker + MARKER_HALF_HEIGHT + LABEL_CLEARANCE_MIN + (d / 2) * DEPTH_DROP);
}
