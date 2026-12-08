import { supabase } from '../auth/supabaseClient'
import type { GearState } from '../domain/types'
import { mapWorkspace, type RoomRow, type WorkspaceRows } from './mapRows'

export const EVENT_LIMIT = 500
const PAGE = 1000

type Page = { data: unknown[] | null; error: unknown }

/** Reads every page (PostgREST truncates at max-rows) until a short page; query must have a stable order. */
async function fetchAll(page: (from: number, to: number) => PromiseLike<Page>): Promise<Page> {
  const all: unknown[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error || !data) return { data: null, error: error ?? new Error('no data') }
    all.push(...data)
    if (data.length < PAGE) return { data: all, error: null }
  }
}

export type LoadResult = { ok: true; state: GearState } | { ok: false; error: 'NETWORK' }

/** Loads one workspace in parallel. RLS restricts rows anyway; the `workspace_id` filter keeps queries explicit. */
export async function loadWorkspace(workspaceId: string): Promise<LoadResult> {
  if (!supabase) return { ok: false, error: 'NETWORK' }
  const db = supabase
  const table = (name: string, columns = '*') => db.from(name).select(columns).eq('workspace_id', workspaceId)
  const paged = (name: string, key: string, columns = '*', filter: (q: ReturnType<typeof table>) => ReturnType<typeof table> = (q) => q) =>
    fetchAll((from, to) => filter(table(name, columns)).order(key, { ascending: true }).range(from, to))
  try {
    const [room, fixtures, slots, assets, loans, issues, events, members] = await Promise.all([
      table('rooms'),
      paged('fixtures', 'id'),
      paged('slots', 'id'),
      paged('assets', 'id'),
      // Only what the app reads: the active loan and open issue of an asset.
      paged('loans', 'id', '*', (q) => q.is('returned_at', null)),
      paged('issues', 'id', '*', (q) => q.eq('status', 'OPEN')),
      table('activity_events').order('occurred_at', { ascending: false }).order('id', { ascending: false }).limit(EVENT_LIMIT),
      paged('memberships', 'user_id', 'user_id, role, created_at, profiles(display_name, email, avatar_key, position)'),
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
