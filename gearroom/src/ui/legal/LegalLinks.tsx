import { LEGAL_PATHS } from './legalRoute'

/** Props for a link to a legal page: a new tab, so an open form or build draft is never lost. */
export const legalLink = (page: keyof typeof LEGAL_PATHS) =>
  ({ href: LEGAL_PATHS[page], target: '_blank', rel: 'noopener' }) as const

/** Footer links under the sign-in / onboarding cards. */
export function LegalLinks() {
  return (
    <nav className="legal-links" aria-label="Dokumenty">
      <a {...legalLink('terms')}>Regulamin</a>
      <a {...legalLink('privacy')}>Polityka prywatności</a>
    </nav>
  )
}
