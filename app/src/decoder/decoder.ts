// Decoder for the swim watch's files, run in the browser (INC-1, NFR-008).
// A line-by-line port of tools/swimwatch.py, which stays the reference: the golden test
// (decoder.golden.test.ts) checks that both give the same values for every workout.
// File format: docs/FORMAT.md. Sets and checks: CR-001.

export const DECODER_VERSION = 1

const KEY = new TextEncoder().encode('34thxnilsdfjoe5fzc')
const HEADER = 32
const SUMMARY = 0x01
const EVENT = 0x00
const CHUNK_SIZES: Record<number, number> = { [SUMMARY]: 140, [EVENT]: 36 }
/** Seen once (second watch, workout 9): a summary cut off after 36 bytes. */
const TRUNCATED_SUMMARY = 36
/** Rebuilding sets: a pause longer than this between two lengths starts a new set. */
export const SET_GAP_S = 1.0

export type Stroke = 'freestyle' | 'breaststroke' | 'backstroke' | 'butterfly'
/** From six 4x20 m medley sets, all in the order 6,5,4,3 = fly, back, breast, free. 0 on a set = mixed. */
export const STROKES: Record<number, Stroke> = { 3: 'freestyle', 4: 'breaststroke', 5: 'backstroke', 6: 'butterfly' }
/** Stroke code held by summary blocks 0..3. */
const STROKE_BLOCKS = [3, 5, 6, 4] as const

export interface StrokeTotals {
  distanceM: number
  avgStrokesPerLength: number
  swimS: number
  calories: number
}

export interface Summary {
  workout: string
  startEpoch: number
  /** Local wall-clock time, ISO without zone: the watch stores local time as if it were UTC. */
  start: string
  sets: number
  totalS: number
  restS: number
  avgStrokesPerLength: number
  distanceM: number
  calories: number
  /** Mean of the per-length watch stroke rate; meaning probable, not shown (Q5). */
  watchStrokeRateAvg: number
  poolM: number
  byStroke: Record<Stroke, StrokeTotals>
}

/** kind 'length' = one pool length; kind 'set' = a group of lengths. */
export interface WatchEvent {
  kind: 'length' | 'set'
  lengths: number
  durationS: number
  startS: number
  /** For a length: strokes in it. For a set: mean strokes per length. */
  strokes: number
  distanceM: number
  strokeCode: number
  /** Seconds per stroke cycle as measured by the watch (docs/FORMAT.md); not on rebuilt sets. */
  watchStrokeRate?: number
}

export interface Workout {
  /** Workout number on the watch, e.g. "00000001". */
  id: string
  deviceId: string
  /** "{deviceId}_{startEpoch}": the identity used against duplicates (REQ-002). */
  key: string
  summary: Summary
  lengths: WatchEvent[]
  /** The watch's own sets, or sets rebuilt from the lengths when set checks fail. */
  sets: WatchEvent[]
  setsRebuilt: boolean
  criticalChecks: Record<string, boolean>
  setChecks: Record<string, boolean>
  warnings: string[]
  /** Name of the .WRK file, for the debug copy (CR-002). */
  fileName: string
}

export interface Failure {
  file: string
  reason: string
}

export interface DecodeResult {
  /** Workouts that passed every critical check, ready to import. */
  workouts: Workout[]
  /** Workouts or files that cannot be imported, with a readable reason (AC-009). */
  failures: Failure[]
  /** Warnings that are not about one workout (for example a missing WORKOUTS.SUM). */
  warnings: string[]
  deviceId: string | null
}

export interface WatchFile {
  /** Path inside the chosen folder, e.g. "E:/WORKOUTS/00000001.WRK" or "WORKOUTS/WORKOUTS.SUM". */
  path: string
  bytes: Uint8Array
}

export class DecodeError extends Error {}

function unscramble(payload: Uint8Array): DataView {
  const out = new Uint8Array(payload.length)
  for (let i = 0; i < payload.length; i++) out[i] = payload[i]! ^ KEY[i % KEY.length]!
  return new DataView(out.buffer)
}

const f32 = (v: DataView, o: number) => v.getFloat32(o, true)
const u16 = (v: DataView, o: number) => v.getUint16(o, true)
const u32 = (v: DataView, o: number) => v.getUint32(o, true)

function readHeader(bytes: Uint8Array, magic: string): string {
  const m = new TextEncoder().encode(magic)
  if (bytes.length < HEADER || m.some((c, i) => bytes[i] !== c)) throw new DecodeError(`not a ${magic} file`)
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // Three little-endian u32, written as in the first line of WORKOUTS.REG.
  return [20, 24, 28].map((o) => u32(v, o).toString(16).padStart(8, '0')).join('')
}

function isoFromEpoch(ts: number): string {
  return new Date(ts * 1000).toISOString().slice(0, 19)
}

function parseSummary(p: DataView): Summary {
  const ts = u32(p, 12)
  const byStroke = {} as Record<Stroke, StrokeTotals>
  STROKE_BLOCKS.forEach((code, k) => {
    const o = 60 + 16 * k
    byStroke[STROKES[code]!] = {
      distanceM: f32(p, o),
      avgStrokesPerLength: f32(p, o + 4),
      swimS: f32(p, o + 8),
      calories: u32(p, o + 12),
    }
  })
  return {
    workout: String.fromCharCode(...new Uint8Array(p.buffer, 0, 8)),
    startEpoch: ts,
    start: isoFromEpoch(ts),
    sets: u16(p, 18),
    totalS: f32(p, 20),
    restS: f32(p, 28),
    avgStrokesPerLength: f32(p, 32),
    distanceM: f32(p, 36),
    calories: u32(p, 40),
    watchStrokeRateAvg: f32(p, 44),
    poolM: f32(p, 52),
    byStroke,
  }
}

function parseEvent(p: DataView): WatchEvent {
  const kind = u16(p, 0)
  return {
    kind: kind === 2 ? 'length' : 'set',
    lengths: kind === 1 ? u16(p, 2) : 1,
    durationS: f32(p, 4),
    startS: f32(p, 8),
    strokes: f32(p, 16),
    distanceM: f32(p, 20),
    strokeCode: p.getUint8(27),
    watchStrokeRate: f32(p, 28),
  }
}

export function readSum(bytes: Uint8Array): Summary[] {
  readHeader(bytes, 'swim-sum')
  const out: Summary[] = []
  for (let i = HEADER; i + 140 <= bytes.length; i += 140) out.push(parseSummary(unscramble(bytes.subarray(i, i + 140))))
  return out
}

/** True if offset j is the end of the file or starts a chunk of a known type. */
function nextOk(b: Uint8Array, j: number): boolean {
  return j === b.length || (j < b.length && b[j]! in CHUNK_SIZES)
}

export function readWrk(bytes: Uint8Array, name: string, warnings: string[]): { summary: Summary | null; events: WatchEvent[] } {
  readHeader(bytes, 'swim-wrk')
  let i = HEADER
  let summary: Summary | null = null
  const events: WatchEvent[] = []
  while (i < bytes.length) {
    const t = bytes[i]!
    const size = CHUNK_SIZES[t]
    if (size === undefined) throw new DecodeError(`unknown chunk type 0x${t.toString(16)} at byte ${i}`)
    if (t === SUMMARY && !nextOk(bytes, i + 1 + size) && nextOk(bytes, i + 1 + TRUNCATED_SUMMARY)) {
      // The watch sometimes writes a summary that stops after 36 bytes; the stream goes on
      // normally after it. A later summary carries the totals, so skip it.
      warnings.push(`${name}: truncated summary chunk at byte ${i} skipped`)
      i += 1 + TRUNCATED_SUMMARY
      continue
    }
    if (i + 1 + size > bytes.length) throw new DecodeError(`file ends inside a chunk at byte ${i}`)
    const p = unscramble(bytes.subarray(i + 1, i + 1 + size))
    i += 1 + size
    if (t === SUMMARY) summary = parseSummary(p) // the last one is the final total
    else events.push(parseEvent(p))
  }
  return { summary, events }
}

/** WORKOUTS.REG lines "swim, 2019-09-09 06:55:52, 00000001, 1240m": id -> [start, distance]. */
export function readReg(text: string): Map<string, [string, string]> {
  const reg = new Map<string, [string, string]>()
  for (const line of text.split(/\r?\n/)) {
    const parts = line.split(',').map((x) => x.trim())
    if (parts.length === 4) reg.set(parts[2]!, [parts[1]!, parts[3]!])
  }
  return reg
}

/** Python's round(): halves go to the even neighbour. */
function roundHalfEven(x: number): number {
  const r = Math.round(x)
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/**
 * Group consecutive lengths into sets: a pause longer than `gap` seconds starts a new set.
 * Reproduces the watch's own sets in 13 of 14 regular workouts (docs/FORMAT.md); used when
 * the watch's set records are inconsistent (CR-001).
 */
export function rebuildSets(lengths: WatchEvent[], gap = SET_GAP_S): WatchEvent[] {
  const groups: WatchEvent[][] = []
  for (const e of lengths) {
    const last = groups[groups.length - 1]
    const prev = last?.[last.length - 1]
    if (last && prev && e.startS - (prev.startS + prev.durationS) <= gap) last.push(e)
    else groups.push([e])
  }
  return groups.map((g) => {
    const codes = new Set(g.map((e) => e.strokeCode))
    return {
      kind: 'set',
      lengths: g.length,
      durationS: sum(g.map((e) => e.durationS)),
      startS: g[0]!.startS,
      strokes: sum(g.map((e) => e.strokes)) / g.length,
      distanceM: sum(g.map((e) => e.distanceM)),
      strokeCode: codes.size === 1 ? [...codes][0]! : 0,
    }
  })
}

/**
 * Cross-checks of one workout. Critical checks reject the workout; set checks only mean the
 * watch's set records cannot be trusted and sets are rebuilt from lengths (CR-001).
 */
export function checksFor(
  id: string,
  s: Summary,
  events: WatchEvent[],
  reg?: Map<string, [string, string]>,
): { critical: Record<string, boolean>; setChecks: Record<string, boolean> } {
  const lengths = events.filter((e) => e.kind === 'length')
  const sets = events.filter((e) => e.kind === 'set')
  const n = lengths.length
  const strokes = Object.entries(STROKES) as [string, Stroke][]
  const critical: Record<string, boolean> = {
    'distance = sum of lengths': Math.abs(sum(lengths.map((e) => e.distanceM)) - s.distanceM) < 0.5,
    'lengths = distance / pool': s.poolM > 0 && n === roundHalfEven(s.distanceM / s.poolM),
    // Length times add up to the per-stroke swim times. Set times (below) add up to
    // total - rest; the two can differ by a few seconds in the watch's own data.
    'length time = per-stroke swim time':
      Math.abs(sum(lengths.map((e) => e.durationS)) - sum(Object.values(s.byStroke).map((v) => v.swimS))) < 1,
    'avg strokes/length = mean of lengths':
      n > 0 && Math.abs(sum(lengths.map((e) => e.strokes)) / n - s.avgStrokesPerLength) < 0.01,
    'avg stroke rate = mean of lengths':
      n > 0 && Math.abs(sum(lengths.map((e) => e.watchStrokeRate ?? 0)) / n - s.watchStrokeRateAvg) < 0.01,
    'per-stroke distance matches': strokes.every(
      ([code, name]) =>
        Math.abs(sum(lengths.filter((e) => e.strokeCode === Number(code)).map((e) => e.distanceM)) - s.byStroke[name].distanceM) < 0.5,
    ),
  }
  const setChecks: Record<string, boolean> = {
    'set count matches': sets.length === s.sets,
    'lengths in sets add up': sum(sets.map((e) => e.lengths)) === n,
    'set time = total - rest': Math.abs(sum(sets.map((e) => e.durationS)) - (s.totalS - s.restS)) < 1,
  }
  const r = reg?.get(id)
  if (r) {
    const [when, dist] = r
    critical['matches WORKOUTS.REG'] = s.start.replace('T', ' ') === when && `${s.distanceM.toFixed(0)}m` === dist
  }
  return { critical, setChecks }
}

const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path
const parentName = (path: string) => path.split(/[\\/]/).slice(-2, -1)[0] ?? ''

/**
 * Decode one watch's folder. Takes every file the folder picker returned and uses those in
 * its WORKOUTS/ folder. Never throws for a bad workout file: it is reported in `failures`
 * and the others still decode (AC-009).
 */
export function decodeWatch(files: WatchFile[]): DecodeResult {
  const inWorkouts = files.filter((f) => parentName(f.path).toUpperCase() === 'WORKOUTS')
  if (!inWorkouts.length) throw new DecodeError('no WORKOUTS folder: choose the watch drive or the folder that holds WORKOUTS')
  const byName = new Map(inWorkouts.map((f) => [baseName(f.path).toUpperCase(), f]))
  const result: DecodeResult = { workouts: [], failures: [], warnings: [], deviceId: null }

  const sums = new Map<string, Summary>()
  const sumFile = byName.get('WORKOUTS.SUM')
  if (sumFile) {
    try {
      for (const s of readSum(sumFile.bytes)) sums.set(s.workout, s)
    } catch (e) {
      result.warnings.push(`WORKOUTS.SUM: ${(e as Error).message}; using the totals inside each workout file`)
    }
  } else {
    result.warnings.push('WORKOUTS.SUM not found; using the totals inside each workout file')
  }
  const regFile = byName.get('WORKOUTS.REG')
  const reg = regFile ? readReg(new TextDecoder('ascii').decode(regFile.bytes)) : undefined

  const wrks = inWorkouts.filter((f) => baseName(f.path).toUpperCase().endsWith('.WRK'))
  wrks.sort((a, b) => (baseName(a.path) < baseName(b.path) ? -1 : 1))
  for (const f of wrks) {
    const name = baseName(f.path)
    const id = name.slice(0, 8)
    try {
      const warnings: string[] = []
      const deviceId = readHeader(f.bytes, 'swim-wrk')
      const { summary: own, events } = readWrk(f.bytes, name, warnings)
      const summary = sums.get(id) ?? own
      if (!summary) throw new DecodeError('no workout summary in the file')
      const { critical, setChecks } = checksFor(id, summary, events, reg)
      const failed = Object.entries(critical).filter(([, ok]) => !ok).map(([k]) => k)
      if (failed.length) throw new DecodeError(`checks failed: ${failed.join(', ')}`)
      const lengths = events.filter((e) => e.kind === 'length')
      const setsOk = Object.values(setChecks).every(Boolean)
      if (!setsOk) warnings.push(`${name}: the watch's sets do not add up; sets rebuilt from the lengths`)
      result.deviceId ??= deviceId
      result.workouts.push({
        id,
        deviceId,
        key: `${deviceId}_${summary.startEpoch}`,
        summary,
        lengths,
        sets: setsOk ? events.filter((e) => e.kind === 'set') : rebuildSets(lengths),
        setsRebuilt: !setsOk,
        criticalChecks: critical,
        setChecks,
        warnings,
        fileName: name,
      })
    } catch (e) {
      result.failures.push({ file: name, reason: e instanceof DecodeError ? e.message : `cannot read: ${(e as Error).message}` })
    }
  }
  return result
}
