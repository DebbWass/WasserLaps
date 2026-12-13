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
  })
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), workout), { distanceM: 1240 })
    await setDoc(doc(ctx.firestore(), `users/${OWNER}`), { settings: { theme: 'dark' } })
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

describe('Debug copies (CR-002)', () => {
  const wrk = `${workout}/debug/wrk`
  const imp = `users/${OWNER}/imports/05ddff3133394d4b51177808_1765600000`
  const bytes = { name: '00000001.WRK', importedAt: 1765600000 }

  it('owner writes, reads and deletes her debug copies', async () => {
    const db = env.authenticatedContext(OWNER).firestore()
    await assertSucceeds(setDoc(doc(db, wrk), bytes))
    await assertSucceeds(setDoc(doc(db, imp), { importedAt: 1765600000, files: {} }))
    await assertSucceeds(getDoc(doc(db, wrk)))
    await assertSucceeds(deleteDoc(doc(db, imp)))
  })

  it('another user and a signed-out visitor cannot', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), wrk), bytes)
    })
    const other = env.authenticatedContext(OTHER).firestore()
    await assertFails(getDoc(doc(other, wrk)))
    await assertFails(setDoc(doc(other, imp), { importedAt: 1 }))
    const anon = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(anon, wrk)))
  })
})

describe('Settings document (INC-2)', () => {
  const me = `users/${OWNER}`

  it('owner saves valid settings, in full or one field at a time', async () => {
    const db = env.authenticatedContext(OWNER).firestore()
    await assertSucceeds(setDoc(doc(db, me), { settings: { language: 'he', theme: 'light', units: 'yd' } }))
    await assertSucceeds(setDoc(doc(db, me), { settings: { units: 'm' } }, { merge: true }))
    await assertSucceeds(setDoc(doc(db, me), { settings: { watchNames: { abc: 'Pool watch' } } }, { merge: true }))
  })

  it('unknown values or fields are refused', async () => {
    const db = env.authenticatedContext(OWNER).firestore()
    await assertFails(setDoc(doc(db, me), { settings: { units: 'km' } }, { merge: true }))
    await assertFails(setDoc(doc(db, me), { settings: { theme: 'pink' } }, { merge: true }))
    await assertFails(setDoc(doc(db, me), { settings: { colour: 'red' } }, { merge: true }))
    await assertFails(setDoc(doc(db, me), { admin: true }, { merge: true }))
  })

  it('another user cannot change them', async () => {
    const db = env.authenticatedContext(OTHER).firestore()
    await assertFails(setDoc(doc(db, me), { settings: { units: 'm' } }, { merge: true }))
  })
})
