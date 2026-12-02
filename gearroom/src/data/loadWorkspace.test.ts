import { beforeEach, describe, expect, it, vi } from 'vitest'

const W = '11111111-1111-1111-1111-111111111111'
const h = vi.hoisted(() => {
  const state = { tables: {} as Record<string, { data: unknown; error: unknown }>, calls: [] as unknown[][] }
  const from = vi.fn((table: string) => {
    const b: Record<string, unknown> = {}
    const result = () => state.tables[table] ?? { data: [], error: null }
    b.select = vi.fn(() => b)
    b.eq = vi.fn((...a: unknown[]) => { state.calls.push([table, 'eq', ...a]); return b })
    b.order = vi.fn((...a: unknown[]) => { state.calls.push([table, 'order', ...a]); return b })
    b.limit = vi.fn((...a: unknown[]) => { state.calls.push([table, 'limit', ...a]); return b })
    b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(result()).then(res, rej)
    return b
  })
  return { state, from }
})
vi.mock('../auth/supabaseClient', () => ({ supabase: { from: h.from }, isDemoMode: () => false }))

import { loadWorkspace } from './loadWorkspace'

const ok = (data: unknown) => ({ data, error: null })
const slot = (l: number, i: number) => ({ workspace_id: W, id: `A-${l}-${i}`, fixture_id: 'F-A', label: `A·${l}·${i}`, level: l, slot_index: i })
const asset = (n: number) => ({
  id: `a${n}`, workspace_id: W, asset_code: `GR-000${n}`, name: `n${n}`, category: 'lens', serial: null,
  home_slot_id: 'A-1-1', last_slot_id: 'A-1-1', status: 'AVAILABLE', version: 1,
})
const ev = (id: string, at: string) => ({ id, workspace_id: W, asset_id: null, actor_id: 'u', action: 'LAYOUT_SAVED', occurred_at: at, operation_id: id, payload: null })

beforeEach(() => {
  h.state.calls = []
  h.from.mockClear()
  h.state.tables = {
    rooms: ok([{ workspace_id: W, layout_version: 1, next_fixture_prefix: 'B' }]),
    fixtures: ok([{ workspace_id: W, id: 'F-A', type: 'shelf', prefix: 'A', label: 'REGAŁ A', x: -1, z: -2.75, rotation: 0 }]),
    slots: ok([slot(1, 1)]),
    assets: ok([asset(3), asset(1), asset(2)]),
    loans: ok([]), issues: ok([]),
    // newest first, as requested from the DB
    activity_events: ok([ev('e2', '2026-12-02T10:00:00Z'), ev('e1', '2026-12-01T10:00:00Z')]),
    memberships: ok([{ user_id: 'u1', role: 'admin', profiles: { display_name: 'Mateusz' } }]),
  }
})

describe('loadWorkspace', () => {
  it('returns mapped state with 3 assets', async () => {
    const r = await loadWorkspace(W)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.state.assets.map((a) => a.assetCode)).toEqual(['GR-0001', 'GR-0002', 'GR-0003'])
    expect(r.state.users).toEqual([{ id: 'u1', name: 'Mateusz', role: 'admin' }])
    expect(r.state.events.map((e) => e.id)).toEqual(['e1', 'e2'])
    expect(r.state.layoutVersion).toBe(1)
  })
  it('filters by workspace_id and limits events to the latest 500', async () => {
    await loadWorkspace(W)
    expect(h.state.calls).toContainEqual(['assets', 'eq', 'workspace_id', W])
    expect(h.state.calls).toContainEqual(['activity_events', 'order', 'occurred_at', { ascending: false }])
    expect(h.state.calls).toContainEqual(['activity_events', 'limit', 500])
  })
  it('returns NETWORK when one query errors', async () => {
    h.state.tables.loans = { data: null, error: { message: 'boom' } }
    expect(await loadWorkspace(W)).toEqual({ ok: false, error: 'NETWORK' })
  })
  it('returns NETWORK when the room row is missing', async () => {
    h.state.tables.rooms = ok([])
    expect(await loadWorkspace(W)).toEqual({ ok: false, error: 'NETWORK' })
  })
  it('returns NETWORK when a query throws', async () => {
    h.from.mockImplementationOnce(() => { throw new TypeError('fetch failed') })
    expect(await loadWorkspace(W)).toEqual({ ok: false, error: 'NETWORK' })
  })
})
