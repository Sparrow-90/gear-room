/** Public Cloudflare Turnstile site key (Production only). Empty locally, in E2E and on preview builds: no CAPTCHA. */
export const TURNSTILE_SITE_KEY: string = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) ?? ''
