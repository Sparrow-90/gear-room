import type { Session } from '@supabase/supabase-js'
import { create } from 'zustand'
import { useGearStore } from '../store/useGearStore'
import { authErrorMessage } from './errors'
import { isDemoMode, supabase } from './supabaseClient'

export type AuthPhase = 'demo' | 'loading' | 'signedOut' | 'recovery' | 'onboarding' | 'member' | 'error'

export interface Membership {
  workspaceId: string
  workspaceName: string
  role: 'admin' | 'member'
}

export interface Profile {
  id: string
  email: string
  displayName: string
}

export type ActionResult = { ok: true } | { ok: false; message: string }

interface AuthState {
  phase: AuthPhase
  session: Session | null
  profile: Profile | null
  membership: Membership | null
  error: string | null
  init(): Promise<void>
  refreshMembership(): Promise<void>
  signIn(email: string, password: string): Promise<ActionResult>
  signUp(email: string, password: string, name: string): Promise<ActionResult>
  requestPasswordReset(email: string): Promise<ActionResult>
  updatePassword(password: string): Promise<ActionResult>
  signOut(): Promise<ActionResult>
  /** Test helper: back to the initial state (does not unsubscribe). */
  reset(): void
}

const initial = {
  phase: 'loading' as AuthPhase,
  session: null,
  profile: null,
  membership: null,
  error: null,
}

const OK: ActionResult = { ok: true }
const fail = (err: unknown): ActionResult => ({ ok: false, message: authErrorMessage(err) })

function profileOf(session: Session): Profile {
  const { id, email = '', user_metadata } = session.user
  const name = typeof user_metadata?.name === 'string' ? user_metadata.name : ''
  return { id, email, displayName: name || email.split('@')[0] }
}

let subscribed = false
let loadSeq = 0

export const useAuthStore = create<AuthState>()((set, get) => {
  /** Reads the membership for the given session and settles `phase`. */
  async function settle(session: Session | null): Promise<void> {
    if (!supabase) return
    const seq = ++loadSeq
    if (!session) {
      set({ session: null, profile: null, membership: null, error: null, phase: 'signedOut' })
      return
    }
    set({ session, profile: profileOf(session) })
    const { data, error } = await supabase
      .from('memberships')
      .select('role, workspace_id, workspaces(name)')
      .eq('user_id', session.user.id)
      .maybeSingle()
    if (seq !== loadSeq || get().phase === 'recovery') return
    if (error) {
      set({ phase: 'error', membership: null, error: authErrorMessage(error) })
      return
    }
    if (!data) {
      set({ phase: 'onboarding', membership: null, error: null })
      return
    }
    const row = data as unknown as {
      role: 'admin' | 'member'
      workspace_id: string
      workspaces: { name: string } | { name: string }[] | null
    }
    const ws = Array.isArray(row.workspaces) ? row.workspaces[0] : row.workspaces
    set({
      phase: 'member',
      error: null,
      membership: { workspaceId: row.workspace_id, workspaceName: ws?.name ?? '', role: row.role },
    })
  }

  async function run(fn: () => Promise<{ error: unknown }>): Promise<ActionResult> {
    if (!supabase) return fail(null)
    try {
      const { error } = await fn()
      return error ? fail(error) : OK
    } catch (e) {
      return fail(e)
    }
  }

  return {
    ...initial,

    async init() {
      if (isDemoMode() || !supabase) {
        set({ phase: 'demo' })
        return
      }
      if (subscribed) return
      subscribed = true
      set({ phase: 'loading' })
      supabase.auth.onAuthStateChange((event, session) => {
        // Never await supabase calls inside this callback (auth lock): defer.
        if (event === 'PASSWORD_RECOVERY') {
          loadSeq++
          set({ phase: 'recovery', session, profile: session ? profileOf(session) : null })
        } else if (event === 'SIGNED_IN') {
          if (get().phase === 'recovery') return
          setTimeout(() => void settle(session), 0)
        } else if (event === 'SIGNED_OUT') {
          setTimeout(() => void settle(null), 0)
        }
      })
      try {
        const { data, error } = await supabase.auth.getSession()
        if (error) throw error
        if (get().phase === 'recovery') return
        await settle(data.session)
      } catch (e) {
        set({ phase: 'error', error: authErrorMessage(e) })
      }
    },

    async refreshMembership() {
      const session = get().session
      if (!session) return
      set({ phase: 'loading', error: null })
      try {
        await settle(session)
      } catch (e) {
        set({ phase: 'error', error: authErrorMessage(e) })
      }
    },

    signIn: (email, password) =>
      run(() => supabase!.auth.signInWithPassword({ email, password })),

    signUp: (email, password, name) =>
      run(() =>
        supabase!.auth.signUp({
          email,
          password,
          options: { data: { name }, emailRedirectTo: window.location.origin },
        }),
      ),

    requestPasswordReset: (email) =>
      run(() => supabase!.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })),

    async updatePassword(password) {
      const result = await run(() => supabase!.auth.updateUser({ password }))
      if (result.ok) {
        const session = get().session
        set({ phase: 'loading' })
        await settle(session)
      }
      return result
    },

    async signOut() {
      const result = await run(() => supabase!.auth.signOut())
      // Always clear local state, also if the server call failed.
      loadSeq++
      useGearStore.getState().exitBuild()
      set({ session: null, profile: null, membership: null, error: null, phase: 'signedOut' })
      return result
    },

    reset() {
      loadSeq++
      subscribed = false
      set({ ...initial })
    },
  }
})
