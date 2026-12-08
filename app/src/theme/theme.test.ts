import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The approved palette (docs/brand/palette.json) is the single source of the colours;
// this test keeps src/styles/theme.css in step with it.
const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
const palette = JSON.parse(read('../../../docs/brand/palette.json'))
const css = read('../styles/theme.css')

function block(theme: 'dark' | 'light'): Record<string, string> {
  const m = css.match(new RegExp(`\\[data-theme='${theme}'\\]\\s*\\{([^}]*)\\}`))
  if (!m?.[1]) throw new Error(`no block for ${theme}`)
  return Object.fromEntries(
    [...m[1].matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((x) => [x[1], x[2]!.toLowerCase()]),
  )
}

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())

describe('theme.css matches docs/brand/palette.json', () => {
  for (const theme of ['dark', 'light'] as const) {
    it(theme, () => {
      const vars = block(theme)
      const p = palette.themes[theme]
      const expected: Record<string, string> = {
        button: p.button ?? p.primary,
        'on-button': p.onButton ?? p.onPrimary,
      }
      for (const [k, v] of Object.entries(p)) {
        if (k === 'stroke') {
          for (const [s, c] of Object.entries(v as Record<string, string>)) expected[`stroke-${s}`] = c
        } else if (typeof v === 'string') expected[kebab(k)] = v
      }
      for (const [k, v] of Object.entries(expected)) expect(vars[k], `--${k}`).toBe(v.toLowerCase())
    })
  }
})
