import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useGearStore } from '../store/useGearStore'

type AuthCb = (event: string, session: unknown) => void

const h = vi.hoisted(() => {
  const state = {
    session: null as unknown,
    membershipResult: { data: null, error: null } as { data: unknown; error: unknown },
    authCb: null as null | ((event: string, session: unknown) => void),
    gate: null as Promise<void> | null,
  }
  const unsubscribe = vi.fn()
  const client = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: state.session }, error: null })),
      onAuthStateChange: vi.fn((cb: AuthCb) => {
        state.authCb = cb
        return { data: { subscription: { unsubscribe } } }
      }),
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
      resetPasswordForEmail: vi.fn(),
      updateUser: vi.fn(),
      signOut: vi.fn(async () => ({ error: null })),
      verifyOtp: vi.fn(async (_args?: unknown): Promise<{ data: unknown; error: unknown }> => ({ data: {}, error: null })),
    },
    rpc: vi.fn(),
    from: vi.fn(() => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => {
          if (state.gate) await state.gate
          return state.membershipResult
        } }) }),
    })),
  }
  return { state, client, unsubscribe }
})

vi.mock('./supabaseClient', () => ({
  supabase: h.client,
  isDemoMode: () => false,
}))

let link: EmailLink | null = null
vi.mock('./emailLink', () => ({
  takeEmailLink: () => {
    const l = link
    link = null
    return l
  },
}))

import type { EmailLink } from './emailLink'
import { NETWORK_MESSAGE } from './errors'
import { useAuthStore } from './useAuthStore'

const session = {
  user: { id: 'u1', email: 'a@b.pl', user_metadata: { name: 'Ala' } },
}
const membershipRow = { workspace_id: 'w1', role: 'admin', workspaces: { name: 'Studio A' } }

beforeEach(() => {
  h.state.session = null
  h.state.membershipResult = { data: null, error: null }
  h.state.authCb = null
  h.state.gate = null
  link = null
  vi.clearAllMocks()
  useAuthStore.getState().reset()
})

describe('init', () => {
  it('goes loading -> member with a session and membership', async () => {
    h.state.session = session
    h.state.membershipResult = { data: membershipRow, error: null }
    const phases: string[] = []
    const unsub = useAuthStore.subscribe((s) => phases.push(s.phase))
    await useAuthStore.getState().init()
    unsub()
    expect(phases[0]).toBe('loading')
    expect(phases).not.toContain('signedOut')
    const s = useAuthStore.getState()
    expect(s.phase).toBe('member')
    expect(s.membership).toEqual({ workspaceId: 'w1', workspaceName: 'Studio A', role: 'admin' })
    expect(s.profile).toEqual({ id: 'u1', email: 'a@b.pl', displayName: 'Ala' })
  })

  it('goes to onboarding without membership', async () => {
    h.state.session = session
    await useAuthStore.getState().init()
    expect(useAuthStore.getState().phase).toBe('onboarding')
  })

  it('goes to signedOut without session', async () => {
    await useAuthStore.getState().init()
    expect(useAuthStore.getState().phase).toBe('signedOut')
  })

  it('is idempotent', async () => {
    await useAuthStore.getState().init()
    await useAuthStore.getState().init()
    expect(h.client.auth.onAuthStateChange).toHaveBeenCalledTimes(1)
  })

  it('PASSWORD_RECOVERY event sets recovery', async () => {
    await useAuthStore.getState().init()
    h.state.authCb?.('PASSWORD_RECOVERY', session)
    expect(useAuthStore.getState().phase).toBe('recovery')
  })

  it('SIGNED_IN event loads membership', async () => {
    await useAuthStore.getState().init()
    h.state.membershipResult = { data: membershipRow, error: null }
    h.state.authCb?.('SIGNED_IN', session)
    await vi.waitFor(() => expect(useAuthStore.getState().phase).toBe('member'))
  })

  it('membership read error -> error phase, refresh recovers', async () => {
    h.state.session = session
    h.state.membershipResult = { data: null, error: { message: 'Failed to fetch' } }
    await useAuthStore.getState().init()
    expect(useAuthStore.getState().phase).toBe('error')
    expect(useAuthStore.getState().error).toBe('Brak połączenia z serwerem. Spróbuj ponownie.')
    h.state.membershipResult = { data: membershipRow, error: null }
    await useAuthStore.getState().refreshMembership()
    expect(useAuthStore.getState().phase).toBe('member')
    expect(useAuthStore.getState().error).toBeNull()
  })
})

describe('session events', () => {
  const session2 = { user: { id: 'u2', email: 'c@d.pl', user_metadata: {} } }

  async function asMember() {
    h.state.session = session
    h.state.membershipResult = { data: membershipRow, error: null }
    await useAuthStore.getState().init()
    expect(useAuthStore.getState().phase).toBe('member')
  }

  it('same-user SIGNED_IN with a failing fetch keeps member state', async () => {
    await asMember()
    h.state.membershipResult = { data: null, error: { message: 'Failed to fetch' } }
    h.state.authCb?.('SIGNED_IN', session)
    await new Promise((r) => setTimeout(r, 20))
    const s = useAuthStore.getState()
    expect(s.phase).toBe('member')
    expect(s.membership?.workspaceName).toBe('Studio A')
    expect(s.error).toBeNull()
  })

  it('SIGNED_OUT event clears state and exits build mode', async () => {
    await asMember()
    const exitBuild = vi.spyOn(useGearStore.getState(), 'exitBuild')
    h.state.authCb?.('SIGNED_OUT', null)
    await vi.waitFor(() => expect(useAuthStore.getState().phase).toBe('signedOut'))
    const s = useAuthStore.getState()
    expect(s.session).toBeNull()
    expect(s.membership).toBeNull()
    expect(s.profile).toBeNull()
    expect(exitBuild).toHaveBeenCalled()
    exitBuild.mockRestore()
  })

  it('user switch clears the old membership, exits build mode and shows loading', async () => {
    await asMember()
    const exitBuild = vi.spyOn(useGearStore.getState(), 'exitBuild')
    let release!: () => void
    h.state.gate = new Promise<void>((r) => (release = r))
    h.state.membershipResult = { data: null, error: null }
    h.state.authCb?.('SIGNED_IN', session2)
    await vi.waitFor(() => expect(useAuthStore.getState().phase).toBe('loading'))
    const mid = useAuthStore.getState()
    expect(mid.membership).toBeNull()
    expect(mid.profile?.id).toBe('u2')
    expect(exitBuild).toHaveBeenCalled()
    release()
    await vi.waitFor(() => expect(useAuthStore.getState().phase).toBe('onboarding'))
    exitBuild.mockRestore()
  })

  it('SIGNED_IN during recovery stays in recovery', async () => {
    await useAuthStore.getState().init()
    h.state.authCb?.('PASSWORD_RECOVERY', session)
    h.state.authCb?.('SIGNED_IN', session)
    await new Promise((r) => setTimeout(r, 20))
    expect(useAuthStore.getState().phase).toBe('recovery')
  })

  it('retry after a getSession failure re-runs getSession and settles', async () => {
    h.client.auth.getSession.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await useAuthStore.getState().init()
    expect(useAuthStore.getState().phase).toBe('error')
    h.state.session = session
    h.state.membershipResult = { data: membershipRow, error: null }
    await useAuthStore.getState().refreshMembership()
    expect(useAuthStore.getState().phase).toBe('member')
  })

  it('reset unsubscribes from auth events', async () => {
    await useAuthStore.getState().init()
    h.unsubscribe.mockClear()
    useAuthStore.getState().reset()
    expect(h.unsubscribe).toHaveBeenCalledTimes(1)
  })
})

describe('actions', () => {
  it('signIn maps invalid_credentials', async () => {
    h.client.auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: { code: 'invalid_credentials', message: 'Invalid login credentials' },
    })
    const r = await useAuthStore.getState().signIn('a@b.pl', 'x')
    expect(r).toEqual({ ok: false, message: 'Nieprawidłowy e-mail lub hasło.' })
  })

  it('signIn ok', async () => {
    h.client.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null })
    expect(await useAuthStore.getState().signIn('a@b.pl', 'x')).toEqual({ ok: true })
  })

  it('signUp passes name in metadata', async () => {
    h.client.auth.signUp.mockResolvedValue({ data: {}, error: null })
    const r = await useAuthStore.getState().signUp('a@b.pl', 'password1', 'Ala')
    expect(r).toEqual({ ok: true })
    expect(h.client.auth.signUp.mock.calls[0][0]).toMatchObject({
      email: 'a@b.pl',
      options: { data: { name: 'Ala' } },
    })
  })

  it('signUp records the accepted Regulamin version in metadata (acceptance time = account creation, server clock)', async () => {
    h.client.auth.signUp.mockResolvedValue({ data: {}, error: null })
    await useAuthStore.getState().signUp('a@b.pl', 'password1', 'Ala')
    expect(h.client.auth.signUp.mock.calls[0][0]).toMatchObject({
      options: { data: { name: 'Ala', terms_version: '2026-12-09' } },
    })
  })

  it('signUp puts the stored join token into emailRedirectTo', async () => {
    h.client.auth.signUp.mockResolvedValue({ data: {}, error: null })
    localStorage.setItem('gearroom-join-token', JSON.stringify({ token: 'a b', savedAt: Date.now() }))
    await useAuthStore.getState().signUp('a@b.pl', 'password1', 'Ala')
    expect(h.client.auth.signUp.mock.calls[0][0].options.emailRedirectTo).toBe(`${location.origin}/?join=a%20b`)
    localStorage.clear()
    h.client.auth.signUp.mockClear()
    await useAuthStore.getState().signUp('a@b.pl', 'password1', 'Ala')
    expect(h.client.auth.signUp.mock.calls[0][0].options.emailRedirectTo).toBe(location.origin)
  })

  it('signed-out startup keeps a stored join token and signUp carries it', async () => {
    localStorage.setItem('gearroom-join-token', JSON.stringify({ token: 'abc', savedAt: Date.now() }))
    h.state.session = null
    await useAuthStore.getState().init()
    expect(useAuthStore.getState().phase).toBe('signedOut')
    expect(localStorage.getItem('gearroom-join-token')).not.toBeNull()
    h.client.auth.signUp.mockResolvedValue({ data: {}, error: null })
    await useAuthStore.getState().signUp('a@b.pl', 'password1', 'Ala')
    expect(h.client.auth.signUp.mock.calls[0][0].options.emailRedirectTo).toBe(`${location.origin}/?join=abc`)
  })

  it('SIGNED_OUT event with a previous session clears the token, without one keeps it', async () => {
    localStorage.setItem('gearroom-join-token', JSON.stringify({ token: 'abc', savedAt: Date.now() }))
    h.state.session = null
    await useAuthStore.getState().init()
    h.state.authCb?.('SIGNED_OUT', null)
    await new Promise((r) => setTimeout(r, 20))
    expect(localStorage.getItem('gearroom-join-token')).not.toBeNull()
    useAuthStore.setState({ session: session as never })
    h.state.authCb?.('SIGNED_OUT', null)
    await new Promise((r) => setTimeout(r, 20))
    expect(localStorage.getItem('gearroom-join-token')).toBeNull()
  })

  it('signOut clears the stored join token', async () => {
    localStorage.setItem('gearroom-join-token', JSON.stringify({ token: 'x', savedAt: Date.now() }))
    await useAuthStore.getState().signOut()
    expect(localStorage.getItem('gearroom-join-token')).toBeNull()
  })

  it('requestPasswordReset and updatePassword map errors', async () => {
    h.client.auth.resetPasswordForEmail.mockResolvedValue({
      data: {},
      error: { code: 'over_email_send_rate_limit', message: 'x' },
    })
    expect(await useAuthStore.getState().requestPasswordReset('a@b.pl')).toEqual({
      ok: false,
      message: 'Za dużo prób. Spróbuj za chwilę.',
    })
    h.client.auth.updateUser.mockResolvedValue({ data: {}, error: { code: 'weak_password', message: 'x' } })
    expect(await useAuthStore.getState().updatePassword('abc')).toEqual({
      ok: false,
      message: 'Hasło musi mieć co najmniej 8 znaków.',
    })
  })

  it('signOut clears state and exits build mode', async () => {
    h.state.session = session
    h.state.membershipResult = { data: membershipRow, error: null }
    await useAuthStore.getState().init()
    const exitBuild = vi.spyOn(useGearStore.getState(), 'exitBuild')
    const r = await useAuthStore.getState().signOut()
    expect(r).toEqual({ ok: true })
    const s = useAuthStore.getState()
    expect(s.session).toBeNull()
    expect(s.profile).toBeNull()
    expect(s.membership).toBeNull()
    expect(s.phase).toBe('signedOut')
    expect(exitBuild).toHaveBeenCalled()
  })

  it('signOut and SIGNED_OUT drop the loaded workspace (stopOnline)', async () => {
    h.state.session = session
    h.state.membershipResult = { data: membershipRow, error: null }
    await useAuthStore.getState().init()
    const stopOnline = vi.spyOn(useGearStore.getState(), 'stopOnline')
    await useAuthStore.getState().signOut()
    expect(stopOnline).toHaveBeenCalledTimes(1)
    useAuthStore.setState({ session: session as never })
    h.state.authCb?.('SIGNED_OUT', null)
    await vi.waitFor(() => expect(stopOnline).toHaveBeenCalledTimes(2))
    stopOnline.mockRestore()
  })

  it('signOut signs out this device only (scope local)', async () => {
    await useAuthStore.getState().init()
    await useAuthStore.getState().signOut()
    expect(h.client.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('TOKEN_REFRESHED updates the session without refetching the membership', async () => {
    h.state.session = session
    h.state.membershipResult = { data: membershipRow, error: null }
    await useAuthStore.getState().init()
    h.client.from.mockClear()
    const fresh = { ...session, access_token: 'new' }
    h.state.authCb!('TOKEN_REFRESHED', fresh)
    expect(useAuthStore.getState().session).toBe(fresh)
    expect(useAuthStore.getState().phase).toBe('member')
    expect(h.client.from).not.toHaveBeenCalled()
  })

  describe('deleteAccount', () => {
    beforeEach(async () => {
      h.state.session = session
      h.state.membershipResult = { data: membershipRow, error: null }
      h.client.rpc.mockReset()
      await useAuthStore.getState().init()
    })

    it('success: RPC args, local sign-out, signedOut and accountDeleted flag', async () => {
      h.client.rpc.mockResolvedValue({ data: { ok: true }, error: null })
      const stopOnline = vi.spyOn(useGearStore.getState(), 'stopOnline')
      const r = await useAuthStore.getState().deleteAccount('USUŃ')
      expect(r).toEqual({ ok: true })
      expect(h.client.rpc).toHaveBeenCalledWith('delete_account', { p_confirm: 'USUŃ' })
      expect(h.client.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
      const s = useAuthStore.getState()
      expect(s.phase).toBe('signedOut')
      expect(s.session).toBeNull()
      expect(s.accountDeleted).toBe(true)
      expect(stopOnline).toHaveBeenCalled()
    })

    it('success even when the server-side sign-out throws', async () => {
      h.client.rpc.mockResolvedValue({ data: { ok: true, workspaceDeleted: true }, error: null })
      h.client.auth.signOut.mockRejectedValueOnce(new Error('boom'))
      expect(await useAuthStore.getState().deleteAccount('x')).toEqual({ ok: true })
      expect(useAuthStore.getState().phase).toBe('signedOut')
    })

    it('a missing function (PGRST202) shows the generic message, not the network one', async () => {
      h.client.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } })
      expect(await useAuthStore.getState().deleteAccount('x')).toEqual({ ok: false, code: 'SERVER_ERROR', message: 'Coś poszło nie tak. Spróbuj ponownie.' })
      expect(useAuthStore.getState().phase).toBe('member')
    })

    it.each([
      ['HAS_LOANS', 'Najpierw zwróć pobrany sprzęt.'],
      ['CONFIRM_MISMATCH', 'Wpisany tekst się nie zgadza.'],
      ['CONFLICT', 'Zmienił się skład zespołu. Odśwież stronę i spróbuj ponownie.'],
      ['NOT_AUTHENTICATED', 'Sesja wygasła. Zaloguj się ponownie.'],
      ['WEIRD', 'Coś poszło nie tak. Spróbuj ponownie.'],
    ])('error %s maps to a message and keeps the session', async (code, message) => {
      h.client.rpc.mockResolvedValue({ data: { ok: false, error: code }, error: null })
      expect(await useAuthStore.getState().deleteAccount('x')).toEqual({ ok: false, code, message })
      const s = useAuthStore.getState()
      expect(s.phase).toBe('member')
      expect(s.accountDeleted).toBe(false)
    })

    it('the deferred SIGNED_OUT clearLocal keeps the flag', async () => {
      h.client.rpc.mockResolvedValue({ data: { ok: true }, error: null })
      await useAuthStore.getState().deleteAccount('x')
      useAuthStore.setState({ session: session as never })
      h.state.authCb?.('SIGNED_OUT', null)
      await new Promise((r) => setTimeout(r, 10))
      expect(useAuthStore.getState().phase).toBe('signedOut')
      expect(useAuthStore.getState().accountDeleted).toBe(true)
    })

    it('a session arriving via the auth listener clears the flag', async () => {
      h.client.rpc.mockResolvedValue({ data: { ok: true }, error: null })
      await useAuthStore.getState().deleteAccount('x')
      expect(useAuthStore.getState().accountDeleted).toBe(true)
      h.state.session = { user: { id: 'u2', email: 'c@d.pl', user_metadata: {} } }
      h.state.authCb?.('SIGNED_IN', h.state.session)
      await vi.waitFor(() => expect(useAuthStore.getState().phase).toBe('member'))
      expect(useAuthStore.getState().accountDeleted).toBe(false)
    })

    it('transport error gives the network message', async () => {
      h.client.rpc.mockResolvedValue({ data: null, error: { code: '', message: 'TypeError: Failed to fetch' } })
      expect(await useAuthStore.getState().deleteAccount('x')).toEqual({
        ok: false,
        code: 'NETWORK',
        message: 'Brak połączenia z serwerem. Spróbuj ponownie.',
      })
      expect(useAuthStore.getState().phase).toBe('member')
    })
  })
})

describe('e-mail link', () => {
  it('email link: verifyOtp once with token_hash/type, then settles normally', async () => {
    link = { kind: 'email', tokenHash: 'abc' }
    h.client.auth.verifyOtp.mockImplementation(async () => { h.state.session = session; return { data: { session }, error: null } })
    h.state.membershipResult = { data: membershipRow, error: null }
    await useAuthStore.getState().init()
    expect(h.client.auth.verifyOtp).toHaveBeenCalledExactlyOnceWith({ token_hash: 'abc', type: 'email' })
    expect(h.client.auth.verifyOtp.mock.invocationCallOrder[0]).toBeLessThan(h.client.auth.getSession.mock.invocationCallOrder[0])
    expect(useAuthStore.getState().phase).toBe('member')
  })
  it('recovery link: verifyOtp with type recovery; PASSWORD_RECOVERY keeps phase recovery', async () => {
    link = { kind: 'recovery', tokenHash: 'r' }
    h.client.auth.verifyOtp.mockImplementation(async () => { h.state.session = session; h.state.authCb!('PASSWORD_RECOVERY', session); return { data: { session }, error: null } })
    await useAuthStore.getState().init()
    expect(useAuthStore.getState().phase).toBe('recovery')
  })
  it('used email link without a session -> linkError email', async () => {
    link = { kind: 'email', tokenHash: 'abc' }
    h.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { name: 'AuthApiError', status: 403, code: 'otp_expired', message: 'expired' } })
    await useAuthStore.getState().init()
    expect(useAuthStore.getState()).toMatchObject({ phase: 'linkError', linkError: 'email' })
  })
  it('used email link with an existing session -> normal path', async () => {
    link = { kind: 'email', tokenHash: 'abc' }; h.state.session = session
    h.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { name: 'AuthApiError', status: 403, code: 'otp_expired', message: 'expired' } })
    await useAuthStore.getState().init()
    expect(useAuthStore.getState().phase).toBe('onboarding')
  })
  it('used recovery link with an existing session -> linkError recovery', async () => {
    link = { kind: 'recovery', tokenHash: 'r' }; h.state.session = session
    h.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { name: 'AuthApiError', status: 403, code: 'otp_expired', message: 'expired' } })
    await useAuthStore.getState().init()
    expect(useAuthStore.getState()).toMatchObject({ phase: 'linkError', linkError: 'recovery' })
  })
  it('damaged link (tokenHash null) -> linkError without calling verifyOtp', async () => {
    link = { kind: 'email', tokenHash: null }
    await useAuthStore.getState().init()
    expect(h.client.auth.verifyOtp).not.toHaveBeenCalled()
    expect(useAuthStore.getState().phase).toBe('linkError')
  })
  it('network failure in verifyOtp -> error phase with the network message, not linkError', async () => {
    link = { kind: 'email', tokenHash: 'abc' }
    h.client.auth.verifyOtp.mockRejectedValue(new TypeError('Failed to fetch'))
    await useAuthStore.getState().init()
    expect(useAuthStore.getState()).toMatchObject({ phase: 'error', error: NETWORK_MESSAGE })
  })
  it('network failure returned as { error } (auth-js style) -> error phase too', async () => {
    link = { kind: 'recovery', tokenHash: 'r' }
    h.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' } })
    await useAuthStore.getState().init()
    expect(useAuthStore.getState()).toMatchObject({ phase: 'error', error: NETWORK_MESSAGE })
  })
  it('dismissLinkError without a session -> signedOut, linkError cleared', async () => {
    link = { kind: 'email', tokenHash: null }
    await useAuthStore.getState().init()
    await useAuthStore.getState().dismissLinkError()
    expect(useAuthStore.getState()).toMatchObject({ phase: 'signedOut', linkError: null })
  })
  it('SIGNED_IN while in linkError does not leave the error screen', async () => {
    link = { kind: 'recovery', tokenHash: 'r' }; h.state.session = session
    h.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { name: 'AuthApiError', status: 403, code: 'otp_expired', message: 'expired' } })
    await useAuthStore.getState().init()
    h.state.authCb!('SIGNED_IN', session)
    await new Promise((r) => setTimeout(r, 20))
    expect(useAuthStore.getState()).toMatchObject({ phase: 'linkError', linkError: 'recovery' })
  })
  it('an in-flight membership query finishing after linkError does not overwrite it', async () => {
    await useAuthStore.getState().init()
    let release!: () => void
    h.state.gate = new Promise<void>((r) => (release = r))
    h.state.membershipResult = { data: membershipRow, error: null }
    h.state.authCb!('SIGNED_IN', session)
    await new Promise((r) => setTimeout(r, 10))
    useAuthStore.setState({ phase: 'linkError', linkError: 'recovery' })
    release()
    await new Promise((r) => setTimeout(r, 20))
    expect(useAuthStore.getState()).toMatchObject({ phase: 'linkError', linkError: 'recovery' })
  })
  it('no e-mail link -> verifyOtp never called (old #access_token links untouched)', async () => {
    await useAuthStore.getState().init()
    expect(h.client.auth.verifyOtp).not.toHaveBeenCalled()
  })
})
