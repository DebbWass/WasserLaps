import { initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore'
import { connectStorageEmulator, getStorage, type FirebaseStorage } from 'firebase/storage'

// The Firebase web config is public by design (access is enforced by the security rules),
// but it still lives in app/.env.local, not in Git (docs/DESIGN.md §4). See .env.example.
// With VITE_USE_EMULATORS=true the app talks only to the local emulators.

export interface Services {
  app: FirebaseApp
  auth: Auth
  db: Firestore
  storage: FirebaseStorage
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
  const db = getFirestore(app)
  const storage = getStorage(app)
  if (useEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
    connectStorageEmulator(storage, '127.0.0.1', 9199)
  }
  services = { app, auth, db, storage }
  return services
}
