import { beforeEach, describe, expect, it, vi } from 'vitest'

const W = '11111111-1111-1111-1111-111111111111'
const h = vi.hoisted(() => {
  const state = { tables: {} as Record<string, { data: unknown; error: unknown }>, calls: [] as unknown[][], throws: false }
  const from = vi.fn((table: string) => {
    if (state.throws) throw new Error('boom')
    const b: Record<string, unknown> = {}
    for (const m of ['eq', 'is', 'gt', 'order', 'limit']) {
      b[m] = vi.fn((...a: unknown[]) => { state.calls.push([table, m, ...a]); return b })
    }
    b.select = vi.fn(() => b)
    b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
      Promise.resolve(state.tables[table] ?? { data: [], error: null }).then(res, rej)
    return b
  })
  return { state, from }
})
vi.mock('../auth/supabaseClient', () => ({ supabase: { from: h.from }, isDemoMode: () => false }))

import { loadTeamAdmin } from './loadTeamAdmin'

const ok = (data: unknown) => ({ data, error: null })
const future = () => new Date(Date.now() + 86_400_000).toISOString()
const past = () => new Date(Date.now() - 86_400_000).toISOString()

beforeEach(() => {
  h.state.calls = []
  h.state.throws = false
  h.state.tables = { invitations: ok([]), invite_links: ok([]) }
})

describe('loadTeamAdmin', () => {
  it('maps pending invitations and the active link', async () => {
    const exp = future()
    h.state.tables = {
      invitations: ok([{ id: 'i1', email: 'a@x.pl', role: 'member', expires_at: exp }]),
      invite_links: ok([{ token: 'tok', expires_at: exp }]),
    }
    const r = await loadTeamAdmin(W)
    expect(r).toEqual({
      ok: true,
      invitations: [{ id: 'i1', email: 'a@x.pl', role: 'member', expiresAt: exp }],
      link: { token: 'tok', expiresAt: exp },
    })
  })

  it('filters by workspace, pending status, not revoked, and orders by created_at', async () => {
    await loadTeamAdmin(W)
    const c = h.state.calls
    expect(c).toContainEqual(['invitations', 'eq', 'workspace_id', W])
    expect(c).toContainEqual(['invitations', 'eq', 'status', 'pending'])
    expect(c).toContainEqual(['invitations', 'order', 'created_at', { ascending: true }])
    expect(c).toContainEqual(['invite_links', 'eq', 'workspace_id', W])
    expect(c).toContainEqual(['invite_links', 'is', 'revoked_at', null])
  })

  it('skips expired invitations and expired links', async () => {
    h.state.tables = {
      invitations: ok([
        { id: 'old', email: 'o@x.pl', role: 'member', expires_at: past() },
        { id: 'new', email: 'n@x.pl', role: 'admin', expires_at: future() },
      ]),
      invite_links: ok([{ token: 'dead', expires_at: past() }]),
    }
    const r = await loadTeamAdmin(W)
    expect(r.ok && r.invitations.map((i) => i.id)).toEqual(['new'])
    expect(r.ok && r.link).toBeNull()
  })

  it('returns NETWORK on a query error or a throw', async () => {
    h.state.tables = { invitations: { data: null, error: { message: 'x' } }, invite_links: ok([]) }
    expect(await loadTeamAdmin(W)).toEqual({ ok: false, error: 'NETWORK' })
    h.state.throws = true
    expect(await loadTeamAdmin(W)).toEqual({ ok: false, error: 'NETWORK' })
  })
})
