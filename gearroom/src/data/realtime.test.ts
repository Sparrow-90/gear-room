import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Fake supabase client: channels record their `.on()` bindings and the `subscribe` status callback. */
const h = vi.hoisted(() => {
  type Binding = { type: string; filter: Record<string, string>; cb: (payload: unknown) => void }
  type FakeChannel = {
    topic: string
    bindings: Binding[]
    status: ((s: string, err?: Error) => void) | null
    on: (type: string, filter: Record<string, string>, cb: (payload: unknown) => void) => FakeChannel
    subscribe: (cb: (s: string, err?: Error) => void) => FakeChannel
  }
  const open: FakeChannel[] = []
  const make = (topic: string): FakeChannel => {
    const ch: FakeChannel = {
      topic: `realtime:${topic}`,
      bindings: [],
      status: null,
      on: (type, filter, cb) => { ch.bindings.push({ type, filter, cb }); return ch },
      subscribe: (cb) => { ch.status = cb; return ch },
    }
    return ch
  }
  const client = {
    channel: vi.fn((topic: string) => { const ch = make(topic); open.push(ch); return ch }),
    removeChannel: vi.fn(async (ch: FakeChannel) => { open.splice(open.indexOf(ch), 1); return 'ok' }),
    getChannels: vi.fn(() => [...open]),
  }
  return { open, client }
})
vi.mock('../auth/supabaseClient', () => ({ supabase: h.client, isDemoMode: () => false }))

import { subscribeWorkspace } from './realtime'

const WS = 'ws-1'
const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  h.open.length = 0
  vi.clearAllMocks()
})

describe('subscribeWorkspace', () => {
  it('tworzy jeden kanał workspace:{id}: 10 tabel z filtrem workspace_id i profiles/workspaces bez filtra, zdarzenia *', async () => {
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus: vi.fn() })
    await flush()
    expect(h.client.channel).toHaveBeenCalledTimes(1)
    expect(h.client.channel).toHaveBeenCalledWith(`workspace:${WS}`)
    const ch = h.open[0]
    expect(ch.bindings).toHaveLength(12)
    expect(ch.bindings.every((b) => b.type === 'postgres_changes' && b.filter.event === '*' && b.filter.schema === 'public')).toBe(true)
    const filtered = ch.bindings.filter((b) => b.filter.filter)
    expect(filtered.map((b) => b.filter.table).sort()).toEqual([
      'activity_events', 'assets', 'fixtures', 'invitations', 'invite_links', 'issues', 'loans', 'memberships', 'rooms', 'slots',
    ])
    expect(filtered.every((b) => b.filter.filter === `workspace_id=eq.${WS}`)).toBe(true)
    expect(ch.bindings.filter((b) => !b.filter.filter).map((b) => b.filter.table).sort()).toEqual(['profiles', 'workspaces'])
  })

  it('zdarzenie przekazuje tylko nazwę tabeli (zawartość wiersza nie jest czytana)', async () => {
    const onChange = vi.fn()
    subscribeWorkspace(WS, { onChange, onStatus: vi.fn() })
    await flush()
    const payload = new Proxy({}, { get: () => { throw new Error('payload read') } })
    h.open[0].bindings.find((b) => b.filter.table === 'slots')!.cb(payload)
    expect(onChange).toHaveBeenCalledWith('slots')
  })

  it('przekazuje statusy kanału', async () => {
    const onStatus = vi.fn()
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus })
    await flush()
    h.open[0].status!('SUBSCRIBED')
    h.open[0].status!('CHANNEL_ERROR', new Error('x'))
    expect(onStatus.mock.calls).toEqual([['SUBSCRIBED'], ['CHANNEL_ERROR']])
  })

  it('unsubscribe woła removeChannel i wycisza późniejsze zdarzenia i statusy (np. CLOSED po odejściu)', async () => {
    const onChange = vi.fn()
    const onStatus = vi.fn()
    const stop = subscribeWorkspace(WS, { onChange, onStatus })
    await flush()
    const ch = h.open[0]
    stop()
    stop()
    expect(h.client.removeChannel).toHaveBeenCalledTimes(1)
    expect(h.client.removeChannel).toHaveBeenCalledWith(ch)
    ch.bindings[0].cb({})
    ch.status!('CLOSED')
    expect(onChange).not.toHaveBeenCalled()
    expect(onStatus).not.toHaveBeenCalled()
  })

  it('unsubscribe przed utworzeniem kanału nie tworzy go wcale', async () => {
    const stop = subscribeWorkspace(WS, { onChange: vi.fn(), onStatus: vi.fn() })
    stop()
    await flush()
    expect(h.client.channel).not.toHaveBeenCalled()
  })

  it('kanał o tym samym temacie, który jeszcze się zamyka, jest najpierw usuwany (szybka zmiana konta)', async () => {
    const stop = subscribeWorkspace(WS, { onChange: vi.fn(), onStatus: vi.fn() })
    await flush()
    const old = h.open[0]
    // The leave is not acknowledged yet: the old channel is still registered under the same topic.
    let ack!: (v: string) => void
    h.client.removeChannel.mockImplementationOnce(() => new Promise((r) => { ack = r }))
    stop()
    const onChange = vi.fn()
    subscribeWorkspace(WS, { onChange, onStatus: vi.fn() })
    await flush()
    expect(h.client.channel).toHaveBeenCalledTimes(1)
    h.open.splice(h.open.indexOf(old), 1)
    ack('ok')
    await flush()
    expect(h.client.channel).toHaveBeenCalledTimes(2)
    expect(h.open[0]).not.toBe(old)
  })
})
