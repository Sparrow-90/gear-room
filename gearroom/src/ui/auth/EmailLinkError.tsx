import { useEffect, useRef, useState } from 'react'
import { useAuthStore } from '../../auth/useAuthStore'
import { AuthBrand, AuthScreen } from './AuthScreen'
import './AuthScreen.css'

/** Shown when an e-mail link (confirmation / password recovery) is expired or already used. */
export function EmailLinkError() {
  const linkError = useAuthStore((s) => s.linkError)
  const session = useAuthStore((s) => s.session)
  const dismissLinkError = useAuthStore((s) => s.dismissLinkError)
  const [resetting, setResetting] = useState(false)
  const alertRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (!resetting) alertRef.current?.focus()
  }, [resetting])

  if (resetting) return <AuthScreen initialMode="reset" onSignedIn={() => void dismissLinkError()} />

  const dismissLabel = session !== null ? 'Przejdź do aplikacji' : 'Przejdź do logowania'
  const recovery = linkError === 'recovery'

  return (
    <div className="auth-screen">
      <AuthBrand />
      <div className="auth-card">
        <h1 className="auth-card__title">LINK NIEAKTUALNY</h1>
        <div className="auth-card__body">
          <p className="auth-card__error" role="alert" ref={alertRef} tabIndex={-1}>
            Ten link wygasł albo został już użyty.
            {linkError === 'email' && ' Jeśli konto jest już potwierdzone, po prostu się zaloguj.'}
          </p>
          {recovery ? (
            <>
              <button type="button" className="btn btn--primary" onClick={() => setResetting(true)}>Wyślij nowy link</button>
              <button type="button" className="btn" onClick={() => void dismissLinkError()}>{dismissLabel}</button>
            </>
          ) : (
            <button type="button" className="btn btn--primary" onClick={() => void dismissLinkError()}>{dismissLabel}</button>
          )}
        </div>
      </div>
    </div>
  )
}
