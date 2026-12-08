import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('../auth/supabaseClient', () => ({ supabase: { rpc: h.rpc }, isDemoMode: () => false }))

import { callRpc } from './rpc'

beforeEach(() => h.rpc.mockReset())

describe('callRpc', () => {
  it('passes name and args and returns data on ok', async () => {
    h.rpc.mockResolvedValue({ data: { ok: true, asset_code: 'GR-0004' }, error: null })
    const r = await callRpc('create_asset', { p_name: 'x' })
    expect(h.rpc).toHaveBeenCalledWith('create_asset', { p_name: 'x' })
    expect(r).toEqual({ ok: true, data: { ok: true, asset_code: 'GR-0004' } })
  })
  it('forwards function errors', async () => {
    h.rpc.mockResolvedValue({ data: { ok: false, error: 'NOT_AVAILABLE' }, error: null })
    expect(await callRpc('checkout_asset', {})).toEqual({ ok: false, error: 'NOT_AVAILABLE' })
  })
  it('forwards issues of INVALID_LAYOUT', async () => {
    const issues = [{ code: 'OVERLAP' }]
    h.rpc.mockResolvedValue({ data: { ok: false, error: 'INVALID_LAYOUT', issues }, error: null })
    expect(await callRpc('save_layout', {})).toEqual({ ok: false, error: 'INVALID_LAYOUT', issues })
  })
  it('maps supabase-js errors to NETWORK', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'fetch failed' } })
    expect(await callRpc('x', {})).toEqual({ ok: false, error: 'NETWORK' })
  })
  it.each(['PGRST202', '42883', '40P01', '42501'])('maps the server-side error code %s to SERVER_ERROR, not NETWORK', async (code) => {
    h.rpc.mockResolvedValue({ data: null, error: { code, message: 'boom' } })
    expect(await callRpc('x', {})).toEqual({ ok: false, error: 'SERVER_ERROR' })
  })
  it('keeps an error without a known code as NETWORK', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { code: '', message: 'TypeError: Failed to fetch' } })
    expect(await callRpc('x', {})).toEqual({ ok: false, error: 'NETWORK' })
  })
  it('maps thrown transport errors to NETWORK', async () => {
    h.rpc.mockImplementationOnce(() => { throw new TypeError('fetch failed') })
    expect(await callRpc('x', {})).toEqual({ ok: false, error: 'NETWORK' })
  })
  it('maps a malformed response to NETWORK', async () => {
    h.rpc.mockResolvedValue({ data: null, error: null })
    expect(await callRpc('x', {})).toEqual({ ok: false, error: 'NETWORK' })
  })
})
