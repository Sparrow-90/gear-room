import { comparePrefix, FIXTURE_TYPES, footprint, nextPrefix, snapToGrid, slotsFor } from './fixtureTypes';
import { onWall } from './mounts';
import { ROOM } from './room';
import { event, fail, isAdmin, isDuplicate } from './ruleHelpers';
import type { Fixture, GearState, OpContext, RuleResult } from './types';

export type LayoutIssue =
  | { code: 'OVERLAP'; fixtureIds: [string, string] }
  | { code: 'OUT_OF_ROOM'; fixtureId: string }
  | { code: 'NOT_ON_WALL'; fixtureId: string }
  | { code: 'EMPTY_NAME'; fixtureId: string }
  | { code: 'DUPLICATE_NAME'; fixtureIds: string[] }
  | { code: 'REMOVED_WITH_ASSETS'; fixtureId: string; assetIds: string[] };

/** Ids of the fixtures an issue is about. */
export function issueFixtureIds(issue: LayoutIssue): string[] {
  return 'fixtureIds' in issue ? issue.fixtureIds : [issue.fixtureId];
}

/**
 * Problems of a draft layout against the saved state. Touching edges (fixture–fixture or fixture–wall) is allowed;
 * only an overlap with positive area or a footprint beyond the room counts. Names are compared trimmed,
 * duplicates case-insensitively. A hanger must hang on the back or left wall (`onWall`).
 * Issue order (mirrored by `save_layout`): per fixture in draft order OUT_OF_ROOM → NOT_ON_WALL → EMPTY_NAME; then
 * OVERLAP per pair (i < j); then DUPLICATE_NAME; then REMOVED_WITH_ASSETS per removed fixture.
 */
export function validateLayout(fixtures: Fixture[], s: GearState): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  const halfW = ROOM.width / 2;
  const halfD = ROOM.depth / 2;
  const rects = fixtures.map(footprint);

  fixtures.forEach((f, i) => {
    const r = rects[i];
    if (r.minX < -halfW || r.maxX > halfW || r.minZ < -halfD || r.maxZ > halfD) {
      issues.push({ code: 'OUT_OF_ROOM', fixtureId: f.id });
    }
    if (!onWall(f)) issues.push({ code: 'NOT_ON_WALL', fixtureId: f.id });
    if (!f.label.trim()) issues.push({ code: 'EMPTY_NAME', fixtureId: f.id });
  });

  for (let i = 0; i < fixtures.length; i++) {
    for (let j = i + 1; j < fixtures.length; j++) {
      const a = rects[i];
      const b = rects[j];
      if (a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ) {
        issues.push({ code: 'OVERLAP', fixtureIds: [fixtures[i].id, fixtures[j].id] });
      }
    }
  }

  const byName = new Map<string, string[]>();
  for (const f of fixtures) {
    const key = f.label.trim().toLowerCase();
    if (key) byName.set(key, [...(byName.get(key) ?? []), f.id]);
  }
  for (const ids of byName.values()) {
    if (ids.length > 1) issues.push({ code: 'DUPLICATE_NAME', fixtureIds: ids });
  }

  const kept = new Set(fixtures.map((f) => f.id));
  for (const removed of s.fixtures.filter((f) => !kept.has(f.id))) {
    // Occupancy counts home and last slot of non-ARCHIVED assets (spec decision 1).
    const slotIds = new Set(s.slots.filter((sl) => sl.fixtureId === removed.id).map((sl) => sl.id));
    const holds = (id: string | null) => id !== null && slotIds.has(id);
    const assetIds = s.assets.filter((a) => a.status !== 'ARCHIVED' && (holds(a.homeSlotId) || holds(a.lastSlotId))).map((a) => a.id);
    if (assetIds.length) issues.push({ code: 'REMOVED_WITH_ASSETS', fixtureId: removed.id, assetIds });
  }
  return issues;
}

const ROTATIONS: readonly number[] = [0, 90, 180, 270];

/**
 * Shape guard for a fixture from outside the domain (e.g. a future RPC): prefix A–Z only, a known type, an allowed
 * rotation, finite on-grid position and a string label. Runs before anything that indexes `FIXTURE_TYPES` or trims
 * the label.
 */
export function fixtureShapeValid(f: unknown): f is Fixture {
  if (!f || typeof f !== 'object') return false;
  const x = f as Record<string, unknown>;
  if (typeof x.prefix !== 'string' || !/^[A-Z]+$/.test(x.prefix)) return false;
  if (typeof x.type !== 'string' || !Object.hasOwn(FIXTURE_TYPES, x.type)) return false;
  if (typeof x.rotation !== 'number' || !ROTATIONS.includes(x.rotation)) return false;
  if (typeof x.x !== 'number' || typeof x.z !== 'number' || !Number.isFinite(x.x) || !Number.isFinite(x.z)) return false;
  if (typeof x.label !== 'string' || typeof x.id !== 'string') return false;
  const fx = f as Fixture;
  const snapped = snapToGrid(fx);
  return snapped.x === fx.x && snapped.z === fx.z;
}

/**
 * Identity guard for a draft (not a user-facing issue): every fixture passes `fixtureShapeValid`, unique ids, `id === F-${prefix}`, surviving fixtures keep
 * their saved type and prefix, and new fixtures use unique prefixes not below `nextFixturePrefix`, so slot ids never
 * collide or get reused.
 */
function identityValid(fixtures: Fixture[], s: GearState): boolean {
  const before = new Map(s.fixtures.map((f) => [f.id, f]));
  const ids = new Set<string>();
  const newPrefixes = new Set<string>();
  if (!fixtures.every(fixtureShapeValid)) return false;
  for (const f of fixtures) {
    if (ids.has(f.id) || f.id !== `F-${f.prefix}`) return false;
    ids.add(f.id);
    const old = before.get(f.id);
    if (old) {
      if (old.type !== f.type || old.prefix !== f.prefix) return false;
    } else {
      if (comparePrefix(f.prefix, s.nextFixturePrefix) < 0 || newPrefixes.has(f.prefix)) return false;
      newPrefixes.add(f.prefix);
    }
  }
  return true;
}

/**
 * Saves a draft layout (admin only). New fixtures carry provisional prefixes (≥ `nextFixturePrefix`), checked by
 * `identityValid`.
 * Surviving fixtures keep their slots (ids stay stable when moved or rotated), new ones get `slotsFor`, removed
 * ones lose theirs. `nextFixturePrefix` never moves backwards, so prefixes of deleted fixtures are not reused.
 * A draft equal to the saved layout (labels compared trimmed) is a no-op: `ok` with the same state, no event.
 */
export function saveLayout(s: GearState, fixtures: Fixture[], expectedVersion: number, ctx: OpContext): RuleResult {
  if (isDuplicate(s, ctx)) return { ok: true, state: s, duplicate: true };
  if (!isAdmin(s, ctx.actorId)) return fail('NOT_ADMIN');
  if (expectedVersion !== s.layoutVersion) return fail('LAYOUT_CONFLICT');
  if (!identityValid(fixtures, s) || validateLayout(fixtures, s).length) return fail('INVALID_LAYOUT');

  const saved = fixtures.map((f) => ({ ...f, label: f.label.trim() }));
  const before = new Map(s.fixtures.map((f) => [f.id, f]));
  const kept = new Set(saved.map((f) => f.id));
  const added = saved.filter((f) => !before.has(f.id)).map((f) => f.id);
  const removed = s.fixtures.filter((f) => !kept.has(f.id)).map((f) => f.id);
  const moved = saved
    .filter((f) => {
      const old = before.get(f.id);
      return old && (old.x !== f.x || old.z !== f.z || old.rotation !== f.rotation);
    })
    .map((f) => f.id);
  const renamed = saved.filter((f) => before.has(f.id) && before.get(f.id)!.label !== f.label).map((f) => f.id);
  // Nothing changed: no event, no version bump (same rule as a no-op updateAsset).
  if (!added.length && !removed.length && !moved.length && !renamed.length) return { ok: true, state: s };

  const slots = saved.flatMap((f) => (before.has(f.id) ? s.slots.filter((sl) => sl.fixtureId === f.id) : slotsFor(f)));

  let next = s.nextFixturePrefix;
  for (const f of saved) {
    const candidate = nextPrefix(f.prefix);
    if (comparePrefix(candidate, next) > 0) next = candidate;
  }

  return {
    ok: true,
    state: {
      ...s,
      fixtures: saved,
      slots,
      layoutVersion: s.layoutVersion + 1,
      nextFixturePrefix: next,
      events: [...s.events, event(ctx, 'LAYOUT_SAVED', undefined, { added, removed, moved, renamed })],
    },
  };
}
