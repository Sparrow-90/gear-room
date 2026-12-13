import { useEffect } from 'react'
import { AuthBrand } from '../auth/AuthScreen'
import { LEGAL_COPYRIGHT, LEGAL_PATHS, type LegalPageId } from './legalRoute'
import { PrivacyContent, TermsContent } from './legalTexts'
import './LegalPage.css'

const TITLES: Record<LegalPageId, string> = { terms: 'Regulamin', privacy: 'Polityka prywatności' }

/** Regulamin / Polityka prywatności: readable without signing in, in the app's look. */
export function LegalPage({ page }: { page: LegalPageId }) {
  useEffect(() => {
    document.title = `${TITLES[page]} · Gear Room`
  }, [page])
  const other: LegalPageId = page === 'terms' ? 'privacy' : 'terms'
  return (
    <div className="legal-page">
      <header className="legal-page__head">
        <a href="/" className="legal-page__brand" aria-label="Gear Room — strona główna"><AuthBrand /></a>
        <a href="/" className="legal-page__back">← Wróć do Gear Room</a>
      </header>
      <article className="legal-page__doc">
        {page === 'terms' ? <TermsContent /> : <PrivacyContent />}
      </article>
      <footer className="legal-page__foot">
        <span className="legal-page__copyright">{LEGAL_COPYRIGHT}</span>
        <a href={LEGAL_PATHS[other]}>{TITLES[other]}</a>
      </footer>
    </div>
  )
}
