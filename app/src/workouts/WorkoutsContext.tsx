import { collection, onSnapshot } from 'firebase/firestore'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthContext'
import { firebase } from '../firebase/config'
import type { WorkoutDoc } from '../import/workoutDocs'
import type { Saved } from './stats'

// The owner's workout summaries, read live once for the whole signed-in app: the list,
// the workout screen, previous / next and the SWOLF average all use the same copy.
// Firestore keeps them on the device, so they still show without a connection (SC-03).

interface WorkoutsValue {
  /** null until the first answer (from the server, or from the device when offline). */
  workouts: Saved[] | null
  online: boolean
  error: boolean
}

const WorkoutsContext = createContext<WorkoutsValue>({ workouts: null, online: true, error: false })

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

export function WorkoutsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const uid = user?.uid
  const online = useOnline()
  // Tagged with the account, so another sign-in never sees the last one's workouts.
  const [state, setState] = useState<{ uid: string; workouts: Saved[] | null; error: boolean } | null>(null)

  useEffect(() => {
    if (!uid) return
    return onSnapshot(
      collection(firebase().db, 'users', uid, 'workouts'),
      { includeMetadataChanges: true },
      (snap) => {
        // An empty device copy while online says nothing yet: wait for the server.
        if (snap.metadata.fromCache && snap.empty && navigator.onLine) return
        setState({ uid, workouts: snap.docs.map((d) => ({ ...(d.data() as WorkoutDoc), key: d.id })), error: false })
      },
      () => setState((old) => ({ uid, workouts: old?.uid === uid ? old.workouts : null, error: true })),
    )
  }, [uid])

  // Offline with nothing on the device yet: show the (empty) list instead of waiting.
  const mine = state && state.uid === uid ? state : null
  const workouts = mine?.workouts ?? (online ? null : [])
  return <WorkoutsContext.Provider value={{ workouts, online, error: mine?.error ?? false }}>{children}</WorkoutsContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWorkouts(): WorkoutsValue {
  return useContext(WorkoutsContext)
}
