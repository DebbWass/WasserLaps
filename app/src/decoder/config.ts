// The watch's personal settings in WCONFIG.BIN (CR-005, TASK-041). Layout: docs/FORMAT.md,
// "WCONFIG.BIN". Only these decoded values are ever kept, never the file itself.

export const CONFIG_SIZE = 88

export interface WatchConfig {
  /** Whole units, as set on the watch. */
  weight: number
  weightUnit: 'kg' | 'lb'
  /** Weight in kilograms, one decimal; the same as `weight` when the unit is kg. */
  weightKg: number
  age: number
  sex: 'male' | 'female'
  wrist: 'left' | 'right'
  pool: number
  poolUnit: 'm' | 'yd'
}

export class ConfigError extends Error {}

const LB_KG = 0.45359237
const ascii = (b: number) => String.fromCharCode(b)

/** Reads WCONFIG.BIN. Throws ConfigError when the file is not a watch settings file. */
export function readConfig(bytes: Uint8Array): WatchConfig {
  if (bytes.length !== CONFIG_SIZE) throw new ConfigError(`expected ${CONFIG_SIZE} bytes, got ${bytes.length}`)
  if (bytes[86] !== 0xcd || bytes[87] !== 0xab) throw new ConfigError('no end mark')
  const b = (i: number) => bytes[i]!
  return settingsOf({ weight: b(0) | (b(1) << 8), unit: b(2), pool: b(3), poolUnit: b(4), age: b(5), sex: b(6), wrist: b(7) })
}

/** The same settings as raw bytes, from the file or from the watch over Bluetooth (ADR-028). */
export interface RawSettings {
  weight: number
  unit: number
  pool: number
  poolUnit: number
  age: number
  sex: number
  wrist: number
}

/** Checks and names raw settings. Throws ConfigError on an unknown letter. */
export function settingsOf(r: RawSettings): WatchConfig {
  const poolUnit = ascii(r.poolUnit)
  const sex = ascii(r.sex)
  const wrist = ascii(r.wrist)
  if (poolUnit !== 'M' && poolUnit !== 'Y') throw new ConfigError(`unknown pool unit ${r.poolUnit}`)
  if (sex !== 'M' && sex !== 'F') throw new ConfigError(`unknown sex ${r.sex}`)
  if (wrist !== 'L' && wrist !== 'R') throw new ConfigError(`unknown wrist ${r.wrist}`)
  const weightUnit = r.unit === 0 ? 'kg' : 'lb'
  return {
    weight: r.weight,
    weightUnit,
    weightKg: weightUnit === 'kg' ? r.weight : Math.round(r.weight * LB_KG * 10) / 10,
    age: r.age,
    sex: sex === 'M' ? 'male' : 'female',
    wrist: wrist === 'L' ? 'left' : 'right',
    pool: r.pool,
    poolUnit: poolUnit === 'M' ? 'm' : 'yd',
  }
}
