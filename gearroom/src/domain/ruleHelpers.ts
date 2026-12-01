import type { ActivityEvent, Asset, EventAction, GearState, OpContext, RuleError, RuleResult } from './types';

/** Shared building blocks of the domain rules (rules, layout, catalog). */
export const fail = (error: RuleError): RuleResult => ({ ok: false, error });
export const isDuplicate = (s: GearState, ctx: OpContext): boolean => s.events.some((e) => e.operationId === ctx.operationId);
export const isAdmin = (s: GearState, actorId: string): boolean => s.users.some((u) => u.id === actorId && u.role === 'admin');

/** Builds an activity event; `assetId` is omitted for events that concern no asset (e.g. LAYOUT_SAVED). */
export function event(ctx: OpContext, action: EventAction, assetId?: string, payload?: Record<string, unknown>): ActivityEvent {
  return {
    id: ctx.newId(), ...(assetId !== undefined ? { assetId } : {}), actorId: ctx.actorId, action, occurredAt: ctx.now,
    operationId: ctx.operationId, ...(payload ? { payload } : {}),
  };
}

/** Returns a new assets array with `patch` applied to one asset and its version bumped. */
export function patchAsset(s: GearState, assetId: string, patch: Partial<Asset>): Asset[] {
  return s.assets.map((a) => (a.id === assetId ? { ...a, ...patch, version: a.version + 1 } : a));
}
