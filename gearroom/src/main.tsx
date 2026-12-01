import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/standard.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/700.css'
import './styles/tokens.css'
import './styles/globals.css'
import App from './App.tsx'
import { RootErrorBoundary } from './ui/RootErrorBoundary'
import { Gallery } from './gallery/Gallery'

// Dev-only model gallery for approval screenshots (?gallery); not linked from the UI.
const showGallery = new URLSearchParams(location.search).has('gallery')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      {showGallery ? <Gallery /> : <App />}
    </RootErrorBoundary>
  </StrictMode>,
)
