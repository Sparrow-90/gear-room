import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthGate } from './AuthGate'
import { useGearStore } from '../store/useGearStore'
import { useAuthStore, type AuthPhase } from './useAuthStore'
import { useOnboardingStore } from '../onboarding/useOnboardingStore'

const init = vi.fn(async () => {})
const refreshMembership = vi.fn(async () => {})
const signOut = vi.fn(async () => ({ ok: true as const }))

function renderAt(phase: AuthPhase, extra: object = {}) {
  useAuthStore.setState({ phase, init, refreshMembership, signOut, ...extra })
  return render(<AuthGate><p>APP</p></AuthGate>)
}

const startOnline = vi.fn(async () => {})
const loadWelcome = vi.fn(async () => {})
const resetOnboarding = vi.fn()
const reloadWorkspace = vi.fn(async () => true)

const sessionOf = (id: string) => ({ user: { id } }) as never
const membershipOf = (workspaceId: string) => ({ workspaceId, workspaceName: 'W', role: 'member' as const })

/** Renders the `member` phase with the store already online for (u1, w1) unless overridden. */
function renderMember(gear: object = {}, auth: object = {}) {
  useGearStore.setState({
    mode: 'online', workspaceId: 'w1', currentUserId: 'u1', dataStatus: 'ready',
    startOnline, reloadWorkspace, ...gear,
  })
  return renderAt('member', { session: sessionOf('u1'), membership: membershipOf('w1'), ...auth })
}

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.getState().reset()
  useGearStore.setState(useGearStore.getInitialState())
  useOnboardingStore.setState({ loadWelcome, reset: resetOnboarding })
})

describe('AuthGate', () => {
  it('linkError pokazuje ekran LINK NIEAKTUALNY', () => {
    renderAt('linkError', { linkError: 'email' })
    expect(screen.getByRole('heading', { name: 'LINK NIEAKTUALNY' })).toBeInTheDocument()
  })

  it('faza demo renderuje aplikację', () => {
    renderAt('demo')
    expect(screen.getByText('APP')).toBeInTheDocument()
  })

  it('member + ready renderuje aplikację i nie wczytuje ponownie', () => {
    renderMember()
    expect(screen.getByText('APP')).toBeInTheDocument()
    expect(startOnline).not.toHaveBeenCalled()
  })

  it('member bez wczytanych danych wywołuje startOnline i nie pokazuje aplikacji', () => {
    renderMember({ mode: 'demo', workspaceId: null, dataStatus: 'idle' })
    expect(startOnline).toHaveBeenCalledWith('u1', 'w1')
    expect(screen.queryByText('APP')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Wczytywanie magazynu…')
  })

  it('member + loading pokazuje Wczytywanie magazynu…', () => {
    renderMember({ dataStatus: 'loading' })
    expect(screen.getByRole('status')).toHaveTextContent('Wczytywanie magazynu…')
    expect(screen.queryByText('APP')).not.toBeInTheDocument()
  })

  it('member + error pokazuje komunikat, Spróbuj ponownie → reloadWorkspace, Wyloguj → signOut', async () => {
    const user = userEvent.setup()
    renderMember({ dataStatus: 'error' })
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się wczytać magazynu.')
    expect(screen.getByRole('alert')).toHaveFocus()
    expect(screen.queryByText('APP')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
    expect(reloadWorkspace).toHaveBeenCalledTimes(1)
    expect(refreshMembership).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Wyloguj' }))
    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('zmiana konta: stare dane nie są widoczne, startOnline dostaje nowe wartości', () => {
    renderMember()
    expect(screen.getByText('APP')).toBeInTheDocument()
    act(() => {
      useAuthStore.setState({ session: sessionOf('u2'), membership: membershipOf('w2') })
    })
    expect(screen.queryByText('APP')).not.toBeInTheDocument()
    expect(startOnline).toHaveBeenCalledWith('u2', 'w2')
  })

  it('NOT_MEMBER z akcji: dane organizacji znikają, członkostwo jest odświeżane, bez ponownego startOnline', () => {
    // Like the real refreshMembership: the phase leaves `member` synchronously.
    refreshMembership.mockImplementationOnce(async () => { useAuthStore.setState({ phase: 'loading' }) })
    const orgData = { ...useGearStore.getState().data, assets: [] }
    renderMember({ data: orgData })
    expect(screen.getByText('APP')).toBeInTheDocument()
    act(() => useGearStore.setState({ lastError: 'NOT_MEMBER' }))
    expect(refreshMembership).toHaveBeenCalledTimes(1)
    const s = useGearStore.getState()
    expect(s.mode).toBe('demo')
    expect(s.workspaceId).toBeNull()
    expect(s.data).not.toBe(orgData)
    expect(startOnline).not.toHaveBeenCalled()
    expect(screen.queryByText('APP')).not.toBeInTheDocument()
  })

  it('MEMBER_GONE (cel akcji już poza zespołem) nie wylogowuje z organizacji', () => {
    renderMember()
    act(() => useGearStore.setState({ lastError: 'MEMBER_GONE' }))
    expect(refreshMembership).not.toHaveBeenCalled()
    expect(useGearStore.getState().mode).toBe('online')
    expect(screen.getByText('APP')).toBeInTheDocument()
  })

  it('NOT_MEMBER w trybie demo nic nie robi', () => {
    renderAt('demo')
    act(() => useGearStore.setState({ lastError: 'NOT_MEMBER' }))
    expect(refreshMembership).not.toHaveBeenCalled()
  })

  it('ten sam workspace, inny użytkownik: też wczytuje od nowa', () => {
    renderMember({}, { session: sessionOf('u2') })
    expect(screen.queryByText('APP')).not.toBeInTheDocument()
    expect(startOnline).toHaveBeenCalledWith('u2', 'w1')
  })

  it('wywołuje init() raz przy montowaniu', () => {
    renderAt('demo')
    expect(init).toHaveBeenCalledTimes(1)
  })

  it('loading pokazuje status i nie pokazuje formularza logowania', () => {
    renderAt('loading')
    expect(screen.getByRole('status')).toHaveTextContent('Ładowanie…')
    expect(screen.queryByText('LOGOWANIE')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('E-mail')).not.toBeInTheDocument()
    expect(screen.queryByText('APP')).not.toBeInTheDocument()
  })

  it('signedOut pokazuje logowanie', () => {
    renderAt('signedOut')
    expect(screen.getByRole('heading', { name: 'LOGOWANIE' })).toBeInTheDocument()
  })

  it('recovery pokazuje NOWE HASŁO', () => {
    renderAt('recovery')
    expect(screen.getByRole('heading', { name: 'NOWE HASŁO' })).toBeInTheDocument()
  })

  it('onboarding pokazuje ekran dołączania i tworzenia organizacji', () => {
    renderAt('onboarding')
    expect(screen.getByRole('heading', { name: 'DOŁĄCZ DO ORGANIZACJI' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'UTWÓRZ ORGANIZACJĘ' })).toBeInTheDocument()
  })

  it('error pokazuje komunikat, ponowienie i wylogowanie', async () => {
    const user = userEvent.setup()
    renderAt('error', { error: 'Brak połączenia z serwerem. Spróbuj ponownie.' })
    expect(screen.getByRole('alert')).toHaveTextContent('Brak połączenia z serwerem. Spróbuj ponownie.')
    expect(screen.getByRole('alert')).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
    expect(refreshMembership).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Wyloguj' }))
    expect(signOut).toHaveBeenCalledTimes(1)
  })
})

describe('AuthGate welcome', () => {
  it('calls loadWelcome(workspaceId) when needsStart', () => {
    renderMember({ mode: 'demo', workspaceId: null, dataStatus: 'idle' })
    expect(loadWelcome).toHaveBeenCalledWith('u1', 'w1')
  })

  it('does not load the welcome when already started or in demo phase', () => {
    renderMember()
    expect(loadWelcome).not.toHaveBeenCalled()
    renderAt('demo')
    expect(loadWelcome).not.toHaveBeenCalled()
  })

  it('leaving the member phase calls reset()', () => {
    renderMember()
    resetOnboarding.mockClear()
    act(() => { useAuthStore.setState({ phase: 'signedOut' }) })
    expect(resetOnboarding).toHaveBeenCalled()
  })

  it('real store: open dialog, sign-out, other user signs in -> no dialog, loadWelcome with the new user', () => {
    const real = useOnboardingStore.getInitialState()
    const spy = vi.fn(async () => {})
    useOnboardingStore.setState({ ...real, loadWelcome: spy })
    renderMember()
    act(() => { useOnboardingStore.setState({ dialog: 'welcome', helpOpen: true }) })
    act(() => { useAuthStore.setState({ phase: 'signedOut', session: null, membership: null }) })
    expect(useOnboardingStore.getState().dialog).toBeNull()
    expect(useOnboardingStore.getState().helpOpen).toBe(false)
    act(() => {
      useGearStore.setState({ mode: 'demo', workspaceId: null, currentUserId: undefined, dataStatus: 'idle', startOnline })
      useAuthStore.setState({ phase: 'member', session: sessionOf('u2'), membership: membershipOf('w1') })
    })
    expect(useOnboardingStore.getState().dialog).toBeNull()
    expect(spy).toHaveBeenCalledWith('u2', 'w1')
  })
})
