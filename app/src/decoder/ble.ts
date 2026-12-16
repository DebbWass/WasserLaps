// The watch over Bluetooth (ADR-028, TASK-045): the requests the app writes and the replies it
// reads. Layout: docs/FORMAT.md, "Bluetooth". Taken from the old FINIS app's code and checked
// against the owner's watch: every value matches the same workouts read from its files.
// Over Bluetooth the watch gives one summary per workout; sets and lengths come only by USB.

import { settingsOf, type WatchConfig } from './config'
import type { Stroke } from './decoder'

export const SERVICE = 0xfff0
/** The app writes requests here. */
export const WRITE = 0xfff5
/** The watch answers here, as notifications. */
export const NOTIFY = 0xfff4

export const CODE = {
  warmUp: 0x80,
  count: 0x81,
  settings: 0xb1,
  battery: 0xb7,
  part1: 0x90,
  part2: 0x91,
  date: 0xb0,
  freestyle: 0x92,
  breaststroke: 0x93,
  butterfly: 0x94,
  backstroke: 0x95,
} as const

/** The seven requests that read one workout, in the old app's order. */
export const WORKOUT_PARTS = ['part1', 'part2', 'date', 'freestyle', 'breaststroke', 'butterfly', 'backstroke'] as const
export type WorkoutPart = (typeof WORKOUT_PARTS)[number]

/** Data bytes in each reply; the warm-up's reply is only an echo of the request. */
const DATA_LENGTH: Record<number, number> = {
  [CODE.warmUp]: 0,
  [CODE.count]: 1,
  [CODE.battery]: 1,
  [CODE.settings]: 11,
  [CODE.part1]: 11,
  [CODE.part2]: 12,
  [CODE.date]: 8,
  [CODE.freestyle]: 9,
  [CODE.breaststroke]: 9,
  [CODE.butterfly]: 9,
  [CODE.backstroke]: 9,
}

/** Only read requests exist here: the app never sends the old app's write commands. */
const READ_CODES = new Set<number>(Object.values(CODE))

export class BleError extends Error {}

/** A request: `aa 00 <code> ff`, or `aa 08 <code> <index> ff` for one workout's part. */
export function request(code: number, index?: number): Uint8Array {
  if (!READ_CODES.has(code)) throw new BleError(`not a read request: ${code}`)
  if (index === undefined) return new Uint8Array([0xaa, 0x00, code, 0xff])
  if (!Number.isInteger(index) || index < 0 || index > 255) throw new BleError(`bad workout index ${index}`)
  return new Uint8Array([0xaa, 0x08, code, index, 0xff])
}

const xor = (bytes: Uint8Array, end: number) => {
  let x = 0
  for (let i = 0; i < end; i++) x ^= bytes[i]!
  return x
}

/**
 * The data of a reply to `code`: `aa <n> <code> <data> <xor of all before> ff`, padded with
 * zeros to the notification's size. Throws BleError when the reply is not that.
 */
export function readReply(bytes: Uint8Array, code: number): Uint8Array {
  const n = DATA_LENGTH[code]
  if (n === undefined) throw new BleError(`unknown request ${code}`)
  if (bytes[0] !== 0xaa || bytes[2] !== code) throw new BleError(`not a reply to ${code.toString(16)}`)
  if (code === CODE.warmUp) return new Uint8Array(0)
  const end = 3 + n
  if (bytes.length < end + 2) throw new BleError(`reply to ${code.toString(16)} too short`)
  if (bytes[end] !== xor(bytes, end) || bytes[end + 1] !== 0xff) throw new BleError(`reply to ${code.toString(16)} damaged`)
  return bytes.slice(3, end)
}

const u16 = (d: Uint8Array, i: number) => (d[i]! << 8) | d[i + 1]!
/** hours, minutes, seconds, hundredths. Over Bluetooth the hundredths of durations are 0. */
const seconds = (d: Uint8Array, i: number) => d[i]! * 3600 + d[i + 1]! * 60 + d[i + 2]! + d[i + 3]! / 100
const METRES = 1

export function readCount(data: Uint8Array): number {
  return data[0]!
}

/** The watch's settings, as in WCONFIG.BIN but with the weight's bytes the other way round. */
export function readSettings(data: Uint8Array): WatchConfig {
  const d = (i: number) => data[i]!
  return settingsOf({ weight: u16(data, 0), unit: d(2), pool: d(3), poolUnit: d(4), age: d(5), sex: d(6), wrist: d(7) })
}

export interface BleStroke {
  distanceM: number
  /** Whole seconds. */
  swimS: number
  /** Rounded down to a whole number by the watch. */
  avgStrokesPerLength: number
}

/** One workout's summary over Bluetooth: no sets, lengths or per-stroke calories. */
export interface BleWorkout {
  /** Local wall-clock time, ISO without zone, as in the files. */
  start: string
  /** The same local time read as UTC, as the files' key uses it. */
  startEpoch: number
  distanceM: number
  lengths: number
  poolM: number
  sets: number
  totalS: number
  restS: number
  calories: number
  avgStrokesPerLength: number
  byStroke: Record<Stroke, BleStroke>
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

/** The workout's start: year (2 bytes), month, 0, day, hour, minute, second. */
export function readDate(data: Uint8Array): { start: string; startEpoch: number } {
  const year = u16(data, 0)
  const [month, day, hour, minute, second] = [data[2]!, data[4]!, data[5]!, data[6]!, data[7]!]
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    throw new BleError('bad date')
  }
  return {
    start: `${pad(year, 4)}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:${pad(second)}`,
    startEpoch: Date.UTC(year, month - 1, day, hour, minute, second) / 1000,
  }
}

function readStroke(data: Uint8Array): BleStroke {
  if (data[6] !== METRES) throw new BleError(`unknown distance unit ${data[6]}`)
  return { swimS: seconds(data, 0), distanceM: u16(data, 4), avgStrokesPerLength: u16(data, 7) }
}

/** Puts together the seven replies of one workout, each already checked by readReply. */
export function readWorkout(parts: Record<WorkoutPart, Uint8Array>): BleWorkout {
  const p1 = parts.part1
  const p2 = parts.part2
  if (p1[2] !== METRES) throw new BleError(`unknown distance unit ${p1[2]}`)
  const distanceM = u16(p1, 0)
  const lengths = u16(p1, 3)
  return {
    ...readDate(parts.date),
    distanceM,
    lengths,
    poolM: lengths > 0 ? distanceM / lengths : 0,
    avgStrokesPerLength: u16(p1, 5),
    calories: u16(p1, 7),
    sets: u16(p1, 9),
    totalS: seconds(p2, 0),
    restS: seconds(p2, 4),
    byStroke: {
      freestyle: readStroke(parts.freestyle),
      breaststroke: readStroke(parts.breaststroke),
      butterfly: readStroke(parts.butterfly),
      backstroke: readStroke(parts.backstroke),
    },
  }
}
