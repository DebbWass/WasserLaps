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
  const poolUnit = ascii(b(4))
  const sex = ascii(b(6))
  const wrist = ascii(b(7))
  if (poolUnit !== 'M' && poolUnit !== 'Y') throw new ConfigError(`unknown pool unit ${b(4)}`)
  if (sex !== 'M' && sex !== 'F') throw new ConfigError(`unknown sex ${b(6)}`)
  if (wrist !== 'L' && wrist !== 'R') throw new ConfigError(`unknown wrist ${b(7)}`)
  const weight = b(0) | (b(1) << 8)
  const weightUnit = b(2) === 0 ? 'kg' : 'lb'
  return {
    weight,
    weightUnit,
    weightKg: weightUnit === 'kg' ? weight : Math.round(weight * LB_KG * 10) / 10,
    age: b(5),
    sex: sex === 'M' ? 'male' : 'female',
    wrist: wrist === 'L' ? 'left' : 'right',
    pool: b(3),
    poolUnit: poolUnit === 'M' ? 'm' : 'yd',
  }
}
