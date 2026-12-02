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

export interface WorkspaceHandlers {
  /** Something changed in the workspace (`table` is the signal table). Only a signal: the payload is never read. */
  onChange(table: string): void
  onStatus(status: ChannelStatus): void
}

/** Leaves still in flight, per topic: a new channel on the same topic must wait (supabase-js reuses a channel by topic). */
const leaving = new Map<string, Promise<unknown>>()

/**
 * Opens the workspace channel `workspace:{workspaceId}`. Returns `unsubscribe` (idempotent): it removes the channel and
 * silences the handlers at once, so nothing from this subscription (events, the CLOSED after leaving) reaches them.
 * No-op in demo mode.
 */
export function subscribeWorkspace(workspaceId: string, handlers: WorkspaceHandlers): () => void {
  const db = supabase
  if (!db) return () => {}
  const topic = `workspace:${workspaceId}`
  let closed = false
  let channel: RealtimeChannel | null = null

  const start = async () => {
    await leaving.get(topic)
    // A channel on this topic still registered (e.g. its leave was not tracked here): remove it first.
    const stale = db.getChannels().filter((c) => c.topic === `realtime:${topic}`)
    await Promise.all(stale.map((c) => db.removeChannel(c)))
    if (closed) return
    let ch = db.channel(topic)
    for (const event of SIGNAL_EVENTS) {
      ch = ch.on('postgres_changes', { event, schema: 'public', table: SIGNAL_TABLE, filter: `workspace_id=eq.${workspaceId}` }, () => {
        if (!closed) handlers.onChange(SIGNAL_TABLE)
      })
    }
    channel = ch.subscribe((status) => {
      if (!closed) handlers.onStatus(status as ChannelStatus)
    })
  }
  void start()

  return () => {
    if (closed) return
    closed = true
    if (!channel) return
    const done = db.removeChannel(channel).catch(() => undefined)
    leaving.set(topic, done)
    void done.finally(() => {
      if (leaving.get(topic) === done) leaving.delete(topic)
    })
  }
}
