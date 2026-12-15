// The watch's personal settings as the app keeps them (CR-005, ADR-027): per watch in
// users/{uid}.watchValues, and the weight tracking in users/{uid}/weights. Only decoded
// values are kept, never WCONFIG.BIN itself.
import type { WatchConfig } from '../decoder/config'

const LB_KG = 0.45359237

/** One watch's values, as last read at an import. */
export interface WatchValues {
  weight: number
  weightUnit: 'kg' | 'lb'
  age: number
  sex: 'male' | 'female'
  wrist: 'left' | 'right'
  /** When they were read (ms since 1970). */
  readAt: number
}

/** A point of the weight tracking (users/{uid}/weights/{at}). */
export interface WeightPoint {
  at: number
  weight: number
  weightUnit: 'kg' | 'lb'
  weightKg: number
  age: number
  sex: 'male' | 'female'
  deviceId: string
}

export function valuesOf(c: WatchConfig, readAt: number): WatchValues {
  return { weight: c.weight, weightUnit: c.weightUnit, age: c.age, sex: c.sex, wrist: c.wrist, readAt }
}

function parseValues(raw: unknown): WatchValues | null {
  if (typeof raw !== 'object' || !raw) return null
  const r = raw as Record<string, unknown>
  const int = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0
  if (!int(r.weight) || !int(r.age) || !int(r.readAt)) return null
  if (r.weightUnit !== 'kg' && r.weightUnit !== 'lb') return null
  if (r.sex !== 'male' && r.sex !== 'female') return null
  if (r.wrist !== 'left' && r.wrist !== 'right') return null
  return { weight: r.weight as number, weightUnit: r.weightUnit, age: r.age as number, sex: r.sex, wrist: r.wrist, readAt: r.readAt as number }
}

/** users/{uid}.watchValues, keeping only well-formed entries. */
export function parseWatchValues(raw: unknown): Record<string, WatchValues> {
  const out: Record<string, WatchValues> = {}
  if (typeof raw !== 'object' || !raw) return out
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const p = parseValues(v)
    if (p) out[id] = p
  }
  return out
}

export function parseWeightPoint(raw: unknown): WeightPoint | null {
  if (typeof raw !== 'object' || !raw) return null
  const r = raw as Record<string, unknown>
  const v = parseValues({ ...r, wrist: 'left', readAt: r.at })
  if (!v || typeof r.weightKg !== 'number' || typeof r.deviceId !== 'string') return null
  return { at: v.readAt, weight: v.weight, weightUnit: v.weightUnit, weightKg: r.weightKg, age: v.age, sex: v.sex, deviceId: r.deviceId }
}

/** The values of the watch read last: these are the current ones (ADR-027). */
export function currentWatch(all: Record<string, WatchValues>): { deviceId: string; values: WatchValues } | null {
  let best: { deviceId: string; values: WatchValues } | null = null
  for (const [deviceId, values] of Object.entries(all)) if (!best || values.readAt > best.values.readAt) best = { deviceId, values }
  return best
}

export type Field = 'weight' | 'age' | 'sex' | 'wrist'

/** What differs between two watches' values (weight and its unit count as one). */
export function differences(a: WatchValues, b: WatchValues): Field[] {
  const out: Field[] = []
  if (a.weight !== b.weight || a.weightUnit !== b.weightUnit) out.push('weight')
  if (a.age !== b.age) out.push('age')
  if (a.sex !== b.sex) out.push('sex')
  if (a.wrist !== b.wrist) out.push('wrist')
  return out
}

/** Other watches whose values differ from the current watch's. */
export function disagreeing(all: Record<string, WatchValues>): { deviceId: string; values: WatchValues; fields: Field[] }[] {
  const cur = currentWatch(all)
  if (!cur) return []
  return Object.entries(all)
    .filter(([id]) => id !== cur.deviceId)
    .map(([deviceId, values]) => ({ deviceId, values, fields: differences(values, cur.values) }))
    .filter((d) => d.fields.length > 0)
}

/** The same day of the next month, kept within that month (31 January → 28 or 29 February). */
export function monthAfter(at: number): number {
  const d = new Date(at)
  const day = d.getDate()
  const next = new Date(d)
  next.setDate(1)
  next.setMonth(next.getMonth() + 1)
  const last = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()
  next.setDate(Math.min(day, last))
  return next.getTime()
}

/**
 * Whether an import adds a point to the weight tracking (CR-005): weight, its unit, age or
 * sex changed since the last point, or a month has passed since it.
 */
export function addsPoint(last: WeightPoint | null, v: WatchValues, now: number): boolean {
  if (!last) return true
  if (last.weight !== v.weight || last.weightUnit !== v.weightUnit || last.age !== v.age || last.sex !== v.sex) return true
  return now >= monthAfter(last.at)
}

export function pointOf(v: WatchValues, deviceId: string, at: number): WeightPoint {
  return { at, weight: v.weight, weightUnit: v.weightUnit, weightKg: toKg(v.weight, v.weightUnit), age: v.age, sex: v.sex, deviceId }
}

export function toKg(weight: number, unit: 'kg' | 'lb'): number {
  return unit === 'kg' ? weight : Math.round(weight * LB_KG * 10) / 10
}

/** A point's weight in the given unit, one decimal at most. */
export function weightIn(p: WeightPoint, unit: 'kg' | 'lb'): number {
  if (p.weightUnit === unit) return p.weight
  return unit === 'kg' ? p.weightKg : Math.round((p.weightKg / LB_KG) * 10) / 10
}
