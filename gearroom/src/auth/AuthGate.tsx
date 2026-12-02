import { useEffect, useRef, type ReactNode } from 'react'
import { AuthBrand, AuthScreen } from '../ui/auth/AuthScreen'
import '../ui/auth/AuthScreen.css'
import { useAuthStore } from './useAuthStore'

export function AuthGate({ children }: { children: ReactNode }) {
  const phase = useAuthStore((s) => s.phase)
  const error = useAuthStore((s) => s.error)
  const init = useAuthStore((s) => s.init)
  const refreshMembership = useAuthStore((s) => s.refreshMembership)
  const signOut = useAuthStore((s) => s.signOut)

  const errorRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (phase === 'error') errorRef.current?.focus()
  }, [phase])

  // init() is idempotent, so StrictMode's double effect is harmless.
  useEffect(() => {
    void init()
  }, [init])

  switch (phase) {
    case 'demo':
    case 'member':
      return <>{children}</>
    case 'loading':
      return (
        <div className="auth-screen">
          <p className="auth-screen__loading" role="status">Ładowanie…</p>
        </div>
      )
    case 'signedOut':
      return <AuthScreen />
    case 'recovery':
      return <AuthScreen initialMode="newPassword" />
    case 'onboarding':
      // Placeholder until the onboarding screen (next task).
      return (
        <div className="auth-screen">
          <AuthBrand />
          <div className="auth-card">
            <h1 className="auth-card__title">DOŁĄCZ DO ORGANIZACJI</h1>
            <div className="auth-card__body">
              <button type="button" className="btn" onClick={() => void signOut()}>Wyloguj</button>
            </div>
          </div>
        </div>
      )
    case 'error':
      return (
        <div className="auth-screen">
          <AuthBrand />
          <div className="auth-card">
            <h1 className="auth-card__title">BŁĄD</h1>
            <div className="auth-card__body">
              <p className="auth-card__error" role="alert" ref={errorRef} tabIndex={-1}>{error ?? 'Coś poszło nie tak. Spróbuj ponownie.'}</p>
              <button type="button" className="btn btn--primary" onClick={() => void refreshMembership()}>Spróbuj ponownie</button>
              <button type="button" className="btn" onClick={() => void signOut()}>Wyloguj</button>
            </div>
          </div>
        </div>
      )
  }
}
