import { useEffect, useRef, useState, type FormEvent } from 'react'
import { TURNSTILE_SITE_KEY } from '../../auth/captcha'
import { useAuthStore, type ActionResult } from '../../auth/useAuthStore'
import { Turnstile } from './Turnstile'
import { LegalLinks, legalLink } from '../legal/LegalLinks'
import { BetaBadge } from '../BetaBadge'
import { LEGAL_CONTROLLER } from '../legal/legalRoute'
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
const CAPTCHA_FAILED = 'Nie udało się wczytać zabezpieczenia przed robotami. Odśwież stronę lub spróbuj w innej przeglądarce.'

export function AuthBrand() {
  return <div className="auth-brand">gearroom<span className="auth-brand__dot">.</span><BetaBadge /></div>
}

export function AuthScreen({ initialMode = 'login', captchaSiteKey = TURNSTILE_SITE_KEY, onSignedIn }: {
  initialMode?: AuthMode
  /** Called after a successful login, for hosts that the auth gate does not swap out by itself. */
  onSignedIn?: () => void
  /** Turnstile site key; empty (local, E2E, previews) = no CAPTCHA. */
  captchaSiteKey?: string
}) {
  const [mode, setMode] = useState<AuthMode>(initialMode)
  // CAPTCHA guards the anonymous calls (log in, sign up, reset); a new password is set from a link, already signed in.
  const captchaOn = captchaSiteKey !== '' && mode !== 'newPassword'
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // Sign-up only: the Regulamin must be accepted (the privacy notice is information, not consent).
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ text: string } | null>(null)
  const [sentTo, setSentTo] = useState<{ email: string; kind: 'register' | 'reset' } | null>(null)
  const signIn = useAuthStore((s) => s.signIn)
  const signUp = useAuthStore((s) => s.signUp)
  const requestPasswordReset = useAuthStore((s) => s.requestPasswordReset)
  const updatePassword = useAuthStore((s) => s.updatePassword)
  const accountDeleted = useAuthStore((s) => s.accountDeleted)
  const dismissAccountDeleted = useAuthStore((s) => s.dismissAccountDeleted)
  const formRef = useRef<HTMLFormElement>(null)
  const sentHeading = useRef<HTMLHeadingElement>(null)
  const errorRef = useRef<HTMLParagraphElement>(null)

  // A newly opened screen or mode starts at its first field (or, once the mail is sent, at the heading).
  useEffect(() => {
    if (sentTo) sentHeading.current?.focus()
    else formRef.current?.querySelector('input')?.focus()
  }, [mode, sentTo])
  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])

  const goto = (next: AuthMode) => {
    dismissAccountDeleted()
    setMode(next)
    setError(null)
    setPassword('')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if ((mode === 'register' || mode === 'newPassword') && password.length < MIN_PASSWORD) {
      setError({ text: SHORT_PASSWORD })
      return
    }
    setError(null)
    dismissAccountDeleted()
    setBusy(true)
    let result: ActionResult
    try {
      const address = email.trim()
      // Only with CAPTCHA on is a token passed (the calls keep their old shape without it).
      const token = captchaOn ? [captchaToken ?? undefined] as const : ([] as const)
      if (mode === 'login') result = await signIn(address, password, ...token)
      else if (mode === 'register') result = await signUp(address, password, name.trim(), ...token)
      else if (mode === 'reset') result = await requestPasswordReset(address, ...token)
      else result = await updatePassword(password)
      if (result.ok) {
        if (mode === 'register' || mode === 'reset') setSentTo({ email: address, kind: mode })
        // login / newPassword: the auth store changes phase and the gate swaps this screen out.
        if (mode === 'login') onSignedIn?.()
      } else {
        setError({ text: result.message })
      }
    } finally {
      setBusy(false)
      // A token is good for one call: ask the widget for a fresh one.
      if (captchaOn) {
        setCaptchaToken(null)
        setCaptchaReset((n) => n + 1)
      }
    }
  }

  if (sentTo) {
    return (
      <div className="auth-screen">
        <AuthBrand />
        <div className="auth-card">
          <h1 className="auth-card__title" ref={sentHeading} tabIndex={-1}>SPRAWDŹ SKRZYNKĘ</h1>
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
      <AuthBrand />
      <form className="auth-card" ref={formRef} onSubmit={submit}>
        <h1 className="auth-card__title">{TITLES[mode]}</h1>
        <div className="auth-card__body">
          {accountDeleted && (
            <p className="auth-card__notice" role="status">Konto zostało usunięte. Dziękujemy za korzystanie z Gear Room.</p>
          )}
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
          {mode === 'register' && (
            <div className="auth-terms">
              <label className="auth-terms__check">
                <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} />
                <span>Akceptuję <a {...legalLink('terms')}>Regulamin</a>.</span>
              </label>
              <p className="auth-terms__info">
                Administratorem Twoich danych jest {LEGAL_CONTROLLER}. Przetwarzamy je, żeby prowadzić Twoje konto. Szczegóły i Twoje prawa: <a {...legalLink('privacy')}>Polityka prywatności</a>.
              </p>
            </div>
          )}
          {captchaOn && (
            <Turnstile
              siteKey={captchaSiteKey}
              onToken={setCaptchaToken}
              resetKey={captchaReset}
              onError={() => setError({ text: CAPTCHA_FAILED })}
            />
          )}
          {error && <p className="auth-card__error" role="alert" ref={errorRef} tabIndex={-1}>{error.text}</p>}
          {mode === 'register' && !acceptTerms && (
            <p id="auth-terms-hint" className="visually-hidden">Zaznacz akceptację Regulaminu, aby założyć konto.</p>
          )}
          <button
            type="submit"
            className="btn btn--primary"
            disabled={busy || (captchaOn && !captchaToken) || (mode === 'register' && !acceptTerms)}
            aria-describedby={mode === 'register' && !acceptTerms ? 'auth-terms-hint' : undefined}
          >
            {SUBMIT[mode]}
          </button>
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
      <LegalLinks />
    </div>
  )
}
