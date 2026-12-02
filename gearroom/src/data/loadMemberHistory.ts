import { supabase } from '../auth/supabaseClient'

export interface LoanHistoryEntry { id: string; assetName: string; assetCode: string; checkedOutAt: string; returnedAt?: string }

export type MemberHistoryResult =
  | { ok: true; entries: LoanHistoryEntry[] }
  | { ok: false; error: 'NETWORK' }

export const HISTORY_LIMIT = 20

interface AssetEmbed { name: string; asset_code: string }
interface LoanRow { id: string; checked_out_at: string; returned_at: string | null; assets: AssetEmbed | AssetEmbed[] | null }

/** The member's last `HISTORY_LIMIT` loans (newest first), archived gear included. Loaded on demand, never persisted. */
export async function loadMemberHistory(workspaceId: string, userId: string): Promise<MemberHistoryResult> {
  if (!supabase) return { ok: false, error: 'NETWORK' }
  try {
    const { data, error } = await supabase.from('loans')
      .select('id, checked_out_at, returned_at, assets(name, asset_code)')
      .eq('workspace_id', workspaceId).eq('borrower_id', userId)
      .order('checked_out_at', { ascending: false }).order('id', { ascending: false })
      .limit(HISTORY_LIMIT)
    if (error || !data) return { ok: false, error: 'NETWORK' }
    const entries = (data as unknown as LoanRow[]).map((r) => {
      const a = Array.isArray(r.assets) ? r.assets[0] : r.assets
      return {
        id: r.id,
        assetName: a?.name ?? '',
        assetCode: a?.asset_code ?? '',
        checkedOutAt: r.checked_out_at,
        returnedAt: r.returned_at ?? undefined,
      }
    })
    return { ok: true, entries }
  } catch {
    return { ok: false, error: 'NETWORK' }
  }
}
