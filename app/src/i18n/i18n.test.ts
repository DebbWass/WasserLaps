import { describe, expect, it } from 'vitest'
import en from './en.json'
import he from './he.json'

function keys(o: object, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  )
}

describe('translations', () => {
  it('Hebrew and English have the same keys', () => {
    expect(keys(he).sort()).toEqual(keys(en).sort())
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
