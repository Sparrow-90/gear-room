import { useEffect, useRef, type ReactNode } from 'react'
import { AuthBrand, AuthScreen } from '../ui/auth/AuthScreen'
import { EmailLinkError } from '../ui/auth/EmailLinkError'
import { OnboardingScreen } from '../ui/auth/OnboardingScreen'
import '../ui/auth/AuthScreen.css'
import { useGearStore } from '../store/useGearStore'
import { useAuthStore } from './useAuthStore'
import { useOnboardingStore } from '../onboarding/useOnboardingStore'

export function AuthGate({ children }: { children: ReactNode }) {
  const phase = useAuthStore((s) => s.phase)
  const error = useAuthStore((s) => s.error)
  const init = useAuthStore((s) => s.init)
  const refreshMembership = useAuthStore((s) => s.refreshMembership)
  const signOut = useAuthStore((s) => s.signOut)

  const session = useAuthStore((s) => s.session)
  const membership = useAuthStore((s) => s.membership)
  const mode = useGearStore((s) => s.mode)
  const storeWorkspaceId = useGearStore((s) => s.workspaceId)
  const storeUserId = useGearStore((s) => s.currentUserId)
  const dataStatus = useGearStore((s) => s.dataStatus)
  const startOnline = useGearStore((s) => s.startOnline)
  const reloadWorkspace = useGearStore((s) => s.reloadWorkspace)
  const stopOnline = useGearStore((s) => s.stopOnline)
  const notMember = useGearStore((s) => s.mode === 'online' && s.lastError === 'NOT_MEMBER')

  const loadWelcome = useOnboardingStore((s) => s.loadWelcome)
  const resetOnboarding = useOnboardingStore((s) => s.reset)

  const userId = session?.user.id ?? null
  const workspaceId = membership?.workspaceId ?? null
  // The store holds another account's (or no) data: never render it, load this account's workspace first.
  const needsStart =
    phase === 'member' && userId != null && workspaceId != null &&
    (mode !== 'online' || storeWorkspaceId !== workspaceId || storeUserId !== userId)
  const dataError = phase === 'member' && !needsStart && dataStatus === 'error'

  const errorRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (phase === 'error' || dataError) errorRef.current?.focus()
  }, [phase, dataError])

  useEffect(() => {
    if (!needsStart) return
    void startOnline(userId, workspaceId)
    void loadWelcome(userId, workspaceId)
  }, [needsStart, userId, workspaceId, startOnline, loadWelcome])

  // Logging out (or losing membership) must not leave the welcome / Help open for the next person.
  useEffect(() => {
    if (phase !== 'member') resetOnboarding()
  }, [phase, resetOnboarding])

  // An RPC said we are no longer a member: drop the organisation's data and re-read the membership (usually lands on
  // onboarding). refreshMembership leaves the `member` phase synchronously, so the store is not restarted meanwhile.
  useEffect(() => {
    if (!notMember) return
    void refreshMembership()
    stopOnline()
  }, [notMember, refreshMembership, stopOnline])

  // init() is idempotent, so StrictMode's double effect is harmless.
  useEffect(() => {
    void init()
  }, [init])

  switch (phase) {
    case 'demo':
      return <>{children}</>
    case 'member':
      if (needsStart || dataStatus === 'loading' || dataStatus === 'idle') {
        return (
          <div className="auth-screen">
            <p className="auth-screen__loading" role="status">Wczytywanie magazynu…</p>
          </div>
        )
      }
      if (dataStatus === 'error') {
        return (
          <div className="auth-screen">
            <AuthBrand />
            <div className="auth-card">
              <h1 className="auth-card__title">BŁĄD</h1>
              <div className="auth-card__body">
                <p className="auth-card__error" role="alert" ref={errorRef} tabIndex={-1}>Nie udało się wczytać magazynu.</p>
                <button type="button" className="btn btn--primary" onClick={() => void reloadWorkspace()}>Spróbuj ponownie</button>
                <button type="button" className="btn" onClick={() => void signOut()}>Wyloguj</button>
              </div>
            </div>
          </div>
        )
      }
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
    case 'linkError':
      return <EmailLinkError />
    case 'onboarding':
      return <OnboardingScreen />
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
