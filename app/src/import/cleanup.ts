// Deletes debug copies 3 months after their import (CR-002, REQ-018, AC-011). Runs in the
// app when it opens, since scheduled server jobs need the paid plan. Workout data is never
// touched: only users/{uid}/imports/* and workouts/{key}/debug/wrk, and the debugCopy flag.
import { collection, doc, getDocs, query, where, writeBatch, type Firestore } from 'firebase/firestore'

/** The moment 3 calendar months before `now`. */
export function cutoff(now: number): number {
  const d = new Date(now)
  d.setMonth(d.getMonth() - 3)
  return d.getTime()
}

export async function cleanupDebugCopies(db: Firestore, uid: string, now = Date.now()): Promise<number> {
  const before = cutoff(now)
  const imports = await getDocs(query(collection(db, 'users', uid, 'imports'), where('importedAt', '<', before)))
  const workouts = await getDocs(query(collection(db, 'users', uid, 'workouts'), where('importedAt', '<', before)))
  const stale = workouts.docs.filter((d) => d.get('debugCopy') === true)
  let batch = writeBatch(db)
  let ops = 0
  const flush = async () => {
    if (ops) await batch.commit()
    batch = writeBatch(db)
    ops = 0
  }
  for (const d of imports.docs) {
    batch.delete(d.ref)
    if (++ops >= 400) await flush()
  }
  for (const d of stale) {
    batch.delete(doc(d.ref, 'debug', 'wrk'))
    batch.update(d.ref, { debugCopy: false })
    if ((ops += 2) >= 400) await flush()
  }
  await flush()
  return imports.size + stale.length
}
