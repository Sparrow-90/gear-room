import { comparePrefix } from '../domain/fixtureTypes'
import type {
  ActivityEvent, Asset, Fixture, GearState, Issue, Loan, Role, Slot, User,
} from '../domain/types'

/** Raw Supabase rows (snake_case, columns per 20261201000001_schema.sql). */
export interface RoomRow { workspace_id: string; layout_version: number; next_fixture_prefix: string }
export interface FixtureRow { workspace_id: string; id: string; type: string; prefix: string; label: string; x: number | string; z: number | string; rotation: number }
export interface SlotRow { workspace_id: string; id: string; fixture_id: string; label: string; level: number; slot_index: number }
export interface AssetRow {
  id: string; workspace_id: string; asset_code: string; name: string; category: string; serial: string | null
  home_slot_id: string | null; last_slot_id: string | null; status: string; version: number
}
export interface LoanRow { id: string; workspace_id: string; asset_id: string; borrower_id: string | null; checked_out_at: string; returned_at: string | null; return_slot_id: string | null; note?: string | null; note_updated_at?: string | null; note_updated_by?: string | null }
export interface IssueRow { id: string; workspace_id: string; asset_id: string; reporter_id: string | null; description: string; status: string; created_at: string; resolved_at: string | null }
export interface EventRow {
  id: string; workspace_id: string; asset_id: string | null; actor_id: string | null; action: string
  occurred_at: string; operation_id: string; payload: Record<string, unknown> | null
}
/** `memberships` (with `created_at`) joined with `profiles(display_name, email, avatar_key, position)`. */
export interface MemberRow { user_id: string; role: string; created_at?: string | null; profiles: { display_name: string; email?: string | null; avatar_key?: string | null; position?: string | null } | null }

export interface WorkspaceRows {
  room: RoomRow
  fixtures: FixtureRow[]
  slots: SlotRow[]
  assets: AssetRow[]
  loans: LoanRow[]
  issues: IssueRow[]
  events: EventRow[]
  members: MemberRow[]
}

const orUndef = <T>(v: T | null | undefined): T | undefined => (v ?? undefined)
const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export function mapWorkspace(rows: WorkspaceRows): GearState {
  const fixtures: Fixture[] = rows.fixtures
    .map((r) => ({
      id: r.id, type: r.type as Fixture['type'], prefix: r.prefix, label: r.label,
      x: Number(r.x), z: Number(r.z), rotation: r.rotation as Fixture['rotation'],
    }))
    .sort((a, b) => comparePrefix(a.prefix, b.prefix))
  const prefixOf = new Map(fixtures.map((f) => [f.id, f.prefix]))
  const slots: Slot[] = rows.slots
    .map((r) => ({ id: r.id, fixtureId: r.fixture_id, label: r.label, level: r.level, slotIndex: r.slot_index }))
    .sort((a, b) =>
      comparePrefix(prefixOf.get(a.fixtureId) ?? '', prefixOf.get(b.fixtureId) ?? '')
      || a.level - b.level || a.slotIndex - b.slotIndex)
  const assets: Asset[] = rows.assets
    .map((r) => {
      const a: Asset = {
        id: r.id, assetCode: r.asset_code, name: r.name, category: r.category as Asset['category'],
        homeSlotId: r.home_slot_id, lastSlotId: r.last_slot_id, status: r.status as Asset['status'], version: r.version,
      }
      if (r.serial != null) a.serial = r.serial
      return a
    })
    .sort((a, b) => byString(a.assetCode, b.assetCode))
  const loans: Loan[] = rows.loans.map((r) => {
    const l: Loan = {
      id: r.id, assetId: r.asset_id, borrowerId: r.borrower_id ?? null, checkedOutAt: r.checked_out_at,
      returnedAt: orUndef(r.returned_at), returnSlotId: orUndef(r.return_slot_id),
    }
    if (r.note != null) l.note = r.note
    if (r.note_updated_at != null) l.noteUpdatedAt = r.note_updated_at
    // note_updated_by NULL with a note timestamp = the author deleted their account
    if (r.note_updated_by != null) l.noteUpdatedBy = r.note_updated_by
    else if (r.note_updated_at != null) l.noteUpdatedBy = null
    return l
  })
  const issues: Issue[] = rows.issues.map((r) => ({
    id: r.id, assetId: r.asset_id, reporterId: r.reporter_id ?? null, description: r.description,
    status: r.status as Issue['status'], createdAt: r.created_at, resolvedAt: orUndef(r.resolved_at),
  }))
  const events: ActivityEvent[] = rows.events
    .map((r) => ({
      id: r.id, assetId: orUndef(r.asset_id), actorId: r.actor_id ?? null, action: r.action as ActivityEvent['action'],
      occurredAt: r.occurred_at, operationId: r.operation_id, payload: orUndef(r.payload),
    }))
    .sort((a, b) => byString(a.occurredAt, b.occurredAt) || byString(a.id, b.id))
  const users: User[] = rows.members.map((m) => {
    const u: User = { id: m.user_id, name: m.profiles?.display_name ?? '', role: m.role as Role }
    if (m.created_at) u.joinedAt = m.created_at
    if (m.profiles?.email) u.email = m.profiles.email
    if (m.profiles?.avatar_key) u.avatarKey = m.profiles.avatar_key
    if (m.profiles?.position) u.position = m.profiles.position
    return u
  })
  return {
    users, fixtures, slots, assets, loans, issues, events,
    layoutVersion: rows.room.layout_version, nextFixturePrefix: rows.room.next_fixture_prefix,
  }
}
