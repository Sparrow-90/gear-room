import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '../../auth/useAuthStore'
import { OnboardingScreen } from './OnboardingScreen'

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('../../auth/supabaseClient', () => ({ supabase: { rpc }, isDemoMode: () => false }))

const refreshMembership = vi.fn(async () => {})
const signOut = vi.fn(async () => ({ ok: true as const }))
const INVITE = { id: 'inv-1', workspace_name: 'Studio A', role: 'member', expires_at: '2027-01-01T00:00:00Z' }

function mockRpc(handlers: Record<string, unknown> = {}) {
  rpc.mockImplementation(async (name: string) => {
    if (name in handlers) return { data: handlers[name], error: null }
    if (name === 'pending_invitations') return { data: { ok: true, invitations: [] }, error: null }
    return { data: { ok: true }, error: null }
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  useAuthStore.setState({ phase: 'onboarding', refreshMembership, signOut })
  mockRpc()
})

describe('OnboardingScreen', () => {
  it('lista zaproszeń, a Dołącz wywołuje accept_invitation i refreshMembership', async () => {
    mockRpc({ pending_invitations: { ok: true, invitations: [INVITE] } })
    const user = userEvent.setup()
    render(<OnboardingScreen />)
    expect(await screen.findByText('Studio A · uczestnik')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dołącz do Studio A' }))
    expect(rpc).toHaveBeenCalledWith('accept_invitation', { p_invitation_id: 'inv-1' })
    await waitFor(() => expect(refreshMembership).toHaveBeenCalled())
  })

  it('pełny link wklejony w pole wysyła join_with_code z samym tokenem', async () => {
    const user = userEvent.setup()
    render(<OnboardingScreen />)
    await user.type(screen.getByLabelText('Kod zaproszenia'), 'http://localhost:5173/?join=tok123')
    await user.click(screen.getByRole('button', { name: 'Dołącz' }))
    expect(rpc).toHaveBeenCalledWith('join_with_code', { p_token: 'tok123' })
    await waitFor(() => expect(refreshMembership).toHaveBeenCalled())
  })

  it('token z localStorage wypełnia pole i fokus jest na polu', async () => {
    localStorage.setItem('gearroom-join-token', JSON.stringify({ token: 'saved1', savedAt: Date.now() }))
    render(<OnboardingScreen />)
    expect(screen.getByLabelText('Kod zaproszenia')).toHaveValue('saved1')
    expect(screen.getByLabelText('Kod zaproszenia')).toHaveFocus()
  })

  it('INVITE_INVALID pokazuje alert, usuwa zapisany token i zostawia pole', async () => {
    localStorage.setItem('gearroom-join-token', JSON.stringify({ token: 'bad', savedAt: Date.now() }))
    mockRpc({ join_with_code: { ok: false, error: 'INVITE_INVALID' } })
    const user = userEvent.setup()
    render(<OnboardingScreen />)
    await user.click(screen.getByRole('button', { name: 'Dołącz' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Zaproszenie lub kod jest nieważny albo wygasł.')
    expect(alert).toHaveFocus()
    expect(localStorage.getItem('gearroom-join-token')).toBeNull()
    expect(screen.getByLabelText('Kod zaproszenia')).toHaveValue('bad')
    expect(refreshMembership).not.toHaveBeenCalled()
  })

  it('udane dołączenie usuwa zapisany token', async () => {
    localStorage.setItem('gearroom-join-token', JSON.stringify({ token: 'good', savedAt: Date.now() }))
    const user = userEvent.setup()
    render(<OnboardingScreen />)
    await user.click(screen.getByRole('button', { name: 'Dołącz' }))
    await waitFor(() => expect(refreshMembership).toHaveBeenCalled())
    expect(localStorage.getItem('gearroom-join-token')).toBeNull()
  })

  it('nieudane pobranie zaproszeń nie zabiera fokusu z pola kodu', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } })
    render(<OnboardingScreen />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Brak połączenia z serwerem.')
    expect(screen.getByLabelText('Kod zaproszenia')).toHaveFocus()
  })

  it('INVITE_INVALID przy accept_invitation odświeża listę', async () => {
    let calls = 0
    rpc.mockImplementation(async (name: string) => {
      if (name === 'pending_invitations') return { data: { ok: true, invitations: calls++ === 0 ? [INVITE] : [] }, error: null }
      return { data: { ok: false, error: 'INVITE_INVALID' }, error: null }
    })
    const user = userEvent.setup()
    render(<OnboardingScreen />)
    await user.click(await screen.findByRole('button', { name: 'Dołącz do Studio A' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('nieważny')
    await waitFor(() => expect(screen.queryByText('Studio A · uczestnik')).not.toBeInTheDocument())
  })

  it('ALREADY_MEMBER pokazuje alert i odświeża członkostwo', async () => {
    localStorage.setItem('gearroom-join-token', JSON.stringify({ token: 'x', savedAt: Date.now() }))
    mockRpc({ join_with_code: { ok: false, error: 'ALREADY_MEMBER' } })
    const user = userEvent.setup()
    render(<OnboardingScreen />)
    await user.type(screen.getByLabelText('Kod zaproszenia'), 'x')
    await user.click(screen.getByRole('button', { name: 'Dołącz' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Należysz już do organizacji.')
    expect(refreshMembership).toHaveBeenCalled()
    expect(localStorage.getItem('gearroom-join-token')).toBeNull()
  })

  it('pusta nazwa jest blokowana w UI, a EMPTY_NAME z serwera daje alert', async () => {
    const user = userEvent.setup()
    render(<OnboardingScreen />)
    await user.click(screen.getByRole('button', { name: 'Utwórz' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Podaj nazwę organizacji.')
    expect(rpc).not.toHaveBeenCalledWith('create_workspace', expect.anything())
    mockRpc({ create_workspace: { ok: false, error: 'EMPTY_NAME' } })
    await user.type(screen.getByLabelText('Nazwa organizacji'), 'X')
    await user.click(screen.getByRole('button', { name: 'Utwórz' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Podaj nazwę organizacji.')
    expect(rpc).toHaveBeenCalledWith('create_workspace', { p_name: 'X' })
  })

  it('create_workspace z nazwą wywołuje refreshMembership; pole ma maxLength 80', async () => {
    const user = userEvent.setup()
    render(<OnboardingScreen />)
    expect(screen.getByLabelText('Nazwa organizacji')).toHaveAttribute('maxlength', '80')
    await user.type(screen.getByLabelText('Nazwa organizacji'), ' Studio Z ')
    await user.click(screen.getByRole('button', { name: 'Utwórz' }))
    expect(rpc).toHaveBeenCalledWith('create_workspace', { p_name: 'Studio Z' })
    await waitFor(() => expect(refreshMembership).toHaveBeenCalled())
  })

  it('błąd transportu daje komunikat o braku połączenia', async () => {
    rpc.mockImplementation(async (name: string) =>
      name === 'pending_invitations'
        ? { data: { ok: true, invitations: [] }, error: null }
        : { data: null, error: { message: 'Failed to fetch' } })
    const user = userEvent.setup()
    render(<OnboardingScreen />)
    await user.type(screen.getByLabelText('Kod zaproszenia'), 'x')
    await user.click(screen.getByRole('button', { name: 'Dołącz' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Brak połączenia z serwerem. Spróbuj ponownie.')
  })

  it('przycisk jest disabled w trakcie żądania', async () => {
    let resolve!: (v: unknown) => void
    rpc.mockImplementation((name: string) =>
      name === 'pending_invitations'
        ? Promise.resolve({ data: { ok: true, invitations: [] }, error: null })
        : new Promise((r) => (resolve = r)))
    const user = userEvent.setup()
    render(<OnboardingScreen />)
    await user.type(screen.getByLabelText('Nazwa organizacji'), 'X')
    await user.click(screen.getByRole('button', { name: 'Utwórz' }))
    expect(screen.getByRole('button', { name: 'Utwórz' })).toBeDisabled()
    resolve({ data: { ok: false, error: 'EMPTY_NAME' }, error: null })
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Utwórz' })).toBeEnabled()
  })

  it('Wyloguj wywołuje signOut', async () => {
    const user = userEvent.setup()
    render(<OnboardingScreen />)
    await user.click(screen.getByRole('button', { name: 'Wyloguj' }))
    expect(signOut).toHaveBeenCalled()
  })

  it('Usuń konto otwiera okno usuwania bez danych studia i wysyła USUŃ', async () => {
    const deleteAccount = vi.fn(async () => ({ ok: true as const }))
    useAuthStore.setState({ membership: null, deleteAccount } as never)
    const user = userEvent.setup()
    render(<OnboardingScreen />)
    await user.click(screen.getByRole('button', { name: 'Usuń konto' }))
    expect(screen.getByRole('dialog', { name: 'USUŃ KONTO' })).toBeInTheDocument()
    expect(screen.queryByText(/Jesteś jedyną osobą/)).toBeNull()
    expect(screen.queryByText(/Jesteś jedynym adminem/)).toBeNull()
    const confirm = screen.getByRole('button', { name: 'Usuń konto na zawsze' })
    expect(confirm).toBeDisabled()
    await user.type(screen.getByLabelText('WPISZ „USUŃ”, ABY POTWIERDZIĆ'), 'USUŃ')
    await user.click(confirm)
    expect(deleteAccount).toHaveBeenCalledWith('USUŃ')
  })
})

describe('OnboardingScreen — linki prawne', () => {
  it('stopka ma Regulamin i Politykę prywatności (nowa karta)', () => {
    render(<OnboardingScreen />)
    expect(screen.getByRole('link', { name: 'Regulamin' })).toHaveAttribute('href', '/regulamin')
    expect(screen.getByRole('link', { name: 'Polityka prywatności' })).toHaveAttribute('target', '_blank')
  })
})
