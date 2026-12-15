import { expect, type APIRequestContext } from '@playwright/test'
import { createUser, PASSWORD, uniqueEmail } from './helpers'

// Workouts written straight into the emulator for the screens that show them; the import
// that writes them is tested in import.spec.ts.

export const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/demo-wasserlaps/databases/(default)/documents'
export const OWNER = { Authorization: 'Bearer owner' } // the emulator's admin token, rules bypassed
export const DEVICE = 'a1b2c3d4e5f6a7b8c9d03344'

export type Value = string | number | boolean | Value[] | { [k: string]: Value }

export function encode(v: Value): Record<string, unknown> {
  if (typeof v === 'string') return { stringValue: v }
  if (typeof v === 'boolean') return { booleanValue: v }
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } }
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)])) } }
}

export const NONE = { distanceM: 0, swimS: 0, avgStrokesPerLength: 0, calories: 0 }

/** The workout of AC-002 (2019-09-09 06:55): 1240 m, 62 lengths, 17 sets, SWOLF 29.4. */
export const SEPT_9 = {
  start: '2019-09-09T06:55:52', startEpoch: 1568012152, distanceM: 1240, lengths: 62, sets: 17, totalS: 2181, restS: 810, swimS: 1371,
  calories: 298, avgStrokesPerLength: 7.258,
  byStroke: {
    free: { distanceM: 1060, swimS: 1160, avgStrokesPerLength: 7.2, calories: 250 },
    back: { distanceM: 100, swimS: 120, avgStrokesPerLength: 8, calories: 25 },
    breast: { distanceM: 80, swimS: 91, avgStrokesPerLength: 8.5, calories: 23 },
    fly: NONE,
  },
}

/** An August workout with SWOLF 31.1 (22.6 s + 8.5 strokes): Sept 9 is better than these. */
export const august = (day: number) => ({
  start: `2019-08-${String(day).padStart(2, '0')}T18:00:00`, startEpoch: 1564678800 + day * 86400, distanceM: 1240, lengths: 62, sets: 10,
  totalS: 2000, restS: 600, swimS: 1400, calories: 300, avgStrokesPerLength: 8.5,
  byStroke: { free: { distanceM: 1240, swimS: 1400, avgStrokesPerLength: 8.5, calories: 300 }, back: NONE, breast: NONE, fly: NONE },
})

export async function seed(request: APIRequestContext, uid: string, w: typeof SEPT_9, extra: Record<string, Value> = {}) {
  const doc: Record<string, Value> = {
    deviceId: DEVICE, watchWorkoutId: String(w.startEpoch), poolM: 20, watchStrokeRateAvgS: 0, setsRebuilt: false, warnings: [],
    decoderVersion: 1, importedAt: Date.now(), debugCopy: false, ...w, ...extra,
  }
  const fields = Object.fromEntries(Object.entries(doc).map(([k, v]) => [k, encode(v)]))
  const r = await request.patch(`${FIRESTORE}/users/${uid}/workouts/${DEVICE}_${w.startEpoch}`, { headers: OWNER, data: { fields } })
  expect(r.ok(), await r.text()).toBe(true)
}

export async function account(request: APIRequestContext, info: Parameters<typeof uniqueEmail>[0]) {
  const email = uniqueEmail(info)
  await createUser(request, email)
  const r = await request.post('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key', {
    data: { email, password: PASSWORD, returnSecureToken: true },
  })
  return { email, uid: ((await r.json()) as { localId: string }).localId }
}

const length = (n: number, set: number, startS: number, durationS: number, strokes: number, stroke: string) => ({
  n, set, startS, durationS, distanceM: 20, strokes, stroke, watchStrokeRateS: 0,
})

/**
 * A short workout with a medley set (AC-004): set 1 freestyle 40 m, set 2 mixed 80 m in the
 * order butterfly, backstroke, breaststroke, freestyle, set 3 backstroke 40 m. 20 m pool.
 * Pace 1:54 (183 s for 160 m), SWOLF 30.6; set 2: 2:03, SWOLF 32.5.
 */
export const MEDLEY = {
  start: '2019-10-15T16:37:57', startEpoch: 1571157477, distanceM: 160, lengths: 8, sets: 3, totalS: 345, restS: 162, swimS: 183,
  calories: 40, avgStrokesPerLength: 7.75,
  byStroke: {
    free: { distanceM: 60, swimS: 61, avgStrokesPerLength: 8, calories: 15 },
    back: { distanceM: 60, swimS: 69, avgStrokesPerLength: 7, calories: 15 },
    breast: { distanceM: 20, swimS: 28, avgStrokesPerLength: 8, calories: 5 },
    fly: { distanceM: 20, swimS: 25, avgStrokesPerLength: 9, calories: 5 },
  },
}

export const MEDLEY_DETAIL = {
  sets: [
    { n: 1, startS: 10, durationS: 40, distanceM: 40, lengths: 2, strokesPerLength: 8, stroke: 'free' },
    { n: 2, startS: 100, durationS: 98, distanceM: 80, lengths: 4, strokesPerLength: 8, stroke: 'mixed' },
    { n: 3, startS: 300, durationS: 45, distanceM: 40, lengths: 2, strokesPerLength: 7, stroke: 'back' },
  ],
  lengths: [
    length(1, 1, 10, 20, 8, 'free'),
    length(2, 1, 30, 20, 8, 'free'),
    length(3, 2, 100, 25, 9, 'fly'),
    length(4, 2, 125, 24, 7, 'back'),
    length(5, 2, 149, 28, 8, 'breast'),
    length(6, 2, 177, 21, 8, 'free'),
    length(7, 3, 300, 23, 7, 'back'),
    length(8, 3, 323, 22, 7, 'back'),
  ],
}

/** The sets and lengths of a seeded workout (users/{uid}/workouts/{key}/detail/data). */
export async function seedDetail(request: APIRequestContext, uid: string, startEpoch: number, detail: { [k: string]: Value }) {
  const fields = Object.fromEntries(Object.entries(detail).map(([k, v]) => [k, encode(v)]))
  const r = await request.patch(`${FIRESTORE}/users/${uid}/workouts/${DEVICE}_${startEpoch}/detail/data`, { headers: OWNER, data: { fields } })
  expect(r.ok(), await r.text()).toBe(true)
}

/** Sets fields of users/{uid} without touching the others (rules bypassed, as the app would write them). */
export async function patchUser(request: APIRequestContext, uid: string, fields: Record<string, Value>) {
  const paths = (o: Record<string, Value>, prefix = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === 'object' && !Array.isArray(v) ? paths(v as Record<string, Value>, `${prefix}${k}.`) : [`${prefix}${k}`],
    )
  const mask = paths(fields).map((p) => `updateMask.fieldPaths=${encodeURIComponent(p)}`).join('&')
  const data = { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, encode(v)])) }
  const r = await request.patch(`${FIRESTORE}/users/${uid}?${mask}`, { headers: OWNER, data })
  expect(r.ok(), await r.text()).toBe(true)
}

export async function userField(request: APIRequestContext, uid: string, path: string[]): Promise<unknown> {
  const r = await request.get(`${FIRESTORE}/users/${uid}`, { headers: OWNER })
  if (!r.ok()) return undefined
  let v: unknown = (await r.json()) as unknown
  v = (v as { fields?: unknown }).fields
  for (const p of path) {
    const f = (v as Record<string, Record<string, unknown>> | undefined)?.[p]
    if (!f) return undefined
    v = f.mapValue ? (f.mapValue as { fields?: unknown }).fields : (f.stringValue ?? f.integerValue ?? f.booleanValue)
  }
  return v
}
