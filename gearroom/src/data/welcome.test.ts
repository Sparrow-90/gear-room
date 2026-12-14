import { beforeEach, describe, expect, it, vi } from 'vitest'

const callRpc = vi.fn()
let throwing = false
// A plain wrapper: a rejecting vi.fn() result is reported as an unhandled rejection by vitest itself.
vi.mock('./rpc', () => ({
  callRpc: (...a: unknown[]) => (throwing ? Promise.reject(new Error('boom')) : callRpc(...a)),
}))

import { fetchWelcomed, markWelcomed } from './welcome'

beforeEach(() => {
  callRpc.mockReset()
  throwing = false
})

describe('fetchWelcomed', () => {
  it('maps welcomed:false to false', async () => {
    callRpc.mockResolvedValue({ ok: true, data: { ok: true, welcomed: false } })
    expect(await fetchWelcomed()).toBe(false)
    expect(callRpc).toHaveBeenCalledWith('my_welcome_state', {})
  })
  it('maps welcomed:true to true', async () => {
    callRpc.mockResolvedValue({ ok: true, data: { ok: true, welcomed: true } })
    expect(await fetchWelcomed()).toBe(true)
  })
  it.each(['NOT_MEMBER', 'NETWORK'])('maps %s to null', async (error) => {
    callRpc.mockResolvedValue({ ok: false, error })
    expect(await fetchWelcomed()).toBeNull()
  })
  it('maps a malformed answer to null', async () => {
    callRpc.mockResolvedValue({ ok: true, data: { ok: true } })
    expect(await fetchWelcomed()).toBeNull()
  })
})

describe('markWelcomed', () => {
  it('calls mark_welcomed', async () => {
    callRpc.mockResolvedValue({ ok: true, data: { ok: true } })
    await markWelcomed()
    expect(callRpc).toHaveBeenCalledWith('mark_welcomed', {})
  })
  it('swallows errors', async () => {
    throwing = true
    await expect(markWelcomed()).resolves.toBeUndefined()
  })
})
