const KEY = 'gearroom-join-token'
// localStorage (not per-tab) so the token survives the e-mail confirmation link opening in a new tab.
const TTL_MS = 24 * 60 * 60 * 1000

export function saveJoinToken(token: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ token, savedAt: Date.now() }))
  } catch {
    // Storage unavailable: the token is simply lost, the user can paste the link instead.
  }
}

/** Stores the `?join=` token for later (it must survive sign-up, e-mail confirmation and sign-in) and strips it from the URL. */
export function captureJoinToken(url: URL): void {
  const token = url.searchParams.get('join')
  if (token === null) return
  if (token) saveJoinToken(token)
  url.searchParams.delete('join')
  try {
    history.replaceState(history.state, '', url.pathname + url.search + url.hash)
  } catch {
    // Ignore (e.g. sandboxed frames).
  }
}

export function readJoinToken(): string | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === null) return null
    let value: unknown = null
    try {
      value = JSON.parse(raw)
    } catch {
      // Malformed: dropped below.
    }
    const v = value as { token?: unknown; savedAt?: unknown } | null
    if (v && typeof v.token === 'string' && v.token && typeof v.savedAt === 'number' && Date.now() - v.savedAt < TTL_MS) {
      return v.token
    }
    localStorage.removeItem(KEY)
    return null
  } catch {
    return null
  }
}

export function clearJoinToken(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Ignore.
  }
}

/** Accepts a bare token or a whole invitation link and returns the token. */
export function parseJoinInput(input: string): string {
  const text = input.trim()
  try {
    const token = new URL(text).searchParams.get('join')
    if (token) return token
  } catch {
    // Not a URL: treat it as a bare token.
  }
  return text
}
