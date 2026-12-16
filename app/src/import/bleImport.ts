// Import over Bluetooth on the phone (ADR-029): the watch's settings, the workout count,
// each workout's date; only workouts not yet in the account (from either import) and not
// deleted by the owner are read in full and saved as summaries. Read requests only.
import { collection, doc, getDocFromServer, getDocsFromServer, setDoc, type Firestore } from 'firebase/firestore'
import { BleError, CODE, readCount, readDate, readSettings, readWorkout, WORKOUT_PARTS, type WorkoutPart } from '../decoder/ble'
import type { WatchConfig } from '../decoder/config'
import type { WatchValues } from '../profile/watch'
import { BleLost, type WatchLink } from './bluetooth'
import { keepWatchValues } from './importer'
import { bleWorkoutDoc } from './workoutDocs'

export interface Existing {
  start: string
  deviceId: string
  summaryOnly: boolean
}

export interface Plan {
  /** Workout indexes to read in full, oldest first. */
  toRead: number[]
  alreadyImported: number
  deletedBefore: number
  /** The watch's device id from the files, when one of its workouts came by USB. */
  learned: string | null
}

/**
 * What to read, from each workout's start on the watch. A workout is known by its start
 * time, whatever import saved it; one saved by USB also tells which watch this is.
 */
export function planBle(starts: readonly string[], existing: readonly Existing[], deletedStarts: ReadonlySet<string>): Plan {
  const byStart = new Map(existing.map((e) => [e.start, e]))
  const plan: Plan = { toRead: [], alreadyImported: 0, deletedBefore: 0, learned: null }
  starts.forEach((start, i) => {
    const e = byStart.get(start)
    if (e) {
      plan.alreadyImported++
      if (!e.summaryOnly && !plan.learned) plan.learned = e.deviceId
    } else if (deletedStarts.has(start)) plan.deletedBefore++
    else plan.toRead.push(i)
  })
  return plan
}

/** The device id for this watch's workouts: the remembered one, the one just learned, or
 *  one made from its Bluetooth id until a USB import tells which watch it is. */
export function bleDeviceId(bleId: string, remembered: string | undefined, learned: string | null): string {
  return remembered ?? learned ?? `ble-${bleId}`
}

export interface BleReport {
  deviceId: string
  /** Workouts on the watch. */
  found: number
  added: { key: string; start: string }[]
  alreadyImported: number
  deletedBefore: number
  failed: { start: string | null; detail: string }[]
  /** True when this watch had not been seen before (Settings › Watches). */
  newWatch: boolean
  watch: WatchValues | null
  weightSaved: boolean
  watchProblem: 'unreadable' | null
  /** "Stop" was pressed, or the watch stopped answering: what was read is saved. */
  stopped: 'byOwner' | 'lost' | null
}

export type BleProgress = { phase: 'connecting' } | { phase: 'dates'; count: number } | { phase: 'reading'; done: number; total: number; count: number; alreadyImported: number }

export async function runBleImport(
  db: Firestore,
  uid: string,
  link: WatchLink,
  onProgress: (p: BleProgress) => void = () => {},
  signal?: AbortSignal,
  now = Date.now(),
): Promise<BleReport> {
  const report: BleReport = {
    deviceId: '',
    found: 0,
    added: [],
    alreadyImported: 0,
    deletedBefore: 0,
    failed: [],
    newWatch: false,
    watch: null,
    weightSaved: false,
    watchProblem: null,
    stopped: null,
  }
  const stopped = () => {
    if (signal?.aborted) report.stopped = 'byOwner'
    return report.stopped !== null
  }

  await link.ask(CODE.warmUp)
  let config: WatchConfig | null = null
  try {
    config = readSettings(await link.ask(CODE.settings))
  } catch (e) {
    if (e instanceof BleLost) throw e
    report.watchProblem = 'unreadable'
  }
  const count = readCount(await link.ask(CODE.count))
  report.found = count
  onProgress({ phase: 'dates', count })

  // From the server, never the local cache: an empty cache would make every workout look new.
  const workoutsRef = collection(db, 'users', uid, 'workouts')
  const saved = (await getDocsFromServer(workoutsRef)).docs
  const existing: Existing[] = saved.map((d) => ({
    start: d.get('start') as string,
    deviceId: d.get('deviceId') as string,
    summaryOnly: d.get('summaryOnly') === true,
  }))
  const deletedStarts = new Set((await getDocsFromServer(collection(db, 'users', uid, 'deleted'))).docs.map((d) => d.get('start') as string))
  const user = await getDocFromServer(doc(db, 'users', uid))
  const remembered = (user.get('bleWatches') as Record<string, string> | undefined)?.[link.bleId]

  const starts: string[] = []
  try {
    for (let i = 0; i < count && !stopped(); i++) starts.push(readDate(await link.ask(CODE.date, i)).start)
  } catch (e) {
    if (!(e instanceof BleLost)) throw e
    report.stopped = 'lost'
  }
  const plan = planBle(starts, existing, deletedStarts)
  report.alreadyImported = plan.alreadyImported
  report.deletedBefore = plan.deletedBefore
  const deviceId = bleDeviceId(link.bleId, remembered, plan.learned)
  report.deviceId = deviceId
  report.newWatch = !existing.some((e) => e.deviceId === deviceId)
  if (!remembered && plan.learned) {
    await setDoc(doc(db, 'users', uid), { bleWatches: { [link.bleId]: deviceId } }, { merge: true }).catch(() => {})
  }

  const progress = (done: number) =>
    onProgress({ phase: 'reading', done, total: plan.toRead.length, count, alreadyImported: plan.alreadyImported })
  progress(0)
  for (const [n, i] of plan.toRead.entries()) {
    if (stopped()) break
    const parts = {} as Record<WorkoutPart, Uint8Array>
    try {
      for (const part of WORKOUT_PARTS) parts[part] = await link.ask(CODE[part], i)
      const w = bleWorkoutDoc(readWorkout(parts), deviceId, link.bleId, now)
      if (w.poolM <= 0) throw new BleError('no lengths')
      const key = `${deviceId}_${w.startEpoch}`
      await setDoc(doc(workoutsRef, key), w)
      report.added.push({ key, start: w.start })
    } catch (e) {
      if (e instanceof BleLost) {
        report.stopped = 'lost'
        break
      }
      report.failed.push({ start: starts[i] ?? null, detail: (e as Error).message })
    }
    progress(n + 1)
  }

  if (config) {
    try {
      const kept = await keepWatchValues(db, uid, deviceId, config, now)
      report.watch = kept.values
      report.weightSaved = kept.weightSaved
    } catch {
      report.watchProblem = 'unreadable'
    }
  }
  return report
}
