import { act, render, screen } from '@testing-library/react'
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

  it('onSignedIn po udanym logowaniu, nie po nieudanym', async () => {
    const onSignedIn = vi.fn()
    const user = userEvent.setup()
    render(<AuthScreen onSignedIn={onSignedIn} />)
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl')
    await user.type(screen.getByLabelText('Hasło'), 'tajne1234')
    signIn.mockResolvedValueOnce({ ok: false, message: 'Nieprawidłowy e-mail lub hasło.' })
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(onSignedIn).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }))
    expect(onSignedIn).toHaveBeenCalledTimes(1)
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
    await user.click(screen.getByRole('checkbox', { name: /Akceptuję Regulamin/ }))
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
    await user.click(screen.getByRole('checkbox', { name: /Akceptuję Regulamin/ }))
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
    await user.click(screen.getByRole('checkbox', { name: /Akceptuję Regulamin/ }))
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

  it('pokazuje plakietkę BETA przy logo i podpis autora w stopce', () => {
    render(<AuthScreen />)
    expect(screen.getByText('BETA')).toHaveAttribute('title', 'Wersja testowa — mogą zdarzyć się błędy')
    expect(screen.getByText('© 2026 Mateusz Wróbel')).toBeInTheDocument()
  })
})

// ── CAPTCHA (Cloudflare Turnstile) ──────────────────────────────────────────
// The real widget loads a remote script; here a stand-in issues tokens on demand and counts resets.
const captcha = vi.hoisted(() => ({ issue: null as null | ((t: string | null) => void), resets: 0 }))
vi.mock('./Turnstile', () => ({
  Turnstile: ({ onToken, resetKey }: { onToken: (t: string | null) => void; resetKey: number }) => {
    captcha.issue = onToken
    captcha.resets = resetKey
    return <div data-testid="turnstile" />
  },
}))

describe('AuthScreen — CAPTCHA', () => {
  const KEY = 'site-key'
  const issue = (t: string | null) => act(() => captcha.issue?.(t))

  it('bez klucza: brak widżetu, logowanie jak dotąd (bez tokenu)', async () => {
    const user = userEvent.setup()
    render(<AuthScreen captchaSiteKey="" />)
    expect(screen.queryByTestId('turnstile')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl')
    await user.type(screen.getByLabelText('Hasło'), 'tajne1234')
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }))
    expect(signIn).toHaveBeenCalledWith('a@b.pl', 'tajne1234')
  })

  it('z kluczem: przycisk czeka na token, token trafia do logowania', async () => {
    const user = userEvent.setup()
    render(<AuthScreen captchaSiteKey={KEY} />)
    expect(screen.getByTestId('turnstile')).toBeInTheDocument()
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl')
    await user.type(screen.getByLabelText('Hasło'), 'tajne1234')
    expect(screen.getByRole('button', { name: 'Zaloguj się' })).toBeDisabled()
    issue('tok-1')
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }))
    expect(signIn).toHaveBeenCalledWith('a@b.pl', 'tajne1234', 'tok-1')
  })

  it('token jest jednorazowy: po nieudanej próbie widżet się resetuje, a przycisk znów czeka', async () => {
    signIn.mockResolvedValue({ ok: false, message: 'Nieprawidłowy e-mail lub hasło.' })
    const user = userEvent.setup()
    render(<AuthScreen captchaSiteKey={KEY} />)
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl')
    await user.type(screen.getByLabelText('Hasło'), 'tajne1234')
    issue('tok-1')
    const before = captcha.resets
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(captcha.resets).toBeGreaterThan(before)
    expect(screen.getByRole('button', { name: 'Zaloguj się' })).toBeDisabled()
  })

  it('rejestracja i reset hasła też wysyłają token', async () => {
    const user = userEvent.setup()
    render(<AuthScreen captchaSiteKey={KEY} initialMode="register" />)
    await user.type(screen.getByLabelText('Imię'), 'Ola')
    await user.type(screen.getByLabelText('E-mail'), 'ola@b.pl')
    await user.type(screen.getByLabelText('Hasło'), 'tajne1234')
    await user.click(screen.getByRole('checkbox', { name: /Akceptuję Regulamin/ }))
    issue('tok-r')
    await user.click(screen.getByRole('button', { name: 'Załóż konto' }))
    expect(signUp).toHaveBeenCalledWith('ola@b.pl', 'tajne1234', 'Ola', 'tok-r')
  })

  it('reset hasła wysyła token', async () => {
    const user = userEvent.setup()
    render(<AuthScreen captchaSiteKey={KEY} initialMode="reset" />)
    await user.type(screen.getByLabelText('E-mail'), 'ola@b.pl')
    issue('tok-p')
    await user.click(screen.getByRole('button', { name: 'Wyślij link' }))
    expect(requestPasswordReset).toHaveBeenCalledWith('ola@b.pl', 'tok-p')
  })

  it('nowe hasło (po linku z maila) nie wymaga CAPTCHA', () => {
    render(<AuthScreen captchaSiteKey={KEY} initialMode="newPassword" />)
    expect(screen.queryByTestId('turnstile')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ustaw hasło' })).toBeEnabled()
  })

  it('wygaśnięcie tokenu (null) znów blokuje przycisk', async () => {
    const user = userEvent.setup()
    render(<AuthScreen captchaSiteKey={KEY} />)
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl')
    issue('tok-1')
    expect(screen.getByRole('button', { name: 'Zaloguj się' })).toBeEnabled()
    issue(null)
    expect(screen.getByRole('button', { name: 'Zaloguj się' })).toBeDisabled()
  })

  it('po usunięciu konta pokazuje komunikat, który znika po przełączeniu trybu', async () => {
    useAuthStore.setState({ accountDeleted: true })
    const user = userEvent.setup()
    render(<AuthScreen />)
    expect(screen.getByRole('status')).toHaveTextContent('Konto zostało usunięte. Dziękujemy za korzystanie z Gear Room.')
    await user.click(screen.getByRole('button', { name: 'Nie masz konta? Zarejestruj się' }))
    expect(screen.queryByRole('status')).toBeNull()
    expect(useAuthStore.getState().accountDeleted).toBe(false)
  })

  it('komunikat znika po próbie logowania', async () => {
    useAuthStore.setState({ accountDeleted: true })
    const user = userEvent.setup()
    render(<AuthScreen />)
    await user.type(screen.getByLabelText('E-mail'), 'a@b.pl')
    await user.type(screen.getByLabelText('Hasło'), 'tajne1234')
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('bez flagi nie ma komunikatu', () => {
    useAuthStore.setState({ accountDeleted: false })
    render(<AuthScreen />)
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('AuthScreen — Regulamin i Polityka prywatności', () => {
  it('rejestracja: pole „Akceptuję Regulamin.” jest wymagane, link do Regulaminu w nowej karcie', async () => {
    const user = userEvent.setup()
    render(<AuthScreen initialMode="register" />)
    const box = screen.getByRole('checkbox', { name: /Akceptuję Regulamin/ })
    expect(box).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Załóż konto' })).toBeDisabled()
    const terms = screen.getAllByRole('link', { name: 'Regulamin' })[0]
    expect(terms).toHaveAttribute('href', '/regulamin')
    expect(terms).toHaveAttribute('target', '_blank')
    await user.click(box)
    expect(screen.getByRole('button', { name: 'Załóż konto' })).toBeEnabled()
  })

  it('rejestracja: nieaktywny przycisk mówi dlaczego (opis dla czytników ekranu)', async () => {
    const user = userEvent.setup()
    render(<AuthScreen initialMode="register" />)
    const btn = screen.getByRole('button', { name: 'Załóż konto' })
    expect(btn).toHaveAccessibleDescription('Zaznacz akceptację Regulaminu, aby założyć konto.')
    await user.click(screen.getByRole('checkbox', { name: /Akceptuję Regulamin/ }))
    expect(btn).not.toHaveAccessibleDescription('Zaznacz akceptację Regulaminu, aby założyć konto.')
  })

  it('rejestracja: zdanie o administratorze z linkiem do Polityki, bez pola zgody', () => {
    render(<AuthScreen initialMode="register" />)
    expect(screen.getByText(/Administratorem Twoich danych jest Mateusz Wróbel/)).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Polityka prywatności' })[0]).toHaveAttribute('href', '/polityka-prywatnosci')
    expect(screen.getAllByRole('checkbox')).toHaveLength(1)
  })

  it('logowanie: bez pola akceptacji, ale z linkami w stopce', () => {
    render(<AuthScreen />)
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.getByRole('link', { name: 'Regulamin' })).toHaveAttribute('href', '/regulamin')
    expect(screen.getByRole('link', { name: 'Polityka prywatności' })).toHaveAttribute('href', '/polityka-prywatnosci')
  })
})
