export type AssetStatus = 'AVAILABLE' | 'CHECKED_OUT' | 'NEEDS_ATTENTION' | 'ARCHIVED';
export type Role = 'admin' | 'member';
export type Category = 'camera' | 'lens' | 'microphone' | 'wireless' | 'headphones' | 'light' | 'light_stand' | 'tripod' | 'battery' | 'recorder' | 'cable' | 'accessory';
export type FixtureType = 'shelf' | 'cabinet' | 'table' | 'case' | 'hanger' | 'pegboard' | 'stand_box';
/** Kind of a fixture's slots: gear rests on a board (`shelf`) hangs from a hook (`hook`) or from a pegboard peg (`peg`). */
export type Mount = 'shelf' | 'hook' | 'peg' | 'stand';
export interface User { id: string; name: string; role: Role; /** Online only; demo users have none. */ email?: string; /** Online only: `memberships.created_at` (when the person joined this studio). */ joinedAt?: string; /** Online only: one of the 90s pixel avatar presets; absent means initials. */ avatarKey?: string; /** Optional job title (max 40 code points); absent means none. Visible to teammates, set only by the person themselves. */ position?: string }
/** `x`, `z`: centre of the footprint in metres. Levels and slots per level come from `FIXTURE_TYPES[type]`. */
export interface Fixture { id: string; type: FixtureType; prefix: string; label: string; x: number; z: number; rotation: 0 | 90 | 180 | 270 }
export interface Slot { id: string; fixtureId: string; label: string; level: number; slotIndex: number }
export interface Asset { id: string; assetCode: string; name: string; category: Category; serial?: string; /** `null` only for ARCHIVED assets. */ homeSlotId: string | null; lastSlotId: string | null; status: AssetStatus; version: number }
export interface Loan { id: string; assetId: string; borrowerId: string | null; checkedOutAt: string; returnedAt?: string; returnSlotId?: string; note?: string; noteUpdatedAt?: string; noteUpdatedBy?: string | null }
export interface Issue { id: string; assetId: string; reporterId: string | null; description: string; status: 'OPEN' | 'RESOLVED'; createdAt: string; resolvedAt?: string }
export type EventAction =
  | 'CHECKOUT' | 'RETURN' | 'ISSUE_REPORTED' | 'ISSUE_RESOLVED'
  | 'LAYOUT_SAVED' | 'ASSET_CREATED' | 'ASSET_UPDATED' | 'ASSET_ARCHIVED' | 'LOAN_NOTE_UPDATED';
export interface ActivityEvent { id: string; assetId?: string; actorId: string | null; action: EventAction; occurredAt: string; operationId: string; payload?: Record<string, unknown> }
export interface GearState { users: User[]; fixtures: Fixture[]; slots: Slot[]; assets: Asset[]; loans: Loan[]; issues: Issue[]; events: ActivityEvent[]; layoutVersion: number; nextFixturePrefix: string }
export type RuleError = 'UNKNOWN_ASSET' | 'UNKNOWN_ISSUE' | 'NOT_AVAILABLE' | 'OPEN_ISSUE' | 'NO_ACTIVE_LOAN' | 'NOT_BORROWER' | 'NOT_ADMIN' | 'ACTIVE_LOAN' | 'SLOT_CHANGE_REQUIRES_ADMIN' | 'ISSUE_ALREADY_OPEN'
  | 'LAYOUT_CONFLICT' | 'INVALID_LAYOUT' | 'EMPTY_NAME' | 'UNKNOWN_SLOT' | 'SLOT_MOUNT_MISMATCH' | 'SLOT_OCCUPIED' | 'INVALID_INPUT';
export type RuleResult = { ok: true; state: GearState; duplicate?: boolean } | { ok: false; error: RuleError };
export interface OpContext { actorId: string; now: string; operationId: string; newId: () => string }
export type ReturnCondition = 'OK' | 'NEEDS_ATTENTION';
