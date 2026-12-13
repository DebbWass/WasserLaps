import { doc, onSnapshot, setDoc } from 'firebase/firestore'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthContext'
import { firebase } from '../firebase/config'
import { initI18n } from '../i18n'
import { applyToDocument, loadPrefs, parsePrefs, resolveLanguage, savePrefs, type Language, type Prefs } from './prefs'

interface PrefsValue {
  prefs: Prefs
  language: Language
  setPrefs: (p: Partial<Prefs>) => void
  /** Watch device id → name the owner gave it ('' = not named yet). Signed in only. */
  watchNames: Record<string, string>
  setWatchName: (deviceId: string, name: string) => void
}

const PrefsContext = createContext<PrefsValue | null>(null)

/** Keeps string names only, at most 40 characters. */
function parseNames(raw: unknown): Record<string, string> {
  if (typeof raw !== 'object' || !raw) return {}
  const out: Record<string, string> = {}
  for (const [id, name] of Object.entries(raw)) if (typeof name === 'string') out[id] = name.slice(0, 40)
  return out
}

const same = (a: Prefs, b: Prefs) => a.language === b.language && a.theme === b.theme && a.units === b.units

/**
 * Language, theme and units. Signed out: this browser only. Signed in: the choices saved in
 * users/{uid}.settings win, follow changes made on another device, and every change here
 * is saved there too (REQ-010, REQ-011, REQ-017; AC-005, AC-010).
 */
export function PrefsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const uid = user?.uid
  const [prefs, setState] = useState<Prefs>(() => loadPrefs())
  // Tagged with the account they belong to, so another sign-in never sees them.
  const [names, setNames] = useState<{ uid: string; names: Record<string, string> } | null>(null)
  const watchNames = useMemo(() => (names && names.uid === uid ? names.names : {}), [names, uid])
  const language = resolveLanguage(prefs.language, navigator.languages ?? [navigator.language])
  // Saves of this device not yet confirmed by the server. While there are any, what the
  // server sends is older than what is shown here: it would flip a newer choice back.
  const saving = useRef(0)

  useEffect(() => {
    applyToDocument(language, prefs.theme)
    void initI18n(language)
  }, [language, prefs.theme])

  /** Saves to users/{uid} (merged), counting the save until the server confirms it. */
  function save(id: string, data: object) {
    saving.current++
    void setDoc(doc(firebase().db, 'users', id), data, { merge: true })
      .catch(() => {})
      .finally(() => saving.current--)
  }

  useEffect(() => {
    if (!uid) return
    const ref = doc(firebase().db, 'users', uid)
    return onSnapshot(
      ref,
      // Also when only "confirmed by the server" changes: that is when choices are taken.
      { includeMetadataChanges: true },
      (snap) => {
        if (saving.current > 0) return
        // Language, theme and units are taken from the server only: the device copy may be
        // older than the choices this browser keeps itself.
        const fromServer = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites
        const saved = snap.get('settings') as unknown
        if (saved === undefined) {
          // Nothing saved yet. Trust that only when the server says so: an empty local
          // cache right after sign-in must not overwrite the account's choices.
          if (!fromServer) return
          // First sign-in on any device: keep what was chosen here and save it.
          save(uid, { settings: loadPrefs() })
          return
        }
        // Watch names: the device copy is good enough to show, offline too.
        const savedNames = (saved as { watchNames?: unknown } | null)?.watchNames
        setNames({ uid, names: parseNames(savedNames) })
        if (!fromServer) return
        const next = parsePrefs(saved)
        setState((old) => (same(old, next) ? old : next))
        savePrefs(next)
      },
      () => {}, // offline or denied: the local choices stay in use
    )
  }, [uid])

  const value = useMemo<PrefsValue>(
    () => ({
      prefs,
      language,
      setPrefs: (p) => {
        setState((old) => {
          const next = { ...old, ...p }
          savePrefs(next)
          return next
        })
        if (uid) save(uid, { settings: p })
      },
      watchNames,
      setWatchName: (deviceId, name) => {
        if (uid) setNames({ uid, names: { ...watchNames, [deviceId]: name } })
        if (uid) save(uid, { settings: { watchNames: { [deviceId]: name } } })
      },
    }),
    [prefs, language, uid, watchNames],
  )
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePrefs(): PrefsValue {
  const v = useContext(PrefsContext)
  if (!v) throw new Error('usePrefs outside PrefsProvider')
  return v
}
