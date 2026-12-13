/** Public legal pages, served by the app itself (vercel.json rewrites both paths to index.html). */
export type LegalPageId = 'terms' | 'privacy'

export const LEGAL_PATHS: Record<LegalPageId, string> = { terms: '/regulamin', privacy: '/polityka-prywatnosci' }

/** The legal page for a URL path (a trailing slash is fine), or null for every other path. */
export function legalPageFromPath(pathname: string): LegalPageId | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (path === LEGAL_PATHS.terms) return 'terms'
  if (path === LEGAL_PATHS.privacy) return 'privacy'
  return null
}

/** Contact and data controller named in both documents (user decisions, 2026-12-08). */
export const LEGAL_CONTACT = 'gearroom.powiadomienia@gmail.com'
export const LEGAL_CONTROLLER = 'Mateusz Wróbel'
/** Author credit in the footers of the sign-in screens and legal pages (year of first publication). */
export const LEGAL_COPYRIGHT = `© 2026 ${LEGAL_CONTROLLER}`
export const LEGAL_EFFECTIVE = 'Obowiązuje od 9 grudnia 2026 r.'
/**
 * Version of the Regulamin accepted at sign-up, stored in the account's metadata (`terms_version`); the acceptance
 * time is the account's creation time (`auth.users.created_at`, server clock). Change it together with
 * LEGAL_EFFECTIVE when the Regulamin changes.
 */
export const LEGAL_VERSION = '2026-12-09'
