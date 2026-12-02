import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '../../auth/useAuthStore'
import { AuthScreen } from './AuthScreen'

const ok = { ok: true as const }
const signIn = vi.fn()
const signUp = vi.fn()
const requestPasswordReset = vi.fn()
const updatePassword = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  signIn.mockResolvedValue(ok)
  signUp.mockResolvedValue(ok)
  requestPasswordReset.mockResolvedValue(ok)
  updatePassword.mockResolvedValue(ok)
  useAuthStore.setState({ phase: 'signedOut', signIn, signUp, requestPasswordReset, updatePassword })
})

describe('AuthScreen', () => {
  it('logowanie wysyła e-mail i hasło', async () => {
    const user = userEvent.setup()
    render(<AuthScreen />)
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl')
    await user.type(screen.getByLabelText('Hasło'), 'tajne1234')
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }))
    expect(signIn).toHaveBeenCalledWith('a@b.pl', 'tajne1234')
  })

  it('błąd logowania pokazuje alert i nie czyści pól', async () => {
    signIn.mockResolvedValue({ ok: false, message: 'Nieprawidłowy e-mail lub hasło.' })
    const user = userEvent.setup()
    render(<AuthScreen />)
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl')
    await user.type(screen.getByLabelText('Hasło'), 'tajne1234')
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Nieprawidłowy e-mail lub hasło.')
    expect(screen.getByLabelText('E-mail')).toHaveValue('a@b.pl')
    expect(screen.getByLabelText('Hasło')).toHaveValue('tajne1234')
  })

  it('przycisk jest disabled w trakcie wysyłania', async () => {
    let resolve!: (v: typeof ok) => void
    signIn.mockReturnValue(new Promise((r) => (resolve = r)))
    const user = userEvent.setup()
    render(<AuthScreen />)
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl')
    await user.type(screen.getByLabelText('Hasło'), 'tajne1234')
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }))
    expect(screen.getByRole('button', { name: 'Zaloguj się' })).toBeDisabled()
    resolve(ok)
    expect(await screen.findByRole('button', { name: 'Zaloguj się' })).toBeEnabled()
  })

  it('przełącza tryby linkami', async () => {
    const user = userEvent.setup()
    render(<AuthScreen />)
    await user.click(screen.getByRole('button', { name: 'Nie masz konta? Zarejestruj się' }))
    expect(screen.getByRole('heading', { name: 'REJESTRACJA' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Masz konto? Zaloguj się' }))
    expect(screen.getByRole('heading', { name: 'LOGOWANIE' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Nie pamiętasz hasła?' }))
    expect(screen.getByRole('heading', { name: 'RESET HASŁA' })).toBeInTheDocument()
  })

  it('rejestracja kończy się ekranem SPRAWDŹ SKRZYNKĘ z adresem', async () => {
    const user = userEvent.setup()
    render(<AuthScreen initialMode="register" />)
    await user.type(screen.getByLabelText('Imię'), 'Ala')
    await user.type(screen.getByLabelText('E-mail'), 'ala@b.pl')
    await user.type(screen.getByLabelText('Hasło'), 'tajne1234')
    await user.click(screen.getByRole('button', { name: 'Załóż konto' }))
    expect(signUp).toHaveBeenCalledWith('ala@b.pl', 'tajne1234', 'Ala')
    expect(await screen.findByRole('heading', { name: 'SPRAWDŹ SKRZYNKĘ' })).toBeInTheDocument()
    expect(screen.getByText('ala@b.pl')).toBeInTheDocument()
    expect(screen.getByText('Kliknij link w wiadomości, aby potwierdzić konto.')).toBeInTheDocument()
  })

  it('hasło 7-znakowe jest blokowane przed wysłaniem', async () => {
    const user = userEvent.setup()
    render(<AuthScreen initialMode="register" />)
    await user.type(screen.getByLabelText('Imię'), 'Ala')
    await user.type(screen.getByLabelText('E-mail'), 'ala@b.pl')
    await user.type(screen.getByLabelText('Hasło'), '1234567')
    await user.click(screen.getByRole('button', { name: 'Załóż konto' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Hasło musi mieć co najmniej 8 znaków.')
    expect(signUp).not.toHaveBeenCalled()
  })

  it('powtórne zbyt krótkie hasło ponownie ustawia fokus na alercie', async () => {
    const user = userEvent.setup()
    render(<AuthScreen initialMode="register" />)
    await user.type(screen.getByLabelText('Imię'), 'Ala')
    await user.type(screen.getByLabelText('E-mail'), 'ala@b.pl')
    await user.type(screen.getByLabelText('Hasło'), '1234567')
    await user.click(screen.getByRole('button', { name: 'Załóż konto' }))
    expect(screen.getByRole('alert')).toHaveFocus()
    await user.click(screen.getByLabelText('Imię'))
    expect(screen.getByRole('alert')).not.toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Załóż konto' }))
    expect(screen.getByRole('alert')).toHaveFocus()
  })

  it('reset hasła wysyła link i pokazuje SPRAWDŹ SKRZYNKĘ', async () => {
    const user = userEvent.setup()
    render(<AuthScreen initialMode="reset" />)
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl')
    await user.click(screen.getByRole('button', { name: 'Wyślij link' }))
    expect(requestPasswordReset).toHaveBeenCalledWith('a@b.pl')
    expect(await screen.findByRole('heading', { name: 'SPRAWDŹ SKRZYNKĘ' })).toBeInTheDocument()
  })

  it('tryb newPassword wywołuje updatePassword (min. 8 znaków)', async () => {
    const user = userEvent.setup()
    render(<AuthScreen initialMode="newPassword" />)
    expect(screen.getByRole('heading', { name: 'NOWE HASŁO' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Hasło'), 'short')
    await user.click(screen.getByRole('button', { name: 'Ustaw hasło' }))
    expect(updatePassword).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText('Hasło'), 'longer1')
    await user.click(screen.getByRole('button', { name: 'Ustaw hasło' }))
    expect(updatePassword).toHaveBeenCalledWith('shortlonger1')
  })

  it('fokusuje pierwsze pole po otwarciu i po zmianie trybu', async () => {
    const user = userEvent.setup()
    render(<AuthScreen />)
    expect(screen.getByLabelText('E-mail')).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Nie masz konta? Zarejestruj się' }))
    expect(screen.getByLabelText('Imię')).toHaveFocus()
  })

  it('newPassword fokusuje pole hasła', () => {
    render(<AuthScreen initialMode="newPassword" />)
    expect(screen.getByLabelText('Hasło')).toHaveFocus()
  })

  it('po błędzie fokusuje komunikat', async () => {
    signIn.mockResolvedValue({ ok: false, message: 'Nieprawidłowy e-mail lub hasło.' })
    const user = userEvent.setup()
    render(<AuthScreen />)
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl')
    await user.type(screen.getByLabelText('Hasło'), 'tajne1234')
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }))
    expect(await screen.findByRole('alert')).toHaveFocus()
  })

  it('ekran SPRAWDŹ SKRZYNKĘ fokusuje nagłówek', async () => {
    const user = userEvent.setup()
    render(<AuthScreen initialMode="reset" />)
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl')
    await user.click(screen.getByRole('button', { name: 'Wyślij link' }))
    expect(await screen.findByRole('heading', { name: 'SPRAWDŹ SKRZYNKĘ' })).toHaveFocus()
  })

  it('pokazuje znak firmowy', () => {
    render(<AuthScreen />)
    expect(screen.getByText('gearroom')).toBeInTheDocument()
  })
})
