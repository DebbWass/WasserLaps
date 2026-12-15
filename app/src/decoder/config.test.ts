// WCONFIG.BIN reader (TASK-041). Synthetic files with made-up values; the owner's own files
// are checked only where they exist (personal data is never committed).
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ConfigError, readConfig } from './config'
import { decodeWatch } from './decoder'

interface Fake {
  weight?: number
  lb?: boolean
  pool?: number
  poolUnit?: string
  age?: number
  sex?: string
  wrist?: string
}

function fakeConfig(f: Fake = {}): Uint8Array {
  const b = new Uint8Array(88)
  const weight = f.weight ?? 72
  b[0] = weight & 0xff
  b[1] = weight >> 8
  b[2] = f.lb ? 1 : 0
  b[3] = f.pool ?? 25
  b[4] = (f.poolUnit ?? 'M').charCodeAt(0)
  b[5] = f.age ?? 43
  b[6] = (f.sex ?? 'F').charCodeAt(0)
  b[7] = (f.wrist ?? 'R').charCodeAt(0)
  b[86] = 0xcd
  b[87] = 0xab
  return b
}

describe('readConfig', () => {
  it('reads weight, age, sex, wrist and pool', () => {
    expect(readConfig(fakeConfig())).toEqual({
      weight: 72,
      weightUnit: 'kg',
      weightKg: 72,
      age: 43,
      sex: 'female',
      wrist: 'right',
      pool: 25,
      poolUnit: 'm',
    })
  })

  it('reads the other choices', () => {
    const c = readConfig(fakeConfig({ sex: 'M', wrist: 'L', pool: 25, poolUnit: 'Y' }))
    expect([c.sex, c.wrist, c.poolUnit]).toEqual(['male', 'left', 'yd'])
  })

  it('reads a weight over 255 as two bytes, little-endian', () => {
    expect(readConfig(fakeConfig({ weight: 300, lb: true })).weight).toBe(300)
  })

  it('converts pounds to kilograms', () => {
    const c = readConfig(fakeConfig({ weight: 165, lb: true }))
    expect([c.weight, c.weightUnit, c.weightKg]).toEqual([165, 'lb', 74.8])
  })

  it('refuses a file of another size, without the end mark, or with unknown letters', () => {
    expect(() => readConfig(new Uint8Array(87))).toThrow(ConfigError)
    const noMark = fakeConfig()
    noMark[87] = 0
    expect(() => readConfig(noMark)).toThrow(ConfigError)
    expect(() => readConfig(fakeConfig({ sex: 'X' }))).toThrow(ConfigError)
    expect(() => readConfig(fakeConfig({ wrist: 'X' }))).toThrow(ConfigError)
    expect(() => readConfig(fakeConfig({ poolUnit: 'X' }))).toThrow(ConfigError)
  })
})

// The owner's watches: both files read, they agree on every field, and the pool length
// matches every workout's pool. No value is written here, so none is committed.
const watchDir = process.env.SWIMWATCH_WATCH_DIR ?? join(resolve(__dirname, '../../..'), 'watchFiles')
const watches = ['watch1', 'watch2'].filter((w) => existsSync(join(watchDir, w, 'WCONFIG.BIN')))

describe.skipIf(watches.length < 2)("readConfig on the owner's watches", () => {
  it('both read, agree, and match the pool of every workout', () => {
    const configs = watches.map((w) => readConfig(new Uint8Array(readFileSync(join(watchDir, w, 'WCONFIG.BIN')))))
    expect(configs[1]).toEqual(configs[0])
    const c = configs[0]!
    expect(c.age).toBeGreaterThan(0)
    expect(c.weight).toBeGreaterThan(0)
    for (const w of watches) {
      const files = readdirSync(join(watchDir, w, 'WORKOUTS')).map((name) => ({
        path: `${w}/WORKOUTS/${name}`,
        bytes: new Uint8Array(readFileSync(join(watchDir, w, 'WORKOUTS', name))),
      }))
      const { workouts } = decodeWatch(files)
      expect(workouts.length).toBeGreaterThan(0)
      for (const wk of workouts) expect(wk.summary.poolM).toBe(c.poolUnit === 'm' ? c.pool : Math.round(c.pool * 0.9144))
    }
  })
})
