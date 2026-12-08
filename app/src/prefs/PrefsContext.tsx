import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { initI18n } from '../i18n'
import { applyToDocument, loadPrefs, resolveLanguage, savePrefs, type Language, type Prefs } from './prefs'

interface PrefsValue {
  prefs: Prefs
  language: Language
  setPrefs: (p: Partial<Prefs>) => void
}

const PrefsContext = createContext<PrefsValue | null>(null)

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setState] = useState<Prefs>(() => loadPrefs())
  const language = resolveLanguage(prefs.language, navigator.languages ?? [navigator.language])

  useEffect(() => {
    applyToDocument(language, prefs.theme)
    void initI18n(language)
  }, [language, prefs.theme])

  const value = useMemo<PrefsValue>(
    () => ({
      prefs,
      language,
      setPrefs: (p) =>
        setState((old) => {
          const next = { ...old, ...p }
          savePrefs(next)
          return next
        }),
    }),
    [prefs, language],
  )
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePrefs(): PrefsValue {
  const v = useContext(PrefsContext)
  if (!v) throw new Error('usePrefs outside PrefsProvider')
  return v
}
