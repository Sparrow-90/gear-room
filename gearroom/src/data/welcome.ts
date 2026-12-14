import { callRpc } from './rpc'

/** Whether this member has already seen the welcome screen; `null` when it cannot be told (error, NOT_MEMBER). */
export async function fetchWelcomed(): Promise<boolean | null> {
  const res = await callRpc('my_welcome_state', {})
  if (!res.ok) return null
  return typeof res.data.welcomed === 'boolean' ? res.data.welcomed : null
}

/** Records that the welcome was seen. Failures are swallowed: the welcome may simply show again next time. */
export async function markWelcomed(): Promise<void> {
  try {
    await callRpc('mark_welcomed', {})
  } catch {
    // ignored on purpose
  }
}
