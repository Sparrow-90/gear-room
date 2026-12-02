import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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
    realtime: { disconnect: vi.fn(async () => undefined) },
  }
  return { open, client }
})
vi.mock('../auth/supabaseClient', () => ({ supabase: h.client, isDemoMode: () => false }))

import { subscribeWorkspace as subscribe } from './realtime'

// Every subscription is stopped after its test: a live one would still react to the window's offline/online events.
const stops: (() => void)[] = []
const subscribeWorkspace: typeof subscribe = (...args) => {
  const stop = subscribe(...args)
  stops.push(stop)
  return stop
}
afterEach(() => stops.splice(0).forEach((stop) => stop()))

const WS = 'ws-1'
type Ch = (typeof h.open)[number]
/** The server's postgres_changes result (realtime-js delivers it as a `system` message, separately from SUBSCRIBED). */
const system = (ch: Ch, status: 'ok' | 'error', extension = 'postgres_changes') =>
  ch.bindings.filter((b) => b.type === 'system').forEach((b) => b.cb({ extension, status, message: status, channel: ch.topic }))
/** Join acknowledged and the postgres_changes subscription confirmed: the channel is really live. */
const join = (ch: Ch) => {
  ch.status!('SUBSCRIBED')
  system(ch, 'ok')
}
const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  h.open.length = 0
  vi.clearAllMocks()
  window.__realtimeEvents = 0
})

describe('subscribeWorkspace', () => {
  it('tworzy jeden kanał workspace:{id} z jedną subskrypcją realtime_signals (INSERT i UPDATE, filtr workspace_id)', async () => {
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus: vi.fn() })
    await flush()
    expect(h.client.channel).toHaveBeenCalledTimes(1)
    expect(h.client.channel).toHaveBeenCalledWith(`workspace:${WS}`)
    const ch = h.open[0]
    expect(ch.bindings.map((b) => [b.type, b.filter])).toEqual([
      ['postgres_changes', { event: 'INSERT', schema: 'public', table: 'realtime_signals', filter: `workspace_id=eq.${WS}` }],
      ['postgres_changes', { event: 'UPDATE', schema: 'public', table: 'realtime_signals', filter: `workspace_id=eq.${WS}` }],
      ['system', {}],
    ])
  })

  it('zdarzenie przekazuje tylko nazwę tabeli (zawartość wiersza nie jest czytana)', async () => {
    const onChange = vi.fn()
    subscribeWorkspace(WS, { onChange, onStatus: vi.fn() })
    await flush()
    const payload = new Proxy({}, { get: () => { throw new Error('payload read') } })
    h.open[0].bindings[1].cb(payload)
    expect(onChange).toHaveBeenCalledWith('realtime_signals')
  })

  it('przekazuje statusy kanału', async () => {
    const onStatus = vi.fn()
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus })
    await flush()
    join(h.open[0])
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

describe('subscribeWorkspace — ponowne łączenie', () => {
  let online = true
  beforeEach(() => {
    vi.useFakeTimers()
    online = true
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })
  const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms)
  const latest = () => h.client.channel.mock.results.at(-1)!.value as (typeof h.open)[number]

  it.each(['CLOSED', 'CHANNEL_ERROR', 'TIMED_OUT'])('%s z serwera: zgłasza status, usuwa kanał i po 1 s subskrybuje od nowa', async (s) => {
    const onStatus = vi.fn()
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus })
    await tick()
    const first = latest()
    join(first)
    first.status!(s)
    expect(onStatus.mock.calls).toEqual([['SUBSCRIBED'], [s]])
    expect(h.client.removeChannel).toHaveBeenCalledWith(first)
    await tick(999)
    expect(h.client.channel).toHaveBeenCalledTimes(1)
    await tick(1)
    expect(h.client.channel).toHaveBeenCalledTimes(2)
    const second = latest()
    expect(second).not.toBe(first)
    // The removed channel is silent (incl. the CLOSED that its own removal produces).
    first.status!('CLOSED')
    first.bindings[0].cb({})
    expect(onStatus).toHaveBeenCalledTimes(2)
    join(second)
    expect(onStatus).toHaveBeenLastCalledWith('SUBSCRIBED')
  })

  /** Fails the latest channel with `status` and returns how long (in 500 ms steps) until the next one is created. */
  const failAndWait = async (status = 'TIMED_OUT') => {
    const n = h.client.channel.mock.calls.length
    latest().status!(status)
    let waited = 0
    while (h.client.channel.mock.calls.length === n) {
      await tick(500)
      waited += 500
    }
    return waited
  }

  it('kolejne nieudane próby czekają 1 s, 2 s, 5 s, 10 s, 10 s', async () => {
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus: vi.fn() })
    await tick()
    const waits: number[] = []
    for (let i = 0; i < 5; i++) waits.push(await failAndWait())
    expect(waits).toEqual([1000, 2000, 5000, 10000, 10000])
  })

  it('kanał, który łączy się i zaraz pada, nie zeruje odliczania (brak pętli co 1 s); 30 s stabilnej pracy je zeruje', async () => {
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus: vi.fn() })
    await tick()
    const waits: number[] = []
    for (let i = 0; i < 4; i++) {
      join(latest())
      await tick(1000)
      waits.push(await failAndWait('CLOSED'))
    }
    expect(waits).toEqual([1000, 2000, 5000, 10000])
    join(latest())
    await tick(30000)
    expect(await failAndWait('CLOSED')).toBe(1000)
  })

  it('SUBSCRIBED bez potwierdzenia postgres_changes nie jest jeszcze „live”; potwierdzenie ok → SUBSCRIBED', async () => {
    const onStatus = vi.fn()
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus })
    await tick()
    latest().status!('SUBSCRIBED')
    expect(onStatus).not.toHaveBeenCalled()
    // Another extension's system message is not the ack.
    system(latest(), 'ok', 'presence')
    expect(onStatus).not.toHaveBeenCalled()
    system(latest(), 'ok')
    expect(onStatus.mock.calls).toEqual([['SUBSCRIBED']])
  })

  it('błąd postgres_changes (system error) → CHANNEL_ERROR, kanał usunięty i ponowienie z odliczaniem', async () => {
    const onStatus = vi.fn()
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus })
    await tick()
    const first = latest()
    first.status!('SUBSCRIBED')
    system(first, 'error')
    expect(onStatus.mock.calls).toEqual([['CHANNEL_ERROR']])
    expect(h.client.removeChannel).toHaveBeenCalledWith(first)
    await tick(1000)
    expect(h.client.channel).toHaveBeenCalledTimes(2)
    // A permanent server-side error backs off instead of retrying every second.
    latest().status!('SUBSCRIBED')
    system(latest(), 'error')
    await tick(1999)
    expect(h.client.channel).toHaveBeenCalledTimes(2)
    await tick(1)
    expect(h.client.channel).toHaveBeenCalledTimes(3)
  })

  it('brak potwierdzenia postgres_changes w 10 s po SUBSCRIBED → TIMED_OUT i ponowienie', async () => {
    const onStatus = vi.fn()
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus })
    await tick()
    latest().status!('SUBSCRIBED')
    await tick(9999)
    expect(onStatus).not.toHaveBeenCalled()
    await tick(1)
    expect(onStatus.mock.calls).toEqual([['TIMED_OUT']])
    await tick(1000)
    expect(h.client.channel).toHaveBeenCalledTimes(2)
  })

  it('potwierdzenie przed SUBSCRIBED: live od razu, bez późniejszego TIMED_OUT', async () => {
    const onStatus = vi.fn()
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus })
    await tick()
    system(latest(), 'ok')
    latest().status!('SUBSCRIBED')
    await tick(20000)
    expect(onStatus.mock.calls).toEqual([['SUBSCRIBED']])
  })

  it('potwierdzenie z usuniętego kanału jest ignorowane', async () => {
    const onStatus = vi.fn()
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus })
    await tick()
    const first = latest()
    first.status!('CLOSED')
    system(first, 'ok')
    expect(onStatus.mock.calls).toEqual([['CLOSED']])
  })

  it('unsubscribe w trakcie odliczania: nowy kanał nie powstaje', async () => {
    const onStatus = vi.fn()
    const stop = subscribeWorkspace(WS, { onChange: vi.fn(), onStatus })
    await tick()
    latest().status!('CLOSED')
    stop()
    await tick(30000)
    expect(h.client.channel).toHaveBeenCalledTimes(1)
    expect(onStatus).toHaveBeenCalledTimes(1)
  })

  it('nieudane przygotowanie kanału (wyjątek) zgłasza CHANNEL_ERROR i ponawia', async () => {
    h.client.getChannels.mockImplementationOnce(() => { throw new Error('boom') })
    const onStatus = vi.fn()
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus })
    await tick()
    expect(onStatus).toHaveBeenCalledWith('CHANNEL_ERROR')
    expect(h.client.channel).not.toHaveBeenCalled()
    await tick(1000)
    expect(h.client.channel).toHaveBeenCalledTimes(1)
  })

  it('przeglądarka offline: od razu CLOSED, kanał i gniazdo zamknięte, brak prób do powrotu sieci; online → od razu nowy kanał', async () => {
    const onStatus = vi.fn()
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus })
    await tick()
    const first = latest()
    join(first)
    online = false
    window.dispatchEvent(new Event('offline'))
    expect(onStatus).toHaveBeenLastCalledWith('CLOSED')
    expect(h.client.removeChannel).toHaveBeenCalledWith(first)
    await tick()
    expect(h.client.realtime.disconnect).toHaveBeenCalled()
    await tick(60000)
    expect(h.client.channel).toHaveBeenCalledTimes(1)
    online = true
    window.dispatchEvent(new Event('online'))
    await tick()
    expect(h.client.channel).toHaveBeenCalledTimes(2)
    join(latest())
    expect(onStatus).toHaveBeenLastCalledWith('SUBSCRIBED')
  })

  it('start bez sieci: CLOSED i czekanie na online; ponowienie, które wypada offline, też czeka', async () => {
    online = false
    const onStatus = vi.fn()
    subscribeWorkspace(WS, { onChange: vi.fn(), onStatus })
    await tick(30000)
    expect(onStatus.mock.calls).toEqual([['CLOSED']])
    expect(h.client.channel).not.toHaveBeenCalled()
    online = true
    window.dispatchEvent(new Event('online'))
    await tick()
    expect(h.client.channel).toHaveBeenCalledTimes(1)
    // A retry whose timer fires while offline waits for `online` as well.
    latest().status!('CHANNEL_ERROR')
    online = false
    await tick(30000)
    expect(h.client.channel).toHaveBeenCalledTimes(1)
    online = true
    window.dispatchEvent(new Event('online'))
    await tick()
    expect(h.client.channel).toHaveBeenCalledTimes(2)
  })

  it('po unsubscribe zdarzenia offline/online nic nie robią', async () => {
    const onStatus = vi.fn()
    const stop = subscribeWorkspace(WS, { onChange: vi.fn(), onStatus })
    await tick()
    stop()
    window.dispatchEvent(new Event('offline'))
    window.dispatchEvent(new Event('online'))
    await tick(10000)
    expect(onStatus).not.toHaveBeenCalled()
    expect(h.client.channel).toHaveBeenCalledTimes(1)
  })

  it('DEV: window.__realtimeEvents liczy odebrane sygnały', async () => {
    const stop = subscribeWorkspace(WS, { onChange: vi.fn(), onStatus: vi.fn() })
    await tick()
    latest().bindings[0].cb({})
    latest().bindings[1].cb({})
    expect(window.__realtimeEvents).toBe(2)
    stop()
  })
})
