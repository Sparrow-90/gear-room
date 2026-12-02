import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/standard.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/700.css'
import './styles/tokens.css'
import './styles/globals.css'
import App from './App.tsx'
import { captureJoinToken } from './auth/joinToken'
import { RootErrorBoundary } from './ui/RootErrorBoundary'

// An invitation link (?join=<token>) is stashed before anything else, so it survives sign-up and sign-in.
captureJoinToken(new URL(location.href))

// Dev-only model gallery for approval screenshots (?gallery); not linked from the UI.
const showGallery = import.meta.env.DEV && new URLSearchParams(location.search).has('gallery')
const Gallery = showGallery ? lazy(() => import('./gallery/Gallery').then((m) => ({ default: m.Gallery }))) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      {Gallery ? <Suspense fallback={null}><Gallery /></Suspense> : <App />}
    </RootErrorBoundary>
  </StrictMode>,
)
