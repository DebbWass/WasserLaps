import { doc, onSnapshot, setDoc } from 'firebase/firestore'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthContext'
import { firebase } from '../firebase/config'
import {
  birthdayDoneFor,
  DEFAULT_SWITCHES,
  localDate,
  monthOf,
  parseProfile,
  parseReminderState,
  parseSwitches,
  type Profile,
  type ReminderState,
  type ReminderSwitches,
} from './profile'
import { parseWatchValues, type WatchValues } from './watch'

interface ProfileValue {
  /** null until the account's document has been read (from the device or the server). */
  profile: Profile | null
  reminders: ReminderState
  switches: ReminderSwitches
  /** The watch's settings as read at imports, per watch (ADR-027). */
  watches: Record<string, WatchValues>
  setProfile: (p: Partial<Profile>) => void
  answerReminders: (r: ReminderState) => void
  setSwitch: (kind: keyof ReminderSwitches, on: boolean) => void
}

const ProfileContext = createContext<ProfileValue | null>(null)
const NO_WATCHES: Record<string, WatchValues> = {}

interface Loaded {
  uid: string
  profile: Profile
  reminders: ReminderState
  switches: ReminderSwitches
  watches: Record<string, WatchValues>
}

/**
 * The profile, the reminder answers and the reminder switches of the signed-in account
 * (users/{uid}, CR-005, ADR-025). Changes show at once and are saved merged into the
 * account's document; offline they are saved when the connection comes back.
 */
export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const uid = user?.uid
  // Tagged with the account they belong to, so another sign-in never sees them.
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const mine = loaded && loaded.uid === uid ? loaded : null

  useEffect(() => {
    if (!uid) return
    const ref = doc(firebase().db, 'users', uid)
    return onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snap) => {
        const reminders = parseReminderState(snap.get('reminders'))
        setLoaded({
          uid,
          profile: parseProfile(snap.get('profile')),
          reminders,
          switches: parseSwitches(snap.get('settings.reminders')),
          watches: parseWatchValues(snap.get('watchValues')),
        })
        // The monthly weight question starts counting at the first opening. Only when the
        // server says it has not started: an empty device copy must not restart it.
        const fromServer = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites
        if (fromServer && reminders.weightMonth === undefined) {
          void setDoc(ref, { reminders: { weightMonth: monthOf(localDate(new Date())) } }, { merge: true }).catch(() => {})
        }
      },
      () => {}, // offline or denied: nothing to show yet
    )
  }, [uid])

  const value = useMemo<ProfileValue>(() => {
    const save = (data: object) => {
      if (uid) void setDoc(doc(firebase().db, 'users', uid), data, { merge: true }).catch(() => {})
    }
    const update = (f: (l: Loaded) => Loaded) => setLoaded((l) => (l && l.uid === uid ? f(l) : l))
    return {
      profile: mine?.profile ?? null,
      reminders: mine?.reminders ?? {},
      switches: mine?.switches ?? DEFAULT_SWITCHES,
      watches: mine?.watches ?? NO_WATCHES,
      setProfile: (p) => {
        const data: { profile: Partial<Profile>; reminders?: ReminderState } = { profile: p }
        // A birthday already past when the date is given is not greeted (ADR-025).
        if (p.birthDate !== undefined) {
          const done = birthdayDoneFor(p.birthDate, localDate(new Date()))
          if (done !== undefined) data.reminders = { birthdayDone: done }
        }
        update((l) => ({ ...l, profile: { ...l.profile, ...p }, reminders: { ...l.reminders, ...data.reminders } }))
        save(data)
      },
      answerReminders: (r) => {
        update((l) => ({ ...l, reminders: { ...l.reminders, ...r } }))
        save({ reminders: r })
      },
      setSwitch: (kind, on) => {
        update((l) => ({ ...l, switches: { ...l.switches, [kind]: on } }))
        save({ settings: { reminders: { [kind]: on } } })
      },
    }
  }, [mine, uid])

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useProfile(): ProfileValue {
  const v = useContext(ProfileContext)
  if (!v) throw new Error('useProfile outside ProfileProvider')
  return v
}
