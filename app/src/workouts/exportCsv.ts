// Builds the CSV export (REQ-015, ADR-022) as one ZIP file and hands it to the browser.
import { collection, doc, getDocFromServer, getDocsFromServer, type Firestore } from 'firebase/firestore'
import type { Units } from '../decoder/metrics'
import type { DetailDoc } from '../import/workoutDocs'
import { parseWeightPoint, type WeightPoint } from '../profile/watch'
import { csvFiles, type Translate } from './csv'
import type { Saved } from './stats'
import { zip } from './zip'

export async function exportCsv(db: Firestore, uid: string, workouts: readonly Saved[], units: Units, t: Translate, watchName: (id: string) => string): Promise<Blob> {
  // From the server, so the file holds exactly what the account holds.
  const details = new Map<string, DetailDoc>()
  await Promise.all(
    workouts.map(async (w) => {
      const snap = await getDocFromServer(doc(db, 'users', uid, 'workouts', w.key, 'detail', 'data'))
      if (snap.exists()) details.set(w.key, snap.data() as DetailDoc)
    }),
  )
  const weights = (await getDocsFromServer(collection(db, 'users', uid, 'weights'))).docs
    .map((d) => parseWeightPoint(d.data()))
    .filter((p): p is WeightPoint => p !== null)
  const enc = new TextEncoder()
  const files = csvFiles(workouts, details, units, t, watchName, weights).map((f) => ({ name: f.name, bytes: enc.encode(f.text) }))
  return new Blob([zip(files) as BlobPart], { type: 'application/zip' })
}

/** Saves a file through the browser's own download. */
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
