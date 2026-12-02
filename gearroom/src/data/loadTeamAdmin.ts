import { supabase } from '../auth/supabaseClient'
import type { Role } from '../domain/types'

export interface PendingInvitation { id: string; email: string; role: Role; expiresAt: string }
export interface ActiveInviteLink { token: string; expiresAt: string }

export type TeamAdminResult =
  | { ok: true; invitations: PendingInvitation[]; link: ActiveInviteLink | null }
  | { ok: false; error: 'NETWORK' }

interface InvitationRow { id: string; email: string; role: string; expires_at: string }
interface LinkRow { token: string; expires_at: string }

/** Admin-only data: pending, unexpired invitations (oldest first) and the active (not revoked, unexpired) invite link. */
export async function loadTeamAdmin(workspaceId: string): Promise<TeamAdminResult> {
  if (!supabase) return { ok: false, error: 'NETWORK' }
  const db = supabase
  try {
    const now = new Date().toISOString()
    const [inv, links] = await Promise.all([
      db.from('invitations').select('id, email, role, expires_at')
        .eq('workspace_id', workspaceId).eq('status', 'pending').gt('expires_at', now)
        .order('created_at', { ascending: true }),
      db.from('invite_links').select('token, expires_at')
        .eq('workspace_id', workspaceId).is('revoked_at', null).gt('expires_at', now)
        .order('created_at', { ascending: false }),
    ])
    if (inv.error || links.error || !inv.data || !links.data) return { ok: false, error: 'NETWORK' }
    const live = (iso: string) => Date.parse(iso) > Date.parse(now)
    const invitations = (inv.data as unknown as InvitationRow[])
      .filter((r) => live(r.expires_at))
      .map((r) => ({ id: r.id, email: r.email, role: r.role as Role, expiresAt: r.expires_at }))
    const row = (links.data as unknown as LinkRow[]).find((r) => live(r.expires_at))
    return { ok: true, invitations, link: row ? { token: row.token, expiresAt: row.expires_at } : null }
  } catch {
    return { ok: false, error: 'NETWORK' }
  }
}
