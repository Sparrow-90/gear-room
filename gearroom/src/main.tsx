import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/standard.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/700.css'
import './styles/tokens.css'
import './styles/motion.css'
import './styles/globals.css'
import App from './App.tsx'
import { captureEmailLink } from './auth/emailLink'
import { captureJoinToken } from './auth/joinToken'
import { RootErrorBoundary } from './ui/RootErrorBoundary'
import { LegalPage } from './ui/legal/LegalPage'
import { legalPageFromPath } from './ui/legal/legalRoute'

// An invitation link (?join=<token>) is stashed before anything else, so it survives sign-up and sign-in.
captureJoinToken(new URL(location.href))
// A sign-up confirmation / password reset link (/potwierdz, /nowe-haslo) is captured and stripped from the URL before the legal-page check.
captureEmailLink(new URL(location.href))

// Dev-only model gallery for approval screenshots (?gallery); not linked from the UI.
const showGallery = import.meta.env.DEV && new URLSearchParams(location.search).has('gallery')
const Gallery = showGallery ? lazy(() => import('./gallery/Gallery').then((m) => ({ default: m.Gallery }))) : null
// Dev-only fixture / gear thumbnail (?thumb=<type>, ?thumb=gear:<category>) for `npm run thumbs`; not linked from the UI.
const showThumb = import.meta.env.DEV && new URLSearchParams(location.search).has('thumb')
// Regulamin / Polityka prywatności (/regulamin, /polityka-prywatnosci): readable without signing in, outside the app's auth gate.
const legalPage = legalPageFromPath(location.pathname)
const Thumb = showThumb ? lazy(() => import('./gallery/Thumb').then((m) => ({ default: m.Thumb }))) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      {legalPage ? <LegalPage page={legalPage} /> : Thumb ? <Suspense fallback={null}><Thumb /></Suspense> : Gallery ? <Suspense fallback={null}><Gallery /></Suspense> : <App />}
    </RootErrorBoundary>
  </StrictMode>,
)
