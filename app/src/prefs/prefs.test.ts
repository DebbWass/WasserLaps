import { describe, expect, it } from 'vitest'
import { applyToDocument, loadPrefs, resolveLanguage, savePrefs } from './prefs'

function memory() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('preferences', () => {
  it('defaults to the device language and the dark theme', () => {
    expect(loadPrefs(memory())).toEqual({ language: 'auto', theme: 'dark', units: 'm' })
  })

  it('survives a reload', () => {
    const s = memory()
    savePrefs({ language: 'en', theme: 'light', units: 'yd' }, s)
    expect(loadPrefs(s)).toEqual({ language: 'en', theme: 'light', units: 'yd' })
  })

  it('ignores damaged stored values', () => {
    const s = memory()
    s.setItem('wasserlaps.prefs', '{not json')
    expect(loadPrefs(s).theme).toBe('dark')
    s.setItem('wasserlaps.prefs', '{"language":"fr","theme":"pink","units":"km"}')
    expect(loadPrefs(s)).toEqual({ language: 'auto', theme: 'dark', units: 'm' })
  })

  it('picks Hebrew only for a Hebrew device', () => {
    expect(resolveLanguage('auto', ['he-IL', 'en'])).toBe('he')
    expect(resolveLanguage('auto', ['iw'])).toBe('he')
    expect(resolveLanguage('auto', ['en-US', 'he'])).toBe('en')
    expect(resolveLanguage('auto', ['de-DE'])).toBe('en')
    expect(resolveLanguage('auto', [])).toBe('en')
    expect(resolveLanguage('he', ['en-US'])).toBe('he')
  })

  it('sets direction, language and theme on the page', () => {
    applyToDocument('he', 'light')
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('he')
    expect(document.documentElement.dataset.theme).toBe('light')
    applyToDocument('en', 'dark')
    expect(document.documentElement.dir).toBe('ltr')
  })
})
