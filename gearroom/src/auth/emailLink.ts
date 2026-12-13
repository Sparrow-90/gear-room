import { saveJoinToken } from './joinToken'

export type EmailLinkKind = 'email' | 'recovery'
/** `tokenHash === null` means a damaged link: the token is missing or `type` does not match the path. */
export interface EmailLink {
  kind: EmailLinkKind
  tokenHash: string | null
}

const PATHS: Record<string, EmailLinkKind> = { '/potwierdz': 'email', '/nowe-haslo': 'recovery' }

let pending: EmailLink | null = null

/** Recognises a sign-up confirmation / password reset link. From `next` only the `join` token is taken, never a redirect. */
export function parseEmailLink(url: URL): { link: EmailLink | null; join: string | null } {
  const path = url.pathname.replace(/^\/+/, '/').replace(/\/$/, '')
  const kind = PATHS[path]
  if (!kind) return { link: null, join: null }
  const tokenHash = url.searchParams.get('token_hash')
  const valid = !!tokenHash && url.searchParams.get('type') === kind
  let join: string | null = null
  const next = url.searchParams.get('next')
  if (next) {
    try {
      join = new URL(next).searchParams.get('join') || null
    } catch {
      // Not a URL: no join token.
    }
  }
  return { link: { kind, tokenHash: valid ? tokenHash : null }, join }
}

/** Stashes the link (and the invitation token riding in `next`) and strips the URL, so the one-time token never lingers in the address bar. */
export function captureEmailLink(url: URL): void {
  const { link, join } = parseEmailLink(url)
  if (!link) return
  if (join) saveJoinToken(join)
  pending = link
  try {
    history.replaceState(history.state, '', '/')
  } catch {
    // Ignore (e.g. sandboxed frames).
  }
}

/** Returns the captured link once; later calls give null. */
export function takeEmailLink(): EmailLink | null {
  const link = pending
  pending = null
  return link
}
