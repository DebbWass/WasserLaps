// Reset data (REQ-020, ADR-024): deletes every workout of the account with its sets,
// lengths and debug copy, then the import records, the record of deleted workouts and the
// weight tracking (ADR-027). The account and users/{uid} (settings, watch names, profile,
// the watch's current values) stay. Run again after a stop, it
// carries on with whatever is left.
import { collection, doc, getDocsFromServer, writeBatch, type Firestore } from 'firebase/firestore'

export interface ResetProgress {
  /** Workouts deleted in this run so far. */
  done: number
  /** Workouts there were when this run started. */
  total: number
}

/** Workouts per batch: each takes 3 deletions (the workout, its detail and debug copy). */
const PER_BATCH = 5
/** Import and deleted records per batch. */
const RECORDS_PER_BATCH = 100

export class ResetStopped extends Error {
  constructor(readonly progress: ResetProgress) {
    super('reset stopped')
  }
}

/**
 * Waits for a write the server has to confirm, but gives up as soon as the browser says
 * the connection is gone (offline, writes would only queue and never confirm), or after
 * a long silence.
 */
function confirmed(p: Promise<void>, timeoutMs = 30_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => {
      window.removeEventListener('offline', fail)
      clearTimeout(timer)
    }
    const fail = () => {
      stop()
      reject(new Error('offline'))
    }
    const timer = setTimeout(fail, timeoutMs)
    window.addEventListener('offline', fail)
    p.then(
      () => {
        stop()
        resolve()
      },
      (err: unknown) => {
        stop()
        reject(err instanceof Error ? err : new Error(String(err)))
      },
    )
  })
}

export async function resetData(db: Firestore, uid: string, onProgress: (p: ResetProgress) => void = () => {}): Promise<ResetProgress> {
  const progress: ResetProgress = { done: 0, total: 0 }
  try {
    if (!navigator.onLine) throw new Error('offline')
    const workouts = (await getDocsFromServer(collection(db, 'users', uid, 'workouts'))).docs.map((d) => d.ref)
    progress.total = workouts.length
    onProgress({ ...progress })
    for (let i = 0; i < workouts.length; i += PER_BATCH) {
      const batch = writeBatch(db)
      for (const ref of workouts.slice(i, i + PER_BATCH)) {
        batch.delete(doc(ref, 'detail', 'data'))
        batch.delete(doc(ref, 'debug', 'wrk'))
        batch.delete(ref)
      }
      await confirmed(batch.commit())
      progress.done = Math.min(i + PER_BATCH, workouts.length)
      onProgress({ ...progress })
    }
    for (const name of ['imports', 'deleted', 'weights']) {
      const refs = (await getDocsFromServer(collection(db, 'users', uid, name))).docs.map((d) => d.ref)
      for (let i = 0; i < refs.length; i += RECORDS_PER_BATCH) {
        const batch = writeBatch(db)
        for (const ref of refs.slice(i, i + RECORDS_PER_BATCH)) batch.delete(ref)
        await confirmed(batch.commit())
      }
    }
    return progress
  } catch {
    throw new ResetStopped({ ...progress })
  }
}
