import { LEGAL_COPYRIGHT, LEGAL_PATHS } from './legalRoute'

/** Props for a link to a legal page: a new tab, so an open form or build draft is never lost. */
export const legalLink = (page: keyof typeof LEGAL_PATHS) =>
  ({ href: LEGAL_PATHS[page], target: '_blank', rel: 'noopener' }) as const

/** Footer under the sign-in / onboarding cards: author credit and links to the legal pages. */
export function LegalLinks() {
  return (
    <footer className="legal-links">
      <span>{LEGAL_COPYRIGHT}</span>
      <nav className="legal-links__nav" aria-label="Dokumenty">
        <a {...legalLink('terms')}>Regulamin</a>
        <a {...legalLink('privacy')}>Polityka prywatności</a>
      </nav>
    </footer>
  )
}
