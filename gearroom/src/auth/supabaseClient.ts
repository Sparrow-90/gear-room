import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** `null` in demo mode (env vars missing): the app then never talks to Supabase. */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null

export function isDemoMode(): boolean {
  return supabase === null
}
