const KEY = 'gearroom-join-token'

/** Stores the `?join=` token for later (it must survive sign-up, e-mail confirmation and sign-in) and strips it from the URL. */
export function captureJoinToken(url: URL): void {
  const token = url.searchParams.get('join')
  if (token === null) return
  if (token) {
    try {
      sessionStorage.setItem(KEY, token)
    } catch {
      // Storage unavailable: the token is simply lost, the user can paste the link instead.
    }
  }
  url.searchParams.delete('join')
  try {
    history.replaceState(history.state, '', url.pathname + url.search + url.hash)
  } catch {
    // Ignore (e.g. sandboxed frames).
  }
}

export function readJoinToken(): string | null {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function clearJoinToken(): void {
  try {
    sessionStorage.removeItem(KEY)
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
