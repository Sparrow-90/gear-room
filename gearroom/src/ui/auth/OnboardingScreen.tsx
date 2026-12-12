import { LegalLinks } from '../legal/LegalLinks'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { NETWORK_MESSAGE, rpcErrorMessage } from '../../auth/errors'
import { clearJoinToken, parseJoinInput, readJoinToken } from '../../auth/joinToken'
import { supabase } from '../../auth/supabaseClient'
import { useAuthStore } from '../../auth/useAuthStore'
import '../shared.css'
import './AuthScreen.css'
import { DeleteAccountDialog } from '../DeleteAccountDialog'
import { AuthBrand } from './AuthScreen'
import { ROLE_LABEL } from '../team/teamShared'

interface Invitation {
  id: string
  workspace_name: string
  role: string
  expires_at: string
}

type Section = 'invitations' | 'code' | 'create'
interface Problem { section: Section; text: string; focus: boolean }

type RpcResult = { ok: true; data: Record<string, unknown> } | { ok: false; code: string | null; text: string }

/** Calls a membership RPC; transport errors become the network message, `{ok:false}` payloads keep their code. */
async function callRpc(name: string, args?: Record<string, unknown>): Promise<RpcResult> {
  if (!supabase) return { ok: false, code: null, text: NETWORK_MESSAGE }
  try {
    const { data, error } = await supabase.rpc(name, args)
    if (error || !data || typeof data !== 'object') return { ok: false, code: null, text: NETWORK_MESSAGE }
    const payload = data as Record<string, unknown>
    if (payload.ok === true) return { ok: true, data: payload }
    const code = typeof payload.error === 'string' ? payload.error : ''
    return { ok: false, code, text: rpcErrorMessage(code) }
  } catch {
    return { ok: false, code: null, text: NETWORK_MESSAGE }
  }
}

export function OnboardingScreen() {
  const refreshMembership = useAuthStore((s) => s.refreshMembership)
  const signOut = useAuthStore((s) => s.signOut)
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [code, setCode] = useState(() => readJoinToken() ?? '')
  const [name, setName] = useState('')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const codeRef = useRef<HTMLInputElement>(null)
  const errorRef = useRef<HTMLParagraphElement>(null)

  const loadInvitations = useCallback(async () => {
    const res = await callRpc('pending_invitations')
    if (res.ok) {
      const list = res.data.invitations
      setInvitations(Array.isArray(list) ? (list as Invitation[]) : [])
    } else {
      setProblem({ section: 'invitations', text: res.text, focus: false })
    }
  }, [])

  useEffect(() => {
    codeRef.current?.focus()
    // Initial fetch; its result lands in state asynchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadInvitations()
  }, [loadInvitations])

  useEffect(() => {
    if (problem?.focus) errorRef.current?.focus()
  }, [problem])

  /** Runs one action: busy while pending, success hands over to the auth store, errors stay in their section. */
  const act = async (section: Section, call: () => Promise<RpcResult>, onInvalid?: () => void) => {
    if (busy) return
    setProblem(null)
    setBusy(true)
    try {
      const res = await call()
      if (res.ok) {
        clearJoinToken()
        await refreshMembership()
        return
      }
      if (res.code === 'INVITE_INVALID') {
        onInvalid?.()
        if (section === 'invitations') await loadInvitations()
      }
      setProblem({ section, text: res.text, focus: true })
      if (res.code === 'ALREADY_MEMBER') {
        clearJoinToken()
        void refreshMembership()
      }
    } finally {
      setBusy(false)
    }
  }

  const accept = (inv: Invitation) =>
    act('invitations', () => callRpc('accept_invitation', { p_invitation_id: inv.id }))

  const join = (e: FormEvent) => {
    e.preventDefault()
    const token = parseJoinInput(code)
    if (!token) {
      setProblem({ section: 'code', text: rpcErrorMessage('INVITE_INVALID'), focus: true })
      return
    }
    void act('code', () => callRpc('join_with_code', { p_token: token }), clearJoinToken)
  }

  const create = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setProblem({ section: 'create', text: rpcErrorMessage('EMPTY_NAME'), focus: true })
      return
    }
    void act('create', () => callRpc('create_workspace', { p_name: trimmed }))
  }

  const alertFor = (section: Section) =>
    problem?.section === section && (
      <p className="auth-card__error" role="alert" ref={errorRef} tabIndex={-1}>{problem.text}</p>
    )

  return (
    <div className="auth-screen">
      <AuthBrand />
      <div className="auth-card">
        <h1 className="auth-card__title">DOŁĄCZ DO ORGANIZACJI</h1>
        <div className="auth-card__body">
          {invitations.length > 0 && (
            <section className="auth-section" aria-label="Zaproszenia">
              <h2 className="auth-section__title">Zaproszenia</h2>
              <ul className="auth-invites">
                {invitations.map((inv) => (
                  <li key={inv.id} className="auth-invites__item">
                    <span>{inv.workspace_name} · {ROLE_LABEL[inv.role === 'admin' ? 'admin' : 'member']}</span>
                    <button
                      type="button"
                      className="btn btn--primary"
                      disabled={busy}
                      aria-label={`Dołącz do ${inv.workspace_name}`}
                      onClick={() => void accept(inv)}
                    >
                      Dołącz
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {alertFor('invitations')}
          <form className="auth-section" onSubmit={join}>
            <h2 className="auth-section__title">Mam kod lub link</h2>
            <label className="auth-field">
              <span>Kod zaproszenia</span>
              <input ref={codeRef} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
            </label>
            {alertFor('code')}
            <button type="submit" className="btn btn--primary" disabled={busy}>Dołącz</button>
          </form>
        </div>
      </div>
      <form className="auth-card" onSubmit={create}>
        <h2 className="auth-card__title">UTWÓRZ ORGANIZACJĘ</h2>
        <div className="auth-card__body">
          <label className="auth-field">
            <span>Nazwa organizacji</span>
            <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoComplete="organization" />
          </label>
          {alertFor('create')}
          <button type="submit" className="btn btn--primary" disabled={busy}>Utwórz</button>
        </div>
      </form>
      <div className="auth-card__links">
        <button type="button" className="auth-card__link" onClick={() => void signOut()}>Wyloguj</button>
        <button type="button" className="auth-card__link" onClick={() => setDeleteOpen(true)}>Usuń konto</button>
      </div>
      <LegalLinks />
      {deleteOpen && <DeleteAccountDialog onClose={() => setDeleteOpen(false)} />}
    </div>
  )
}
