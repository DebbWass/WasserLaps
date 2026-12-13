import { describe, expect, it } from 'vitest'
import en from './en.json'
import he from './he.json'

function keys(o: object, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  )
}

describe('translations', () => {
  // Plural forms differ by language (Hebrew also has "two" and "many"), so they are compared
  // by their base key; each language must still have its "other" form.
  const base = (k: string) => k.replace(/_(zero|one|two|few|many|other)$/, '')
  const unique = (ks: string[]) => [...new Set(ks.map(base))].sort()

  it('Hebrew and English have the same keys', () => {
    expect(unique(keys(he))).toEqual(unique(keys(en)))
  })

  it('every plural has its "other" form in both languages', () => {
    for (const lang of [en, he]) {
      const ks = keys(lang)
      for (const k of ks.filter((k) => k !== base(k))) expect(ks, k).toContain(`${base(k)}_other`)
    }
  })

  it('no empty strings', () => {
    for (const lang of [en, he]) {
      for (const k of keys(lang)) {
        const v = k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], lang)
        expect(v, k).not.toBe('')
      }
    }
  })
})
