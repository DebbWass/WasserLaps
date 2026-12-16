// Import from the watch folder (REQ-001..003, REQ-013, REQ-018; docs/DESIGN.md §5).
// Reads only the files the decoder needs (never the large .RAW files), decodes in the
// browser, skips workouts already in the account, and saves each new one in one batch with
// its debug copy. One import also keeps WORKOUTS.SUM, .REG and LOG.TXT for 3 months.
// Workouts the owner deleted are skipped and listed, unless asked for again (ADR-022).
// Every import also reads the watch's settings (WCONFIG.BIN) and keeps the decoded values
// and the weight tracking (CR-005, ADR-027).
import {
  Bytes,
  collection,
  doc,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import { readConfig, type WatchConfig } from '../decoder/config'
import { DecodeError, decodeWatch, type WatchFile } from '../decoder/decoder'
import { addsPoint, parseWeightPoint, pointOf, valuesOf, type WatchValues } from '../profile/watch'
import { workoutDocs } from './workoutDocs'

/** A file from the folder picker: its path inside the chosen folder and a way to read it. */
export interface PickedFile {
  path: string
  size: number
  read: () => Promise<ArrayBuffer>
}

export type FailureKind = 'foreign' | 'damaged' | 'inconsistent' | 'other'

export interface ImportReport {
  deviceId: string | null
  found: number
  added: { key: string; start: string }[]
  /** Saved before over Bluetooth as a summary; now complete with sets and lengths (ADR-029). */
  completed: { key: string; start: string }[]
  alreadyImported: number
  failed: { file: string; kind: FailureKind; detail: string }[]
  warnings: { key: string; start: string; kind: 'setsRebuilt' | 'unusualPool' }[]
  /** Deleted by the owner earlier, so not imported again ("Import it anyway", ADR-022). */
  deletedBefore: { key: string; start: string; distanceM: number }[]
  /** True when this watch had not been seen before (shown in settings, "Watches"). */
  newWatch: boolean
  /** The WORKOUTS folder itself was chosen, so LOG.TXT beside it could not be read and the
   *  import's debug copy has no log (BUG-002). */
  logOutsideChoice: boolean
  /** The watch's settings as read now (ADR-027); null when not read. */
  watch: WatchValues | null
  /** A point was added to the weight tracking. */
  weightSaved: boolean
  /** Why the watch's settings were not read: the WORKOUTS folder itself was chosen, or the
   *  file could not be read or saved. null when read, or when the folder has no such file. */
  watchProblem: 'workoutsChosen' | 'unreadable' | null
}

export type Progress = { phase: 'reading' } | { phase: 'saving'; done: number; total: number; found: number; alreadyImported: number }

export class WrongFolderError extends Error {}

const WANTED = /(^|[\\/])WORKOUTS[\\/][^\\/]+\.(WRK|SUM|REG)$/i
const segments = (p: string) => p.split(/[\\/]/)

/** The files to read: the WORKOUTS/ folder's .WRK, .SUM, .REG and the LOG.TXT and
 *  WCONFIG.BIN beside it. `workoutsChosen`: the WORKOUTS folder itself was chosen, so the
 *  files beside it are not among the files: the browser only gives the chosen folder's
 *  files (BUG-002). */
export function filesToRead(files: PickedFile[]): {
  workouts: PickedFile[]
  log: PickedFile | undefined
  config: PickedFile | undefined
  workoutsChosen: boolean
} {
  const workouts = files.filter((f) => WANTED.test(f.path))
  const dir = workouts[0] ? segments(workouts[0].path).slice(0, -2).join('/') : null
  const beside = (name: RegExp) =>
    dir === null ? undefined : files.find((f) => segments(f.path).slice(0, -1).join('/') === dir && name.test(segments(f.path).pop() ?? ''))
  const log = beside(/^LOG\.TXT$/i)
  const config = beside(/^WCONFIG\.BIN$/i)
  // dir is '' only when the paths start with WORKOUTS/, that is when that folder was chosen.
  return { workouts, log, config, workoutsChosen: dir === '' && !log && !config }
}

export function failureKind(reason: string): FailureKind {
  if (/^not a swim-/.test(reason)) return 'foreign'
  if (/unknown chunk|ends inside|no workout summary|cannot read/.test(reason)) return 'damaged'
  if (/^checks failed/.test(reason)) return 'inconsistent'
  return 'other'
}

export async function runImport(
  db: Firestore,
  uid: string,
  files: PickedFile[],
  onProgress: (p: Progress) => void = () => {},
  now = Date.now(),
  /** Deleted workouts to import all the same; their deletion is forgotten. */
  restore: readonly string[] = [],
): Promise<ImportReport> {
  onProgress({ phase: 'reading' })
  const { workouts: picked, log, config, workoutsChosen } = filesToRead(files)
  if (!picked.length) throw new WrongFolderError()
  const watchFiles: WatchFile[] = await Promise.all(picked.map(async (f) => ({ path: f.path, bytes: new Uint8Array(await f.read()) })))

  let decoded
  try {
    decoded = decodeWatch(watchFiles)
  } catch (e) {
    if (e instanceof DecodeError) throw new WrongFolderError(e.message)
    throw e
  }

  const workoutsRef = collection(db, 'users', uid, 'workouts')
  // From the server, never the local cache: an empty cache would make every workout look new.
  const existing = await getDocsFromServer(workoutsRef)
  // A summary read over Bluetooth is completed, under this key or the one it was saved under.
  const summaries = new Map(existing.docs.filter((d) => d.get('summaryOnly') === true).map((d) => [d.get('start') as string, d]))
  const knownKeys = new Set(existing.docs.filter((d) => d.get('summaryOnly') !== true).map((d) => d.id))
  const knownDevices = new Set(existing.docs.map((d) => d.get('deviceId') as string))
  const deleted = new Set((await getDocsFromServer(collection(db, 'users', uid, 'deleted'))).docs.map((d) => d.id))
  const skipped = (key: string) => deleted.has(key) && !restore.includes(key)

  const notSaved = decoded.workouts.filter((w) => !knownKeys.has(w.key))
  const fresh = notSaved.filter((w) => !skipped(w.key))
  const report: ImportReport = {
    deviceId: decoded.deviceId,
    found: decoded.workouts.length + decoded.failures.length,
    added: [],
    completed: [],
    alreadyImported: decoded.workouts.length - notSaved.length,
    failed: decoded.failures.map((f) => ({ file: f.file, kind: failureKind(f.reason), detail: f.reason })),
    warnings: [],
    deletedBefore: notSaved
      .filter((w) => skipped(w.key))
      .map((w) => ({ key: w.key, start: w.summary.start, distanceM: w.summary.distanceM })),
    newWatch: decoded.deviceId !== null && !knownDevices.has(decoded.deviceId),
    logOutsideChoice: false,
    watch: null,
    weightSaved: false,
    watchProblem: workoutsChosen ? 'workoutsChosen' : null,
  }

  /** Bluetooth watches now known to be this one (ADR-029). */
  const learned: Record<string, string> = {}
  const progress = (done: number) =>
    onProgress({ phase: 'saving', done, total: fresh.length, found: report.found, alreadyImported: report.alreadyImported })
  progress(0)

  for (const [i, w] of fresh.entries()) {
    const { summary, detail } = workoutDocs(w, now, true)
    const wrk = watchFiles.find((f) => segments(f.path).pop() === w.fileName)!
    const ref = doc(workoutsRef, w.key)
    const batch = writeBatch(db)
    const was = summaries.get(w.summary.start)
    if (was && was.id !== w.key) batch.delete(was.ref)
    batch.set(ref, summary)
    batch.set(doc(ref, 'detail', 'data'), detail)
    batch.set(doc(ref, 'debug', 'wrk'), { name: w.fileName, bytes: Bytes.fromUint8Array(wrk.bytes), importedAt: now })
    if (deleted.has(w.key)) batch.delete(doc(db, 'users', uid, 'deleted', w.key))
    try {
      await batch.commit()
    } catch (e) {
      report.failed.push({ file: w.fileName, kind: 'other', detail: `not saved: ${(e as Error).message}` })
      progress(i + 1)
      continue
    }
    if (was) {
      report.completed.push({ key: w.key, start: w.summary.start })
      const bleId = was.get('bleId') as string | undefined
      if (bleId && decoded.deviceId) learned[bleId] = decoded.deviceId
    } else report.added.push({ key: w.key, start: w.summary.start })
    for (const kind of summary.warnings) report.warnings.push({ key: w.key, start: w.summary.start, kind })
    progress(i + 1)
  }

  if (Object.keys(learned).length) {
    await setDoc(doc(db, 'users', uid), { bleWatches: learned }, { merge: true }).catch(() => {})
  }
  const saved = report.added.length + report.completed.length
  report.logOutsideChoice = saved > 0 && workoutsChosen
  if (saved && decoded.deviceId) {
    const files: Record<string, Bytes> = {}
    for (const f of watchFiles) {
      const name = segments(f.path).pop()!.toUpperCase()
      if (name === 'WORKOUTS.SUM' || name === 'WORKOUTS.REG') files[name] = Bytes.fromUint8Array(f.bytes)
    }
    if (log && log.size < 512 * 1024) files['LOG.TXT'] = Bytes.fromUint8Array(new Uint8Array(await log.read()))
    await setDoc(doc(db, 'users', uid, 'imports', `${decoded.deviceId}_${now}`), {
      deviceId: decoded.deviceId,
      importedAt: now,
      files,
    }).catch(() => {}) // the debug copy is a convenience; the workouts are already saved
  }
  if (config && decoded.deviceId) await readWatch(db, uid, decoded.deviceId, config, now, report)
  return report
}

/**
 * Reads WCONFIG.BIN and keeps its values for this watch (ADR-027). The workouts are saved
 * already: a problem here only shows a note in the report.
 */
async function readWatch(db: Firestore, uid: string, deviceId: string, config: PickedFile, now: number, report: ImportReport) {
  try {
    const kept = await keepWatchValues(db, uid, deviceId, readConfig(new Uint8Array(await config.read())), now)
    report.watch = kept.values
    report.weightSaved = kept.weightSaved
  } catch {
    report.watchProblem = 'unreadable'
  }
}

/** Keeps the watch's settings for this watch and adds a point to the weight tracking when
 *  the rule says so (ADR-027). Used by the USB and the Bluetooth import. */
export async function keepWatchValues(
  db: Firestore,
  uid: string,
  deviceId: string,
  config: WatchConfig,
  now: number,
): Promise<{ values: WatchValues; weightSaved: boolean }> {
  const values = valuesOf(config, now)
  await setDoc(doc(db, 'users', uid), { watchValues: { [deviceId]: values } }, { merge: true })
  const weights = collection(db, 'users', uid, 'weights')
  const last = (await getDocsFromServer(query(weights, orderBy('at', 'desc'), limit(1)))).docs[0]
  if (!addsPoint(last ? parseWeightPoint(last.data()) : null, values, now)) return { values, weightSaved: false }
  await setDoc(doc(weights, String(now)), pointOf(values, deviceId, now))
  return { values, weightSaved: true }
}
