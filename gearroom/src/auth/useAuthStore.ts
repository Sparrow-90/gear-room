import type { Session } from '@supabase/supabase-js'
import { create } from 'zustand'
import { useGearStore } from '../store/useGearStore'
import { callRpc } from '../data/rpc'
import { takeEmailLink, type EmailLinkKind } from './emailLink'
import { authErrorMessage, NETWORK_MESSAGE, rpcErrorMessage } from './errors'
import { clearJoinToken, readJoinToken } from './joinToken'
import { isDemoMode, supabase } from './supabaseClient'
import { LEGAL_VERSION } from '../ui/legal/legalRoute'

export type AuthPhase = 'demo' | 'loading' | 'signedOut' | 'recovery' | 'onboarding' | 'member' | 'error' | 'linkError'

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

/** `code` is the server's error code, where there is one (deleteAccount). */
export type ActionResult = { ok: true } | { ok: false; message: string; code?: string }

interface AuthState {
  phase: AuthPhase
  session: Session | null
  profile: Profile | null
  membership: Membership | null
  error: string | null
  /** Kind of the e-mail link that failed to verify; null outside the `linkError` phase. */
  linkError: EmailLinkKind | null
  /** One-shot: the account was just deleted; the login screen shows a farewell notice until dismissed. */
  accountDeleted: boolean
  dismissAccountDeleted(): void
  /** Leaves the `linkError` phase: reads the session and settles normally (no session -> signedOut). */
  dismissLinkError(): Promise<void>
  init(): Promise<void>
  refreshMembership(): Promise<void>
  /** `captchaToken`: one-time Turnstile token, required by Supabase once CAPTCHA protection is on. */
  signIn(email: string, password: string, captchaToken?: string): Promise<ActionResult>
  signUp(email: string, password: string, name: string, captchaToken?: string): Promise<ActionResult>
  requestPasswordReset(email: string, captchaToken?: string): Promise<ActionResult>
  updatePassword(password: string): Promise<ActionResult>
  signOut(): Promise<ActionResult>
  /** GDPR account deletion (RPC `delete_account`); on success signs out locally and sets `accountDeleted`. */
  deleteAccount(confirm: string): Promise<ActionResult>
  /** Test-only helper: unsubscribes and returns to the initial state. */
  reset(): void
}

// Demo mode never loads anything, so it must not flash the loading screen.
const initialState = () => ({
  phase: (isDemoMode() ? 'demo' : 'loading') as AuthPhase,
  session: null,
  profile: null,
  membership: null,
  error: null,
  linkError: null as EmailLinkKind | null,
  accountDeleted: false,
})

const OK: ActionResult = { ok: true }
const fail = (err: unknown): ActionResult => ({ ok: false, message: authErrorMessage(err) })

function profileOf(session: Session): Profile {
  const { id, email = '', user_metadata } = session.user
  const name = typeof user_metadata?.name === 'string' ? user_metadata.name : ''
  return { id, email, displayName: name || email.split('@')[0] }
}

let subscribed = false
let unsubscribeAuth: (() => void) | null = null
let loadSeq = 0

export const useAuthStore = create<AuthState>()((set, get) => {
  /** Reads the membership for the given session and settles `phase`. */
  async function settle(session: Session | null): Promise<void> {
    if (!supabase) return
    const seq = ++loadSeq
    if (!session) {
      // Initial no-session startup must keep a freshly captured ?join= token; only a lost session wipes it.
      clearLocal(get().session !== null)
      return
    }
    // Someone signed in (any path): the farewell notice belongs to the previous visit only.
    if (get().accountDeleted) set({ accountDeleted: false })
    const prev = get().session
    if (prev && prev.user.id !== session.user.id) {
      // Another user took over (e.g. sign-in in another tab): drop everything of the previous one.
      useGearStore.getState().exitBuild()
      useGearStore.getState().stopOnline()
      set({ session, profile: profileOf(session), membership: null, error: null, linkError: null, phase: 'loading' })
    } else {
      set({ session, profile: profileOf(session), linkError: null })
    }
    const { data, error } = await supabase
      .from('memberships')
      .select('role, workspace_id, workspaces(name)')
      .eq('user_id', session.user.id)
      .maybeSingle()
    if (seq !== loadSeq || get().phase === 'recovery' || get().phase === 'linkError') return
    if (error) {
      set({ phase: 'error', membership: null, error: authErrorMessage(error), linkError: null })
      return
    }
    if (!data) {
      set({ phase: 'onboarding', membership: null, error: null, linkError: null })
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
      linkError: null,
      membership: { workspaceId: row.workspace_id, workspaceName: ws?.name ?? '', role: row.role },
    })
  }

  /** Signed out (explicitly, expired, or in another tab): no leftovers for the next user. */
  function clearLocal(wipeJoinToken: boolean, markAccountDeleted = false): void {
    loadSeq++
    // An invitation must not leak to the next account on a shared device.
    if (wipeJoinToken) clearJoinToken()
    useGearStore.getState().exitBuild()
    useGearStore.getState().stopOnline()
    set({ session: null, profile: null, membership: null, error: null, linkError: null, phase: 'signedOut', ...(markAccountDeleted ? { accountDeleted: true } : {}) })
  }

  function settleSafe(session: Session | null): void {
    settle(session).catch((e) => set({ phase: 'error', error: authErrorMessage(e) }))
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
    ...initialState(),

    async init() {
      if (isDemoMode() || !supabase) {
        set({ phase: 'demo' })
        return
      }
      if (subscribed) return
      subscribed = true
      set({ phase: 'loading' })
      const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
        // Never await supabase calls inside this callback (auth lock): defer.
        if (event === 'PASSWORD_RECOVERY') {
          loadSeq++
          set({ phase: 'recovery', session, profile: session ? profileOf(session) : null })
        } else if (event === 'SIGNED_IN') {
          const { phase, session: current } = get()
          // linkError is left only through dismissLinkError.
          if (phase === 'recovery' || phase === 'linkError') return
          // Refocus / token recovery re-emits SIGNED_IN for the same user: nothing to reload.
          if (current && session && current.user.id === session.user.id && (phase === 'member' || phase === 'onboarding')) {
            set({ session })
            return
          }
          setTimeout(() => settleSafe(session), 0)
        } else if (event === 'TOKEN_REFRESHED') {
          if (session) set({ session })
        } else if (event === 'SIGNED_OUT') {
          setTimeout(() => clearLocal(get().session !== null), 0)
        }
      })
      unsubscribeAuth = () => sub.subscription.unsubscribe()
      // E-mail links carry a token_hash; verify it once per page load, before the session is read.
      // (Not awaited inside the listener above: verifyOtp holds the auth lock, so it lives here.)
      const link = takeEmailLink()
      if (link && link.tokenHash === null) {
        set({ phase: 'linkError', linkError: link.kind })
        return
      }
      try {
        if (link && link.tokenHash !== null) {
          const { error: otpError } = await supabase.auth.verifyOtp({ token_hash: link.tokenHash, type: link.kind })
          if (otpError) {
            if (authErrorMessage(otpError) === NETWORK_MESSAGE) throw otpError
            // Server rejected the link (used / expired). A recovery link is always an error;
            // an e-mail link is harmless when the user is already signed in.
            if (link.kind === 'recovery') {
              set({ phase: 'linkError', linkError: 'recovery' })
              return
            }
            const { data, error } = await supabase.auth.getSession()
            if (error) throw error
            if (!data.session) {
              set({ phase: 'linkError', linkError: 'email' })
              return
            }
            await settle(data.session)
            return
          }
        }
        const { data, error } = await supabase.auth.getSession()
        if (error) throw error
        if (get().phase === 'recovery') return
        await settle(data.session)
      } catch (e) {
        set({ phase: 'error', error: authErrorMessage(e) })
      }
    },

    async dismissLinkError() {
      if (get().phase !== 'linkError') return
      set({ phase: 'loading', linkError: null, error: null })
      try {
        const { data, error } = await supabase!.auth.getSession()
        if (error) throw error
        await settle(data.session)
      } catch (e) {
        set({ phase: 'error', error: authErrorMessage(e) })
      }
    },

    async refreshMembership() {
      if (get().phase === 'recovery') return
      set({ phase: 'loading', error: null })
      try {
        let session = get().session
        if (!session && supabase) {
          const { data, error } = await supabase.auth.getSession()
          if (error) throw error
          session = data.session
        }
        await settle(session)
      } catch (e) {
        set({ phase: 'error', error: authErrorMessage(e) })
      }
    },

    signIn: (email, password, captchaToken) =>
      run(() => supabase!.auth.signInWithPassword({ email, password, ...(captchaToken ? { options: { captchaToken } } : {}) })),

    signUp: (email, password, name, captchaToken) => {
      // The confirmation link may open in another tab: carry the invitation token along.
      const token = readJoinToken()
      const emailRedirectTo = token
        ? `${window.location.origin}/?join=${encodeURIComponent(token)}`
        : window.location.origin
      return run(() =>
        supabase!.auth.signUp({
          email,
          password,
          options: { data: { name, terms_version: LEGAL_VERSION }, emailRedirectTo, ...(captchaToken ? { captchaToken } : {}) },
        }),
      )
    },

    requestPasswordReset: (email, captchaToken) =>
      run(() => supabase!.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin, ...(captchaToken ? { captchaToken } : {}) })),

    async updatePassword(password) {
      const result = await run(() => supabase!.auth.updateUser({ password }))
      if (result.ok) {
        const session = get().session
        set({ phase: 'loading' })
        try {
          await settle(session)
        } catch (e) {
          set({ phase: 'error', error: authErrorMessage(e) })
        }
      }
      return result
    },

    async signOut() {
      const result = await run(() => supabase!.auth.signOut({ scope: 'local' }))
      // Always clear local state, also if the server call failed.
      clearLocal(true)
      return result
    },

    dismissAccountDeleted() {
      if (get().accountDeleted) set({ accountDeleted: false })
    },

    async deleteAccount(confirm) {
      if (isDemoMode() || !supabase) return { ok: false, message: rpcErrorMessage('') }
      const res = await callRpc('delete_account', { p_confirm: confirm })
      if (!res.ok) return { ok: false, code: res.error, message: res.error === 'NETWORK' ? NETWORK_MESSAGE : rpcErrorMessage(res.error) }
      // The auth user is gone: a failing server-side sign-out must not matter.
      try {
        await supabase.auth.signOut({ scope: 'local' })
      } catch {
        /* ignore */
      }
      clearLocal(true, true)
      return OK
    },

    reset() {
      loadSeq++
      unsubscribeAuth?.()
      unsubscribeAuth = null
      subscribed = false
      set({ ...initialState() })
    },
  }
})
