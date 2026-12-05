import { NOTE_MAX, noteLength, normalizeNote } from './loanNote';
import { slotAccepts } from './mounts';
import { occupiedSlotIds } from './occupancy';
import { event, fail, isAdmin, isDuplicate, patchAsset } from './ruleHelpers';
import type { GearState, Issue, Loan, OpContext, ReturnCondition, RuleResult } from './types';

export function activeLoan(s: GearState, assetId: string): Loan | undefined {
  return s.loans.find((l) => l.assetId === assetId && !l.returnedAt);
}

export function openIssue(s: GearState, assetId: string): Issue | undefined {
  return s.issues.find((i) => i.assetId === assetId && i.status === 'OPEN');
}

export function checkout(s: GearState, assetId: string, ctx: OpContext, rawNote?: string): RuleResult {
  const note = normalizeNote(rawNote);
  if (note !== undefined && noteLength(note) > NOTE_MAX) return fail('INVALID_INPUT');
  if (isDuplicate(s, ctx)) return { ok: true, state: s, duplicate: true };
  const asset = s.assets.find((a) => a.id === assetId);
  if (!asset) return fail('UNKNOWN_ASSET');
  if (asset.status === 'ARCHIVED') return fail('NOT_AVAILABLE');
  if (openIssue(s, assetId)) return fail('OPEN_ISSUE');
  if (asset.status !== 'AVAILABLE') return fail('NOT_AVAILABLE');
  const loan: Loan = {
    id: ctx.newId(), assetId, borrowerId: ctx.actorId, checkedOutAt: ctx.now,
    ...(note !== undefined ? { note, noteUpdatedAt: ctx.now, noteUpdatedBy: ctx.actorId } : {}),
  };
  return {
    ok: true,
    state: {
      ...s,
      assets: patchAsset(s, assetId, { status: 'CHECKED_OUT', lastSlotId: null }),
      loans: [...s.loans, loan],
      events: [...s.events, event(ctx, 'CHECKOUT', assetId, note !== undefined ? { note } : undefined)],
    },
  };
}

/** Sets or clears (empty text) the note of the asset's active loan; borrower or admin. Same check order as the RPC. */
export function setLoanNote(s: GearState, assetId: string, rawNote: string, ctx: OpContext): RuleResult {
  const note = normalizeNote(rawNote);
  if (note !== undefined && noteLength(note) > NOTE_MAX) return fail('INVALID_INPUT');
  if (isDuplicate(s, ctx)) return { ok: true, state: s, duplicate: true };
  if (!s.assets.some((a) => a.id === assetId)) return fail('UNKNOWN_ASSET');
  const loan = activeLoan(s, assetId);
  if (!loan) return fail('NO_ACTIVE_LOAN');
  if (loan.borrowerId !== ctx.actorId && !isAdmin(s, ctx.actorId)) return fail('NOT_BORROWER');
  if (loan.note === note) return { ok: true, state: s };
  const { note: _old, ...rest } = loan;
  const updated: Loan = { ...rest, ...(note !== undefined ? { note } : {}), noteUpdatedAt: ctx.now, noteUpdatedBy: ctx.actorId };
  return {
    ok: true,
    state: {
      ...s,
      loans: s.loans.map((l) => (l.id === loan.id ? updated : l)),
      events: [...s.events, event(ctx, 'LOAN_NOTE_UPDATED', assetId, { loanId: loan.id, before: loan.note ?? null, after: note ?? null })],
    },
  };
}

export function returnAsset(
  s: GearState,
  assetId: string,
  opts: { condition: ReturnCondition; note?: string; slotId?: string },
  ctx: OpContext,
): RuleResult {
  if (isDuplicate(s, ctx)) return { ok: true, state: s, duplicate: true };
  const asset = s.assets.find((a) => a.id === assetId);
  if (!asset) return fail('UNKNOWN_ASSET');
  const loan = activeLoan(s, assetId);
  if (!loan) return fail('NO_ACTIVE_LOAN');
  const admin = isAdmin(s, ctx.actorId);
  if (loan.borrowerId !== ctx.actorId && !admin) return fail('NOT_BORROWER');
  const slotId = opts.slotId ?? asset.homeSlotId;
  if (slotId !== asset.homeSlotId) {
    if (!admin) return fail('SLOT_CHANGE_REQUIRES_ADMIN');
    // Ruling R3: a different return slot must exist, take the asset's category and be free (home/last of no other
    // non-ARCHIVED asset). Order as in catalog's checkSlot: UNKNOWN_SLOT → SLOT_MOUNT_MISMATCH → SLOT_OCCUPIED.
    if (!slotId || !s.slots.some((sl) => sl.id === slotId)) return fail('UNKNOWN_SLOT');
    if (!slotAccepts(s, slotId, asset.category)) return fail('SLOT_MOUNT_MISMATCH');
    if (occupiedSlotIds(s, assetId).has(slotId)) return fail('SLOT_OCCUPIED');
  }

  const note = opts.note?.trim();
  const existing = openIssue(s, assetId);
  const createIssue = opts.condition === 'NEEDS_ATTENTION' && !existing;
  const issues = createIssue
    ? [...s.issues, { id: ctx.newId(), assetId, reporterId: ctx.actorId, description: note || 'Zgłoszono przy zwrocie', status: 'OPEN' as const, createdAt: ctx.now }]
    : s.issues;
  const needsAttention = opts.condition === 'NEEDS_ATTENTION' || !!existing;
  const payload: Record<string, unknown> = { condition: opts.condition, slotId };
  if (loan.borrowerId !== ctx.actorId) payload.onBehalfOf = loan.borrowerId;
  if (opts.condition === 'NEEDS_ATTENTION' && existing && note) payload.note = note;

  return {
    ok: true,
    state: {
      ...s,
      assets: patchAsset(s, assetId, { status: needsAttention ? 'NEEDS_ATTENTION' : 'AVAILABLE', lastSlotId: slotId }),
      loans: s.loans.map((l) => (l.id === loan.id ? { ...l, returnedAt: ctx.now, returnSlotId: slotId ?? undefined } : l)),
      issues,
      events: [...s.events, event(ctx, 'RETURN', assetId, payload)],
    },
  };
}

export function reportIssue(s: GearState, assetId: string, rawDescription: string, ctx: OpContext): RuleResult {
  if (isDuplicate(s, ctx)) return { ok: true, state: s, duplicate: true };
  const description = rawDescription.trim() || 'Zgłoszono usterkę';
  const asset = s.assets.find((a) => a.id === assetId);
  if (!asset) return fail('UNKNOWN_ASSET');
  if (asset.status === 'ARCHIVED') return fail('NOT_AVAILABLE');
  if (openIssue(s, assetId)) return fail('ISSUE_ALREADY_OPEN');
  const issue: Issue = { id: ctx.newId(), assetId, reporterId: ctx.actorId, description, status: 'OPEN', createdAt: ctx.now };
  return {
    ok: true,
    state: {
      ...s,
      assets: patchAsset(s, assetId, asset.status === 'AVAILABLE' ? { status: 'NEEDS_ATTENTION' } : {}),
      issues: [...s.issues, issue],
      events: [...s.events, event(ctx, 'ISSUE_REPORTED', assetId, { issueId: issue.id, description })],
    },
  };
}

export function resolveIssue(s: GearState, issueId: string, ctx: OpContext): RuleResult {
  if (isDuplicate(s, ctx)) return { ok: true, state: s, duplicate: true };
  const issue = s.issues.find((i) => i.id === issueId);
  if (!issue) return fail('UNKNOWN_ISSUE');
  if (!isAdmin(s, ctx.actorId)) return fail('NOT_ADMIN');
  // Archiving auto-resolves the open issue; nothing may bring an ARCHIVED asset back (spec decision 3).
  if (s.assets.find((a) => a.id === issue.assetId)?.status === 'ARCHIVED') return fail('NOT_AVAILABLE');
  if (issue.status !== 'OPEN') return fail('UNKNOWN_ISSUE');
  if (activeLoan(s, issue.assetId)) return fail('ACTIVE_LOAN');
  return {
    ok: true,
    state: {
      ...s,
      assets: patchAsset(s, issue.assetId, { status: 'AVAILABLE' }),
      issues: s.issues.map((i) => (i.id === issueId ? { ...i, status: 'RESOLVED' as const, resolvedAt: ctx.now } : i)),
      events: [...s.events, event(ctx, 'ISSUE_RESOLVED', issue.assetId, { issueId })],
    },
  };
}
