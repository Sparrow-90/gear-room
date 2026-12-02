import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../auth/supabaseClient'

/**
 * The only published table (migration 20261202000012): one row per workspace, bumped by triggers on every change to
 * the workspace's data. Its rows carry no data and RLS hides other workspaces' rows, so no event (DELETEs included,
 * which Realtime does not check against RLS) can carry another organisation's data. The client never deletes signals.
 */
export const SIGNAL_TABLE = 'realtime_signals'
const SIGNAL_EVENTS = ['INSERT', 'UPDATE'] as const

export type ChannelStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED'

/** Waits before resubscribing after the channel failed: 1 s, 2 s, 5 s, then every 10 s. */
export const RESUBSCRIBE_DELAYS = [1000, 2000, 5000, 10000] as const
/** After the join, the server must confirm the postgres_changes subscription within this time. */
export const ACK_TIMEOUT = 10000
/** The backoff starts over only after a confirmed channel stayed up this long (a flapping one keeps backing off). */
export const STABLE_AFTER = 30000

/** The server's result for the postgres_changes subscription (a `system` message after the join). */
interface SystemMessage { extension?: string; status?: string }

declare global {
  interface Window {
    /** DEV only: signals received by this tab (any channel). The E2E reads it to prove another org sends nothing. */
    __realtimeEvents?: number
  }
}

export interface WorkspaceHandlers {
  /** Something changed in the workspace (`table` is the signal table). Only a signal: the payload is never read. */
  onChange(table: string): void
  onStatus(status: ChannelStatus): void
}

/** Leaves still in flight, per topic: a new channel on the same topic must wait (supabase-js reuses a channel by topic). */
const leaving = new Map<string, Promise<unknown>>()

const browserOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/**
 * Opens the workspace channel `workspace:{workspaceId}` and keeps it open: when it fails (CHANNEL_ERROR, TIMED_OUT,
 * CLOSED by the server, or a failed setup) it is removed and a new one subscribes after a backoff. While the browser is
 * offline nothing is attempted (no channel, no socket): going offline reports CLOSED at once, and coming back online
 * resubscribes right away. Returns `unsubscribe` (idempotent): it removes the channel and silences the handlers at once,
 * so nothing from this subscription (events, the CLOSED after leaving, a pending retry) reaches them.
 * No-op in demo mode.
 */
export function subscribeWorkspace(workspaceId: string, handlers: WorkspaceHandlers): () => void {
  const db = supabase
  if (!db) return () => {}
  const topic = `workspace:${workspaceId}`
  let closed = false
  // The channel whose statuses count; a removed one (incl. its own CLOSED after leaving) is ignored.
  let channel: RealtimeChannel | null = null
  let attempt = 0
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let waitingOnline = false
  // Per channel: SUBSCRIBED without the postgres_changes ack in time fails it; a confirmed one resets the backoff later.
  let ackTimer: ReturnType<typeof setTimeout> | null = null
  let stableTimer: ReturnType<typeof setTimeout> | null = null
  const clearChannelTimers = () => {
    if (ackTimer !== null) clearTimeout(ackTimer)
    if (stableTimer !== null) clearTimeout(stableTimer)
    ackTimer = null
    stableTimer = null
  }

  const countSignal = () => {
    if (import.meta.env.DEV && typeof window !== 'undefined') window.__realtimeEvents = (window.__realtimeEvents ?? 0) + 1
  }

  /** Removes the current channel (if any); a later open() on this topic waits for the leave. */
  const removeCurrent = () => {
    clearChannelTimers()
    const ch = channel
    channel = null
    if (!ch) return
    const done = db.removeChannel(ch).catch(() => undefined)
    leaving.set(topic, done)
    void done.finally(() => {
      if (leaving.get(topic) === done) leaving.delete(topic)
    })
  }

  const clearRetry = () => {
    if (retryTimer !== null) clearTimeout(retryTimer)
    retryTimer = null
    waitingOnline = false
  }

  /** Reports the failure, drops the channel and schedules the next subscribe (or waits for the browser to go online). */
  const fail = (status: Exclude<ChannelStatus, 'SUBSCRIBED'>) => {
    if (closed) return
    removeCurrent()
    handlers.onStatus(status)
    if (retryTimer !== null || waitingOnline) return
    if (browserOffline()) {
      waitingOnline = true
      return
    }
    const delay = RESUBSCRIBE_DELAYS[Math.min(attempt, RESUBSCRIBE_DELAYS.length - 1)]
    attempt++
    retryTimer = setTimeout(() => {
      retryTimer = null
      if (browserOffline()) waitingOnline = true
      else void open()
    }, delay)
  }

  let opening = false
  const open = async () => {
    if (opening) return
    opening = true
    try {
      await leaving.get(topic)
      // A channel on this topic still registered (e.g. its leave was not tracked here): remove it first.
      const stale = db.getChannels().filter((c) => c.topic === `realtime:${topic}`)
      await Promise.all(stale.map((c) => db.removeChannel(c)))
      if (closed || channel || retryTimer !== null || waitingOnline) return
      if (browserOffline()) {
        fail('CLOSED')
        return
      }
      let ch = db.channel(topic)
      for (const event of SIGNAL_EVENTS) {
        ch = ch.on('postgres_changes', { event, schema: 'public', table: SIGNAL_TABLE, filter: `workspace_id=eq.${workspaceId}` }, () => {
          countSignal()
          if (!closed && channel === ch) handlers.onChange(SIGNAL_TABLE)
        })
      }
      // SUBSCRIBED only means the join was accepted; the postgres_changes subscription is confirmed (or rejected)
      // separately by a `system` message. Only that ack makes the channel live.
      let acked = false
      ch = ch.on('system', {}, (msg: SystemMessage) => {
        if (closed || channel !== ch || msg?.extension !== 'postgres_changes') return
        if (msg.status !== 'ok') return fail('CHANNEL_ERROR')
        acked = true
        clearChannelTimers()
        stableTimer = setTimeout(() => {
          stableTimer = null
          attempt = 0
        }, STABLE_AFTER)
        handlers.onStatus('SUBSCRIBED')
      })
      channel = ch
      ch.subscribe((status) => {
        if (closed || channel !== ch) return
        if (status === 'SUBSCRIBED') {
          // The ack may in principle arrive first: then the channel is live already.
          if (acked) return
          if (ackTimer !== null) clearTimeout(ackTimer)
          ackTimer = setTimeout(() => {
            ackTimer = null
            if (!closed && channel === ch) fail('TIMED_OUT')
          }, ACK_TIMEOUT)
        } else {
          fail(status as Exclude<ChannelStatus, 'SUBSCRIBED'>)
        }
      })
    } catch {
      fail('CHANNEL_ERROR')
    } finally {
      opening = false
    }
  }

  // Browser offline: the socket would only notice at the next heartbeat (~25–50 s) and then retry in a loop. Drop the
  // channel and the socket now; resubscribe as soon as the browser is back online.
  const onOffline = () => {
    if (closed) return
    clearRetry()
    waitingOnline = true
    fail('CLOSED')
    void Promise.resolve()
      .then(() => db.realtime.disconnect())
      .catch(() => undefined)
  }
  const onOnline = () => {
    if (closed || channel) return
    clearRetry()
    attempt = 0
    void open()
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
  }

  void open()

  return () => {
    if (closed) return
    closed = true
    clearRetry()
    clearChannelTimers()
    if (typeof window !== 'undefined') {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
    }
    removeCurrent()
  }
}
