import { useEffect, useRef } from 'react'

/** Cloudflare Turnstile script (explicit rendering). Allowed by the CSP in vercel.json (script-src, frame-src). */
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

interface TurnstileApi {
  render(el: HTMLElement, options: Record<string, unknown>): string
  reset(id: string): void
  remove(id: string): void
}
declare global {
  interface Window { turnstile?: TurnstileApi }
}

let loading: Promise<TurnstileApi> | null = null
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile missing')))
    script.onerror = () => {
      loading = null
      reject(new Error('turnstile load failed'))
    }
    document.head.appendChild(script)
  })
  return loading
}

/**
 * Turnstile widget (Managed mode). `onToken` gets a one-time token, or null when it expires or fails; bumping
 * `resetKey` asks for a fresh token (each token is valid for one auth call). `onError` reports a script that could
 * not load (blocked network, Cloudflare down).
 */
export function Turnstile({ siteKey, onToken, resetKey, onError }: {
  siteKey: string
  onToken: (token: string | null) => void
  resetKey: number
  onError?: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const widget = useRef<{ api: TurnstileApi; id: string } | null>(null)
  const handlers = useRef({ onToken, onError })
  handlers.current = { onToken, onError }

  useEffect(() => {
    let cancelled = false
    loadTurnstile().then((api) => {
      if (cancelled || !box.current) return
      const id = api.render(box.current, {
        sitekey: siteKey,
        theme: 'light',
        language: 'pl',
        callback: (token: string) => handlers.current.onToken(token),
        'expired-callback': () => handlers.current.onToken(null),
        'error-callback': () => handlers.current.onToken(null),
      })
      widget.current = { api, id }
    }, () => {
      if (!cancelled) handlers.current.onError?.()
    })
    return () => {
      cancelled = true
      if (widget.current) widget.current.api.remove(widget.current.id)
      widget.current = null
    }
  }, [siteKey])

  useEffect(() => {
    if (resetKey > 0 && widget.current) widget.current.api.reset(widget.current.id)
  }, [resetKey])

  return <div className="auth-captcha" ref={box} />
}
