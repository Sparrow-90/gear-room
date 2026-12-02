import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useGearStore } from '../store/useGearStore'

type AuthCb = (event: string, session: unknown) => void

const h = vi.hoisted(() => {
  const state = {
    session: null as unknown,
    membershipResult: { data: null, error: null } as { data: unknown; error: unknown },
    authCb: null as null | ((event: string, session: unknown) => void),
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
    },
    from: vi.fn(() => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => state.membershipResult }) }),
    })),
  }
  return { state, client, unsubscribe }
})

vi.mock('./supabaseClient', () => ({
  supabase: h.client,
  isDemoMode: () => false,
}))

import { useAuthStore } from './useAuthStore'

const session = {
  user: { id: 'u1', email: 'a@b.pl', user_metadata: { name: 'Ala' } },
}
const membershipRow = { workspace_id: 'w1', role: 'admin', workspaces: { name: 'Studio A' } }

beforeEach(() => {
  h.state.session = null
  h.state.membershipResult = { data: null, error: null }
  h.state.authCb = null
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
})
