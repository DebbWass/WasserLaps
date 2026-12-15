import { collection, onSnapshot, orderBy, query } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { firebase } from '../firebase/config'
import { parseWeightPoint, type WeightPoint } from './watch'

/** The weight tracking of the signed-in account, oldest first (ADR-027); null while loading. */
export function useWeights(): WeightPoint[] | null {
  const { user } = useAuth()
  const uid = user?.uid
  const [loaded, setLoaded] = useState<{ uid: string; points: WeightPoint[] } | null>(null)

  useEffect(() => {
    if (!uid) return
    return onSnapshot(
      query(collection(firebase().db, 'users', uid, 'weights'), orderBy('at')),
      (snap) => {
        const points = snap.docs.map((d) => parseWeightPoint(d.data())).filter((p): p is WeightPoint => p !== null)
        setLoaded({ uid, points })
      },
      () => setLoaded({ uid, points: [] }),
    )
  }, [uid])

  return loaded && loaded.uid === uid ? loaded.points : null
}
