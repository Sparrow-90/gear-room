import { supabase } from '../auth/supabaseClient'

export type RpcResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; error: string; issues?: unknown[] }

/**
 * PostgREST / Postgres codes that mean the server answered and refused (missing function during a deploy, permission,
 * deadlock...), as opposed to a failed transport.
 */
const SERVER_CODES: ReadonlySet<string> = new Set(['PGRST202', 'PGRST301', '42883', '42501', '40P01', '40001', '57014', '53300', '58000'])

/** Calls a Postgres RPC returning `{ok, ...}`. Transport failures become `NETWORK`; clear server-side errors `SERVER_ERROR`. */
export async function callRpc(name: string, args: Record<string, unknown>): Promise<RpcResult> {
  if (!supabase) return { ok: false, error: 'NETWORK' }
  try {
    const { data, error } = await supabase.rpc(name, args)
    if (error && typeof error.code === 'string' && SERVER_CODES.has(error.code)) return { ok: false, error: 'SERVER_ERROR' }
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
