import { useState, type FormEvent } from 'react'
import { useAuthStore, type ActionResult } from '../../auth/useAuthStore'
import '../shared.css'
import './AuthScreen.css'

export type AuthMode = 'login' | 'register' | 'reset' | 'newPassword'

const TITLES: Record<AuthMode, string> = {
  login: 'LOGOWANIE',
  register: 'REJESTRACJA',
  reset: 'RESET HASŁA',
  newPassword: 'NOWE HASŁO',
}
const SUBMIT: Record<AuthMode, string> = {
  login: 'Zaloguj się',
  register: 'Załóż konto',
  reset: 'Wyślij link',
  newPassword: 'Ustaw hasło',
}
const SHORT_PASSWORD = 'Hasło musi mieć co najmniej 8 znaków.'
const MIN_PASSWORD = 8

export function AuthScreen({ initialMode = 'login' }: { initialMode?: AuthMode }) {
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<{ email: string; kind: 'register' | 'reset' } | null>(null)
  const { signIn, signUp, requestPasswordReset, updatePassword } = useAuthStore()

  const goto = (next: AuthMode) => {
    setMode(next)
    setError(null)
    setPassword('')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if ((mode === 'register' || mode === 'newPassword') && password.length < MIN_PASSWORD) {
      setError(SHORT_PASSWORD)
      return
    }
    setError(null)
    setBusy(true)
    let result: ActionResult
    try {
      const address = email.trim()
      if (mode === 'login') result = await signIn(address, password)
      else if (mode === 'register') result = await signUp(address, password, name.trim())
      else if (mode === 'reset') result = await requestPasswordReset(address)
      else result = await updatePassword(password)
      if (result.ok) {
        if (mode === 'register' || mode === 'reset') setSentTo({ email: address, kind: mode })
        // login / newPassword: the auth store changes phase and the gate swaps this screen out.
      } else {
        setError(result.message)
      }
    } finally {
      setBusy(false)
    }
  }

  if (sentTo) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <h1 className="auth-card__title">SPRAWDŹ SKRZYNKĘ</h1>
          <div className="auth-card__body">
            <p>Wysłaliśmy wiadomość na adres <strong>{sentTo.email}</strong>.</p>
            <p>
              {sentTo.kind === 'register'
                ? 'Kliknij link w wiadomości, aby potwierdzić konto.'
                : 'Kliknij link w wiadomości, aby ustawić nowe hasło.'}
            </p>
            <button type="button" className="auth-card__link" onClick={() => { setSentTo(null); goto('login') }}>
              Masz konto? Zaloguj się
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-screen">
      <form className="auth-card" onSubmit={submit} noValidate={false}>
        <h1 className="auth-card__title">{TITLES[mode]}</h1>
        <div className="auth-card__body">
          {mode === 'register' && (
            <label className="auth-field">
              <span>Imię</span>
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
            </label>
          )}
          {mode !== 'newPassword' && (
            <label className="auth-field">
              <span>E-mail</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
            </label>
          )}
          {mode !== 'reset' && (
            <label className="auth-field">
              <span>Hasło</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
              />
            </label>
          )}
          {error && <p className="auth-card__error" role="alert">{error}</p>}
          <button type="submit" className="btn btn--primary" disabled={busy}>{SUBMIT[mode]}</button>
          <div className="auth-card__links">
            {mode === 'login' && (
              <>
                <button type="button" className="auth-card__link" onClick={() => goto('register')}>Nie masz konta? Zarejestruj się</button>
                <button type="button" className="auth-card__link" onClick={() => goto('reset')}>Nie pamiętasz hasła?</button>
              </>
            )}
            {(mode === 'register' || mode === 'reset') && (
              <button type="button" className="auth-card__link" onClick={() => goto('login')}>Masz konto? Zaloguj się</button>
            )}
          </div>
        </div>
      </form>
    </div>
  )
}
