import { beforeEach, describe, expect, it, vi } from 'vitest'

const W = '11111111-1111-1111-1111-111111111111'
const U = '22222222-2222-2222-2222-222222222222'
const h = vi.hoisted(() => {
  const state = { result: { data: [], error: null } as { data: unknown; error: unknown }, calls: [] as unknown[][], throws: false }
  const from = vi.fn((table: string) => {
    if (state.throws) throw new Error('boom')
    const b: Record<string, unknown> = {}
    for (const m of ['eq', 'order', 'limit', 'select']) {
      b[m] = vi.fn((...a: unknown[]) => { state.calls.push([table, m, ...a]); return b })
    }
    b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(state.result).then(res, rej)
    return b
  })
  return { state, from }
})
vi.mock('../auth/supabaseClient', () => ({ supabase: { from: h.from }, isDemoMode: () => false }))

import { loadMemberHistory } from './loadMemberHistory'

beforeEach(() => {
  h.state.calls = []
  h.state.throws = false
  h.state.result = { data: [], error: null }
})

describe('loadMemberHistory', () => {
  it('filters by workspace and borrower, sorts newest first, limits to 20, embeds the asset', async () => {
    await loadMemberHistory(W, U)
    const c = h.state.calls
    expect(c).toContainEqual(['loans', 'select', 'id, checked_out_at, returned_at, assets(name, asset_code)'])
    expect(c).toContainEqual(['loans', 'eq', 'workspace_id', W])
    expect(c).toContainEqual(['loans', 'eq', 'borrower_id', U])
    expect(c).toContainEqual(['loans', 'order', 'checked_out_at', { ascending: false }])
    expect(c).toContainEqual(['loans', 'order', 'id', { ascending: false }])
    expect(c).toContainEqual(['loans', 'limit', 20])
  })

  it('maps rows; a null returned_at becomes undefined', async () => {
    h.state.result = {
      data: [
        { id: 'l2', checked_out_at: '2026-12-02T10:00:00Z', returned_at: null, assets: { name: 'Sony FX3', asset_code: 'GR-0001' } },
        { id: 'l1', checked_out_at: '2026-12-01T10:00:00Z', returned_at: '2026-12-01T12:00:00Z', assets: { name: 'Lampa', asset_code: 'GR-0002' } },
      ],
      error: null,
    }
    expect(await loadMemberHistory(W, U)).toEqual({
      ok: true,
      entries: [
        { id: 'l2', assetName: 'Sony FX3', assetCode: 'GR-0001', checkedOutAt: '2026-12-02T10:00:00Z', returnedAt: undefined },
        { id: 'l1', assetName: 'Lampa', assetCode: 'GR-0002', checkedOutAt: '2026-12-01T10:00:00Z', returnedAt: '2026-12-01T12:00:00Z' },
      ],
    })
  })

  it('returns NETWORK on a query error, missing data or a throw', async () => {
    h.state.result = { data: null, error: { message: 'x' } }
    expect(await loadMemberHistory(W, U)).toEqual({ ok: false, error: 'NETWORK' })
    h.state.result = { data: null, error: null }
    expect(await loadMemberHistory(W, U)).toEqual({ ok: false, error: 'NETWORK' })
    h.state.throws = true
    expect(await loadMemberHistory(W, U)).toEqual({ ok: false, error: 'NETWORK' })
  })
})
