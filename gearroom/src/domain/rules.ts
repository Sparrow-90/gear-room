import type {
  ActivityEvent, Asset, EventAction, GearState, Issue, Loan, OpContext, ReturnCondition, RuleError, RuleResult,
} from './types';

export function activeLoan(s: GearState, assetId: string): Loan | undefined {
  return s.loans.find((l) => l.assetId === assetId && !l.returnedAt);
}

export function openIssue(s: GearState, assetId: string): Issue | undefined {
  return s.issues.find((i) => i.assetId === assetId && i.status === 'OPEN');
}

const fail = (error: RuleError): RuleResult => ({ ok: false, error });
const isDuplicate = (s: GearState, ctx: OpContext) => s.events.some((e) => e.operationId === ctx.operationId);
const isAdmin = (s: GearState, actorId: string) => s.users.some((u) => u.id === actorId && u.role === 'admin');

function event(ctx: OpContext, action: EventAction, assetId: string, payload?: Record<string, unknown>): ActivityEvent {
  return {
    id: ctx.newId(), assetId, actorId: ctx.actorId, action, occurredAt: ctx.now, operationId: ctx.operationId,
    ...(payload ? { payload } : {}),
  };
}

function patchAsset(s: GearState, assetId: string, patch: Partial<Asset>): Asset[] {
  return s.assets.map((a) => (a.id === assetId ? { ...a, ...patch, version: a.version + 1 } : a));
}

export function checkout(s: GearState, assetId: string, ctx: OpContext): RuleResult {
  if (isDuplicate(s, ctx)) return { ok: true, state: s, duplicate: true };
  const asset = s.assets.find((a) => a.id === assetId);
  if (!asset) return fail('UNKNOWN_ASSET');
  if (openIssue(s, assetId)) return fail('OPEN_ISSUE');
  if (asset.status !== 'AVAILABLE') return fail('NOT_AVAILABLE');
  const loan: Loan = { id: ctx.newId(), assetId, borrowerId: ctx.actorId, checkedOutAt: ctx.now };
  return {
    ok: true,
    state: {
      ...s,
      assets: patchAsset(s, assetId, { status: 'CHECKED_OUT', lastSlotId: null }),
      loans: [...s.loans, loan],
      events: [...s.events, event(ctx, 'CHECKOUT', assetId)],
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
  if (slotId !== asset.homeSlotId && !admin) return fail('SLOT_CHANGE_REQUIRES_ADMIN');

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
  const issue = s.issues.find((i) => i.id === issueId && i.status === 'OPEN');
  if (!issue) return fail('UNKNOWN_ISSUE');
  if (!isAdmin(s, ctx.actorId)) return fail('NOT_ADMIN');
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
