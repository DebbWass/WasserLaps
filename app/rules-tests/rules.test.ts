import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore'
import { getBytes, ref, uploadBytes } from 'firebase/storage'

// AC-007: only the owner reaches her data, enforced by the database itself.
// Runs against the emulators started by `npm run test:rules`.
const root = (p: string) => readFileSync(fileURLToPath(new URL(`../../${p}`, import.meta.url)), 'utf8')

let env: RulesTestEnvironment
const OWNER = 'owner-uid'
const OTHER = 'other-uid'
const workout = `users/${OWNER}/workouts/05ddff3133394d4b51177808_1568012152`

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-wasserlaps',
    firestore: { rules: root('firestore.rules') },
    storage: { rules: root('storage.rules') },
  })
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.clearStorage()
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), workout), { distanceM: 1240 })
    await setDoc(doc(ctx.firestore(), `users/${OWNER}`), { settings: { theme: 'dark' } })
    await uploadBytes(ref(ctx.storage(), `users/${OWNER}/raw/x/1/00000001.WRK`), new Uint8Array([1, 2, 3]))
  })
})

describe('Firestore', () => {
  it('owner reads and writes her own documents', async () => {
    const db = env.authenticatedContext(OWNER).firestore()
    await assertSucceeds(getDoc(doc(db, workout)))
    await assertSucceeds(getDoc(doc(db, `users/${OWNER}`)))
    await assertSucceeds(setDoc(doc(db, `${workout}/detail/data`), { sets: [] }))
    await assertSucceeds(deleteDoc(doc(db, workout)))
  })

  it('another signed-in user cannot read or write the owner\'s data', async () => {
    const db = env.authenticatedContext(OTHER).firestore()
    await assertFails(getDoc(doc(db, workout)))
    await assertFails(getDoc(doc(db, `users/${OWNER}`)))
    await assertFails(setDoc(doc(db, `users/${OWNER}/workouts/evil`), { distanceM: 1 }))
    await assertFails(deleteDoc(doc(db, workout)))
  })

  it('a signed-out visitor gets nothing', async () => {
    const db = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(db, workout)))
    await assertFails(setDoc(doc(db, `users/${OWNER}`), { settings: {} }))
  })

  it('nothing outside users/{uid} is open, even to the owner', async () => {
    const db = env.authenticatedContext(OWNER).firestore()
    await assertFails(setDoc(doc(db, 'public/anything'), { a: 1 }))
    await assertFails(getDoc(doc(db, 'users-index/all')))
  })
})

describe('Storage', () => {
  const file = `users/${OWNER}/raw/x/1/00000001.WRK`

  it('owner uploads and reads her raw files', async () => {
    const st = env.authenticatedContext(OWNER).storage()
    await assertSucceeds(getBytes(ref(st, file)))
    await assertSucceeds(uploadBytes(ref(st, `users/${OWNER}/raw/x/2/00000002.WRK`), new Uint8Array([4])))
  })

  it('another user and a signed-out visitor cannot', async () => {
    const other = env.authenticatedContext(OTHER).storage()
    await assertFails(getBytes(ref(other, file)))
    await assertFails(uploadBytes(ref(other, `users/${OWNER}/raw/x/3/a.WRK`), new Uint8Array([4])))
    const anon = env.unauthenticatedContext().storage()
    await assertFails(getBytes(ref(anon, file)))
  })

  it('files of 20 MB or more are refused', async () => {
    const st = env.authenticatedContext(OWNER).storage()
    await assertFails(uploadBytes(ref(st, `users/${OWNER}/raw/x/4/big.RAW`), new Uint8Array(20 * 1024 * 1024)))
  })
})
