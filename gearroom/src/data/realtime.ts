import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../auth/supabaseClient'

/** Tables with `workspace_id`: subscribed with a `workspace_id=eq.{id}` filter (DELETE events included). */
export const WORKSPACE_TABLES = [
  'assets', 'loans', 'issues', 'fixtures', 'slots', 'rooms', 'activity_events', 'memberships', 'invitations', 'invite_links',
] as const
/** No `workspace_id`: subscribed without a filter; RLS limits INSERT/UPDATE to rows the user can see. */
export const GLOBAL_TABLES = ['profiles', 'workspaces'] as const

export type ChannelStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED'

export interface WorkspaceHandlers {
  /** Something changed in `table`. Only a signal: the payload is never read (a DELETE carries just the key). */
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
    for (const table of WORKSPACE_TABLES) {
      ch = ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `workspace_id=eq.${workspaceId}` }, () => {
        if (!closed) handlers.onChange(table)
      })
    }
    for (const table of GLOBAL_TABLES) {
      ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
        if (!closed) handlers.onChange(table)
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
