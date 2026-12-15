// Builds small synthetic watch files for tests (docs/DESIGN.md §10): same header, chunk
// stream and scrambling as the real watch (docs/FORMAT.md), with made-up values. Used
// instead of the owner's files, which are never committed.
import type { WatchFile } from './decoder'

const KEY = new TextEncoder().encode('34thxnilsdfjoe5fzc')
export const DEVICE_ID = '0a0b0c0d1122334455667788'

function scramble(p: Uint8Array): Uint8Array {
  return p.map((x, i) => x ^ KEY[i % KEY.length]!)
}

export function header(magic: string, deviceId = DEVICE_ID): Uint8Array {
  const b = new Uint8Array(32)
  b.set(new TextEncoder().encode(magic))
  const v = new DataView(b.buffer)
  for (let k = 0; k < 3; k++) v.setUint32(20 + 4 * k, parseInt(deviceId.slice(8 * k, 8 * k + 8), 16), true)
  return b
}

export interface FakeLength {
  start: number
  duration: number
  strokes: number
  code: number
  rate?: number
}

export interface FakeWorkout {
  id: string
  startEpoch: number
  poolM: number
  restS: number
  lengths: FakeLength[]
  /** Sets as [first length index, count]; their duration spans from the first start to the last end. */
  sets: [number, number][]
  calories?: number
}

const BLOCK_CODES = [3, 5, 6, 4]

export function summaryPayload(w: FakeWorkout): Uint8Array {
  const p = new Uint8Array(140)
  const v = new DataView(p.buffer)
  p.set(new TextEncoder().encode(w.id))
  const n = w.lengths.length
  const setTime = w.sets.reduce((a, [i, c]) => a + setDuration(w, i, c), 0)
  v.setUint32(12, w.startEpoch, true)
  v.setUint16(18, w.sets.length, true)
  v.setFloat32(20, setTime + w.restS, true)
  v.setFloat32(28, w.restS, true)
  v.setFloat32(32, w.lengths.reduce((a, l) => a + l.strokes, 0) / n, true)
  v.setFloat32(36, n * w.poolM, true)
  v.setUint32(40, w.calories ?? 40, true)
  v.setFloat32(44, w.lengths.reduce((a, l) => a + (l.rate ?? 1.5), 0) / n, true)
  v.setFloat32(52, w.poolM, true)
  BLOCK_CODES.forEach((code, k) => {
    const ls = w.lengths.filter((l) => l.code === code)
    const o = 60 + 16 * k
    v.setFloat32(o, ls.length * w.poolM, true)
    v.setFloat32(o + 4, ls.length ? ls.reduce((a, l) => a + l.strokes, 0) / ls.length : 0, true)
    v.setFloat32(o + 8, ls.reduce((a, l) => a + l.duration, 0), true)
  })
  return p
}

function setDuration(w: FakeWorkout, first: number, count: number): number {
  const a = w.lengths[first]!
  const b = w.lengths[first + count - 1]!
  return b.start + b.duration - a.start
}

function eventPayload(kind: 1 | 2, f: { lengths: number; duration: number; start: number; strokes: number; distance: number; code: number; rate: number }): Uint8Array {
  const p = new Uint8Array(36)
  const v = new DataView(p.buffer)
  v.setUint16(0, kind, true)
  v.setUint16(2, kind === 1 ? f.lengths : 0, true)
  v.setFloat32(4, f.duration, true)
  v.setFloat32(8, f.start, true)
  v.setFloat32(16, f.strokes, true)
  v.setFloat32(20, f.distance, true)
  p[27] = f.code
  v.setFloat32(28, f.rate, true)
  return p
}

const chunk = (type: number, payload: Uint8Array) => concat([new Uint8Array([type]), scramble(payload)])

export function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

/** A .WRK file: header, then for each set its lengths followed by the set record, then the summary. */
export function wrkFile(w: FakeWorkout, opts: { truncatedSummaryAfter?: number } = {}): Uint8Array {
  const parts: Uint8Array[] = [header('swim-wrk')]
  w.sets.forEach(([first, count], si) => {
    for (let i = first; i < first + count; i++) {
      const l = w.lengths[i]!
      parts.push(chunk(0x00, eventPayload(2, { lengths: 1, duration: l.duration, start: l.start, strokes: l.strokes, distance: w.poolM, code: l.code, rate: l.rate ?? 1.5 })))
    }
    const ls = w.lengths.slice(first, first + count)
    const codes = new Set(ls.map((l) => l.code))
    parts.push(chunk(0x00, eventPayload(1, {
      lengths: count, duration: setDuration(w, first, count), start: ls[0]!.start,
      strokes: ls.reduce((a, l) => a + l.strokes, 0) / count, distance: count * w.poolM,
      code: codes.size === 1 ? [...codes][0]! : 0, rate: 0,
    })))
    if (opts.truncatedSummaryAfter === si) parts.push(new Uint8Array([0x01]), scramble(summaryPayload(w)).subarray(0, 36))
  })
  parts.push(chunk(0x01, summaryPayload(w)))
  return concat(parts)
}

export function sumFile(ws: FakeWorkout[]): Uint8Array {
  return concat([header('swim-sum'), ...ws.map((w) => scramble(summaryPayload(w)))])
}

/** Two sets of two 25 m freestyle lengths, 30 s each, 0.5 s turns, a minute's rest between. */
export function simpleWorkout(id = '00000001', startEpoch = 1568012152): FakeWorkout {
  return {
    id,
    startEpoch,
    poolM: 25,
    restS: 59,
    lengths: [
      { start: 0, duration: 30, strokes: 20, code: 3 },
      { start: 30.5, duration: 30, strokes: 22, code: 3 },
      { start: 120, duration: 30, strokes: 21, code: 3 },
      { start: 150.5, duration: 30, strokes: 23, code: 3 },
    ],
    sets: [[0, 2], [2, 2]],
  }
}

export function folder(files: Record<string, Uint8Array>, root = 'E:'): WatchFile[] {
  return Object.entries(files).map(([name, bytes]) => ({ path: `${root}/WORKOUTS/${name}`, bytes }))
}

export interface FakeConfig {
  weight?: number
  lb?: boolean
  pool?: number
  poolUnit?: string
  age?: number
  sex?: string
  wrist?: string
}

/** A made-up WCONFIG.BIN (docs/FORMAT.md): 72 kg, 43, female, right wrist, 25 m by default. */
export function configFile(f: FakeConfig = {}): Uint8Array {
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

