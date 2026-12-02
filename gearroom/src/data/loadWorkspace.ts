import { supabase } from '../auth/supabaseClient'
import type { GearState } from '../domain/types'
import { mapWorkspace, type RoomRow, type WorkspaceRows } from './mapRows'

export const EVENT_LIMIT = 500

export type LoadResult = { ok: true; state: GearState } | { ok: false; error: 'NETWORK' }

/** Loads one workspace in parallel. RLS restricts rows anyway; the `workspace_id` filter keeps queries explicit. */
export async function loadWorkspace(workspaceId: string): Promise<LoadResult> {
  if (!supabase) return { ok: false, error: 'NETWORK' }
  const db = supabase
  const table = (name: string, columns = '*') => db.from(name).select(columns).eq('workspace_id', workspaceId)
  try {
    const [room, fixtures, slots, assets, loans, issues, events, members] = await Promise.all([
      table('rooms'),
      table('fixtures'),
      table('slots'),
      table('assets'),
      table('loans'),
      table('issues'),
      table('activity_events').order('occurred_at', { ascending: false }).limit(EVENT_LIMIT),
      table('memberships', 'user_id, role, profiles(display_name)'),
    ])
    const results = [room, fixtures, slots, assets, loans, issues, events, members]
    if (results.some((r) => r.error)) return { ok: false, error: 'NETWORK' }
    const roomRow = (room.data as RoomRow[] | null)?.[0]
    if (!roomRow) return { ok: false, error: 'NETWORK' }
    const rows = {
      room: roomRow,
      fixtures: fixtures.data ?? [],
      slots: slots.data ?? [],
      assets: assets.data ?? [],
      loans: loans.data ?? [],
      issues: issues.data ?? [],
      events: events.data ?? [],
      members: members.data ?? [],
    } as unknown as WorkspaceRows
    return { ok: true, state: mapWorkspace(rows) }
  } catch {
    return { ok: false, error: 'NETWORK' }
  }
}
