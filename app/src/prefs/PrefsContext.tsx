import { doc, onSnapshot, setDoc } from 'firebase/firestore'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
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

  useEffect(() => {
    applyToDocument(language, prefs.theme)
    void initI18n(language)
  }, [language, prefs.theme])

  useEffect(() => {
    if (!uid) return
    const ref = doc(firebase().db, 'users', uid)
    return onSnapshot(
      ref,
      (snap) => {
        const saved = snap.get('settings') as unknown
        if (saved === undefined) {
          // Nothing saved yet. Trust that only when the server says so: an empty local
          // cache right after sign-in must not overwrite the account's choices.
          if (snap.metadata.fromCache) return
          // First sign-in on any device: keep what was chosen here and save it.
          void setDoc(ref, { settings: loadPrefs() }, { merge: true }).catch(() => {})
          return
        }
        const savedNames = (saved as { watchNames?: unknown } | null)?.watchNames
        setNames({ uid, names: parseNames(savedNames) })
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
        if (uid) void setDoc(doc(firebase().db, 'users', uid), { settings: p }, { merge: true }).catch(() => {})
      },
      watchNames,
      setWatchName: (deviceId, name) => {
        if (uid) setNames({ uid, names: { ...watchNames, [deviceId]: name } })
        if (uid)
          void setDoc(doc(firebase().db, 'users', uid), { settings: { watchNames: { [deviceId]: name } } }, { merge: true }).catch(() => {})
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
