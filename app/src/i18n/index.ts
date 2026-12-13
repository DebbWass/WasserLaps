import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './en.json'
import he from './he.json'
import type { Language } from '../prefs/prefs'

export const resources = { en: { translation: en }, he: { translation: he } } as const

export function initI18n(lng: Language) {
  // Already-initialised instance: just switch language.
  if (i18n.isInitialized) return i18n.changeLanguage(lng)
  return i18n.use(initReactI18next).init({
    resources,
    lng,
    fallbackLng: 'en',
    interpolation: { escapeValue: false }, // React escapes already
  })
}

export default i18n
