import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/theme.css'
import './styles/app.css'
import { App } from './App'
import { AuthProvider } from './auth/AuthContext'
import { initI18n } from './i18n'
import { applyToDocument, loadPrefs, resolveLanguage } from './prefs/prefs'
import { PrefsProvider } from './prefs/PrefsContext'

// Apply language, direction and theme before the first paint, so the page never flashes
// light or left-to-right.
const prefs = loadPrefs()
const language = resolveLanguage(prefs.language, navigator.languages ?? [navigator.language])
applyToDocument(language, prefs.theme)

void initI18n(language).then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <PrefsProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </PrefsProvider>
    </StrictMode>,
  )
})
