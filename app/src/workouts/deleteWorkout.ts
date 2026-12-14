// Delete a workout (REQ-016, ADR-022): the workout, its sets and lengths and its debug copy
// go in one batch, which also remembers the deletion so an import does not bring it back.
import { doc, writeBatch, type Firestore } from 'firebase/firestore'
import type { WorkoutDoc } from '../import/workoutDocs'

export interface DeletedMark {
  start: string
  distanceM: number
  /** Milliseconds since 1970. */
  deletedAt: number
}

export async function deleteWorkout(db: Firestore, uid: string, key: string, w: Pick<WorkoutDoc, 'start' | 'distanceM'>, now = Date.now()) {
  const ref = doc(db, 'users', uid, 'workouts', key)
  const batch = writeBatch(db)
  batch.delete(ref)
  batch.delete(doc(ref, 'detail', 'data'))
  batch.delete(doc(ref, 'debug', 'wrk'))
  const mark: DeletedMark = { start: w.start, distanceM: w.distanceM, deletedAt: Math.round(now) }
  batch.set(doc(db, 'users', uid, 'deleted', key), mark)
  await batch.commit()
}
