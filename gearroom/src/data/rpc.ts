import { supabase } from '../auth/supabaseClient'

export type RpcResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; error: string; issues?: unknown[] }

/** Calls a Postgres RPC returning `{ok, ...}`. Transport/supabase-js errors become `NETWORK`. */
export async function callRpc(name: string, args: Record<string, unknown>): Promise<RpcResult> {
  if (!supabase) return { ok: false, error: 'NETWORK' }
  try {
    const { data, error } = await supabase.rpc(name, args)
    if (error || data == null || typeof data !== 'object') return { ok: false, error: 'NETWORK' }
    const res = data as Record<string, unknown>
    if (res.ok === true) return { ok: true, data: res }
    const out: RpcResult = { ok: false, error: typeof res.error === 'string' ? res.error : 'NETWORK' }
    if (Array.isArray(res.issues)) out.issues = res.issues
    return out
  } catch {
    return { ok: false, error: 'NETWORK' }
  }
}
