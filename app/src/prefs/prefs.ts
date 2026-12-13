// Display preferences: language and theme.
// Until sign-in exists (INC-2) they live in this browser only; INC-2 saves them per user
// in Firestore (REQ-011, REQ-017) and keeps this as the signed-out fallback.

export type LanguagePref = 'auto' | 'he' | 'en'
export type Language = 'he' | 'en'
export type Theme = 'dark' | 'light'

const KEY = 'wasserlaps.prefs'

export interface Prefs {
  language: LanguagePref
  theme: Theme
}

export const DEFAULT_PREFS: Prefs = { language: 'auto', theme: 'dark' } // dark by default (ADR-012)

export function loadPrefs(storage: Pick<Storage, 'getItem'> = localStorage): Prefs {
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? '{}') as Partial<Prefs>
    return {
      language: raw.language === 'he' || raw.language === 'en' ? raw.language : 'auto',
      theme: raw.theme === 'light' ? 'light' : 'dark',
    }
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

export function savePrefs(p: Prefs, storage: Pick<Storage, 'setItem'> = localStorage): void {
  storage.setItem(KEY, JSON.stringify(p))
}

/** Hebrew if the device language is Hebrew, otherwise English (REQ-011). */
export function resolveLanguage(pref: LanguagePref, deviceLanguages: readonly string[]): Language {
  if (pref !== 'auto') return pref
  const first = deviceLanguages[0]?.toLowerCase() ?? 'en'
  return first.startsWith('he') || first.startsWith('iw') ? 'he' : 'en'
}

export function applyToDocument(lang: Language, theme: Theme, doc: Document = document): void {
  const html = doc.documentElement
  html.lang = lang
  html.dir = lang === 'he' ? 'rtl' : 'ltr'
  html.dataset.theme = theme
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#04182A' : '#F2F8FB')
}
