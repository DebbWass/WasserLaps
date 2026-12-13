// Display preferences: language, theme and units (REQ-010, REQ-011, REQ-017).
// Kept in this browser for the signed-out screens, and per user in Firestore
// (users/{uid}.settings, docs/DESIGN.md §3) so every device opens with the same choices.

export type LanguagePref = 'auto' | 'he' | 'en'
export type Language = 'he' | 'en'
export type Theme = 'dark' | 'light'
export type Units = 'm' | 'yd'

const KEY = 'wasserlaps.prefs'

export interface Prefs {
  language: LanguagePref
  theme: Theme
  units: Units
}

export const DEFAULT_PREFS: Prefs = { language: 'auto', theme: 'dark', units: 'm' } // dark by default (ADR-012)

/** Keeps only known values; anything else falls back to the default. */
export function parsePrefs(raw: unknown): Prefs {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Partial<Record<keyof Prefs, unknown>>
  return {
    language: r.language === 'he' || r.language === 'en' ? r.language : 'auto',
    theme: r.theme === 'light' ? 'light' : 'dark',
    units: r.units === 'yd' ? 'yd' : 'm',
  }
}

export function loadPrefs(storage: Pick<Storage, 'getItem'> = localStorage): Prefs {
  try {
    return parsePrefs(JSON.parse(storage.getItem(KEY) ?? '{}'))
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
