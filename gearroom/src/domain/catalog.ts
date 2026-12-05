import { CATEGORIES } from './categories';
import { slotAccepts } from './mounts';
import { occupiedSlotIds } from './occupancy';
import { activeLoan, openIssue } from './rules';
import { event, fail, isAdmin, isDuplicate, patchAsset } from './ruleHelpers';
import type { Asset, Category, GearState, OpContext, RuleError, RuleResult } from './types';

export interface NewAsset { name: string; category: Category; serial?: string; homeSlotId: string }
export type AssetPatch = Partial<Pick<Asset, 'name' | 'category' | 'serial' | 'homeSlotId'>>;

/** `GR-` + 4 digits: highest existing code + 1. ARCHIVED assets count, so codes are never reused. */
export function nextAssetCode(s: GearState): string {
  const max = s.assets.reduce((m, a) => {
    const match = /^GR-(\d+)$/.exec(a.assetCode);
    return match ? Math.max(m, Number(match[1])) : m;
  }, 0);
  return `GR-${String(max + 1).padStart(4, '0')}`;
}

const isCategory = (c: unknown): c is Category => CATEGORIES.some((x) => x.value === c);

/**
 * Target slot must exist, be of a kind `category` may sit in, and be free (home/last of no other non-ARCHIVED asset).
 * Order (mirrored by the RPCs): UNKNOWN_SLOT → SLOT_MOUNT_MISMATCH → SLOT_OCCUPIED.
 */
function checkSlot(s: GearState, slotId: string | null, category: Category, exceptAssetId?: string): RuleError | undefined {
  if (!slotId || !s.slots.some((sl) => sl.id === slotId)) return 'UNKNOWN_SLOT';
  if (!slotAccepts(s, slotId, category)) return 'SLOT_MOUNT_MISMATCH';
  if (occupiedSlotIds(s, exceptAssetId).has(slotId)) return 'SLOT_OCCUPIED';
  return undefined;
}

export function createAsset(s: GearState, input: NewAsset, ctx: OpContext): RuleResult {
  if (isDuplicate(s, ctx)) return { ok: true, state: s, duplicate: true };
  if (!isAdmin(s, ctx.actorId)) return fail('NOT_ADMIN');
  if (!isCategory(input.category)) return fail('INVALID_INPUT');
  const name = input.name.trim();
  if (!name) return fail('EMPTY_NAME');
  const slotError = checkSlot(s, input.homeSlotId, input.category);
  if (slotError) return fail(slotError);

  const serial = input.serial?.trim();
  const asset: Asset = {
    id: ctx.newId(), assetCode: nextAssetCode(s), name, category: input.category, ...(serial ? { serial } : {}),
    homeSlotId: input.homeSlotId, lastSlotId: input.homeSlotId, status: 'AVAILABLE', version: 1,
  };
  return {
    ok: true,
    state: {
      ...s,
      assets: [...s.assets, asset],
      events: [...s.events, event(ctx, 'ASSET_CREATED', asset.id, { assetCode: asset.assetCode, homeSlotId: asset.homeSlotId })],
    },
  };
}

/**
 * Edits name, category, serial and home slot. An empty serial removes it. Moving home also moves `lastSlotId` unless
 * checked out. A moved home is checked against the new category (`checkSlot`); a category change that keeps the home
 * slot fails with SLOT_MOUNT_MISMATCH when that slot does not take the new category.
 */
export function updateAsset(s: GearState, assetId: string, patch: AssetPatch, ctx: OpContext): RuleResult {
  if (isDuplicate(s, ctx)) return { ok: true, state: s, duplicate: true };
  if (!isAdmin(s, ctx.actorId)) return fail('NOT_ADMIN');
  const asset = s.assets.find((a) => a.id === assetId);
  if (!asset) return fail('UNKNOWN_ASSET');
  if (asset.status === 'ARCHIVED') return fail('NOT_AVAILABLE');
  if (patch.category !== undefined && !isCategory(patch.category)) return fail('INVALID_INPUT');

  const next: Asset = { ...asset };
  if (patch.name !== undefined) {
    next.name = patch.name.trim();
    if (!next.name) return fail('EMPTY_NAME');
  }
  if (patch.category !== undefined) next.category = patch.category;
  if ('serial' in patch) {
    const serial = patch.serial?.trim();
    if (serial) next.serial = serial;
    else delete next.serial;
  }
  if (patch.homeSlotId !== undefined && patch.homeSlotId !== asset.homeSlotId) {
    const slotError = checkSlot(s, patch.homeSlotId, next.category, assetId);
    if (slotError) return fail(slotError);
    next.homeSlotId = patch.homeSlotId;
    if (asset.status !== 'CHECKED_OUT') next.lastSlotId = patch.homeSlotId;
  } else if (next.category !== asset.category && asset.homeSlotId && !slotAccepts(s, asset.homeSlotId, next.category)) {
    // Every category has one mount kind, so lastSlotId fits whenever home does, except for a CHECKED_OUT asset whose
    // category and home change together: its lastSlotId keeps the old kind until the return resets it (temporary).
    return fail('SLOT_MOUNT_MISMATCH');
  }

  const changes = (['name', 'category', 'serial', 'homeSlotId'] as const).filter((k) => next[k] !== asset[k]);
  // Ruling R4: a patch with no effective change is a no-op (no event, no version bump).
  if (!changes.length) return { ok: true, state: s };
  return {
    ok: true,
    state: {
      ...s,
      assets: s.assets.map((a) => (a.id === assetId ? { ...next, version: a.version + 1 } : a)),
      events: [...s.events, event(ctx, 'ASSET_UPDATED', assetId, { changes })],
    },
  };
}

/** Retires an asset: frees its slot (home and last become null) and auto-resolves an open issue (spec decisions 2–3). */
export function archiveAsset(s: GearState, assetId: string, ctx: OpContext): RuleResult {
  if (isDuplicate(s, ctx)) return { ok: true, state: s, duplicate: true };
  if (!isAdmin(s, ctx.actorId)) return fail('NOT_ADMIN');
  const asset = s.assets.find((a) => a.id === assetId);
  if (!asset) return fail('UNKNOWN_ASSET');
  if (asset.status === 'ARCHIVED') return fail('NOT_AVAILABLE');
  if (asset.status === 'CHECKED_OUT' || activeLoan(s, assetId)) return fail('ACTIVE_LOAN');

  const issue = openIssue(s, assetId);
  const payload: Record<string, unknown> = { formerSlotId: asset.homeSlotId };
  if (issue) payload.resolvedIssueId = issue.id;
  return {
    ok: true,
    state: {
      ...s,
      assets: patchAsset(s, assetId, { status: 'ARCHIVED', homeSlotId: null, lastSlotId: null }),
      issues: issue
        ? s.issues.map((i) => (i.id === issue.id ? { ...i, status: 'RESOLVED' as const, resolvedAt: ctx.now } : i))
        : s.issues,
      events: [...s.events, event(ctx, 'ASSET_ARCHIVED', assetId, payload)],
    },
  };
}
