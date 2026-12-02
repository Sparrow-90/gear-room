import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthGate } from './AuthGate'
import { useAuthStore, type AuthPhase } from './useAuthStore'

const init = vi.fn(async () => {})
const refreshMembership = vi.fn(async () => {})
const signOut = vi.fn(async () => ({ ok: true as const }))

function renderAt(phase: AuthPhase, extra: object = {}) {
  useAuthStore.setState({ phase, init, refreshMembership, signOut, ...extra })
  return render(<AuthGate><p>APP</p></AuthGate>)
}

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.getState().reset()
})

describe('AuthGate', () => {
  it.each(['demo', 'member'] as const)('faza %s renderuje aplikację', (phase) => {
    renderAt(phase)
    expect(screen.getByText('APP')).toBeInTheDocument()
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
