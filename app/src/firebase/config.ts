import { initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth'
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore'

// The Firebase web config is public by design (access is enforced by the security rules),
// but it still lives in app/.env.local, not in Git (docs/DESIGN.md §4). See .env.example.
// With VITE_USE_EMULATORS=true the app talks only to the local emulators.
// No Cloud Storage: the project stays on the free Spark plan (CR-002).

export interface Services {
  app: FirebaseApp
  auth: Auth
  db: Firestore
}

let services: Services | null = null

export function firebase(): Services {
  if (services) return services
  const env = import.meta.env
  const useEmulators = env.VITE_USE_EMULATORS === 'true'
  const projectId = env.VITE_FIREBASE_PROJECT_ID || (useEmulators ? 'demo-wasserlaps' : '')
  if (!projectId) throw new Error('Firebase is not configured: copy app/.env.example to app/.env.local')
  const app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY || 'demo-key',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`,
    appId: env.VITE_FIREBASE_APP_ID || undefined,
  })
  const auth = getAuth(app)
  // Saved workouts stay on the device, so they show without a connection (SC-03,
  // docs/DESIGN.md §1). Falls back to memory only where the browser has no IndexedDB.
  let db: Firestore
  try {
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
  } catch {
    db = getFirestore(app)
  }
  if (useEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }
  services = { app, auth, db }
  return services
}
