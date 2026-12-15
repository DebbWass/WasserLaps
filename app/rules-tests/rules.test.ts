import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { Bytes, deleteDoc, doc, getDoc, setDoc, updateDoc, writeBatch } from 'firebase/firestore'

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
    await assertSucceeds(setDoc(doc(db, `${workout}/detail/data`), { sets: [], lengths: [] }))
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
  const bytes = { name: '00000001.WRK', bytes: Bytes.fromUint8Array(new Uint8Array(4000)), importedAt: 1765600000 }

  it('owner writes, reads and deletes her debug copies', async () => {
    const db = env.authenticatedContext(OWNER).firestore()
    await assertSucceeds(setDoc(doc(db, wrk), bytes))
    await assertSucceeds(setDoc(doc(db, imp), { deviceId: '05ddff3133394d4b51177808', importedAt: 1765600000, files: {} }))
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

describe('Profile and reminders (INC-9, CR-005)', () => {
  const me = `users/${OWNER}`
  const jpeg = 'data:image/jpeg;base64,' + 'A'.repeat(20_000)

  it('owner saves a profile, reminder switches and reminder answers', async () => {
    const db = env.authenticatedContext(OWNER).firestore()
    await assertSucceeds(setDoc(doc(db, me), { profile: { name: 'Dana', birthDate: '1983-04-17', photo: jpeg } }, { merge: true }))
    await assertSucceeds(setDoc(doc(db, me), { profile: { photo: 'avatar:fish' } }, { merge: true }))
    await assertSucceeds(setDoc(doc(db, me), { profile: { name: '', birthDate: '', photo: '' } }, { merge: true }))
    await assertSucceeds(setDoc(doc(db, me), { settings: { reminders: { birthday: false, weight: true } } }, { merge: true }))
    await assertSucceeds(setDoc(doc(db, me), { reminders: { birthdayDone: 2026, birthdayLater: '2026-12-15', weightMonth: '2026-12' } }, { merge: true }))
  })

  it('wrong values, unknown fields and a large or foreign picture are refused', async () => {
    const db = env.authenticatedContext(OWNER).firestore()
    await assertFails(setDoc(doc(db, me), { profile: { name: 'x'.repeat(61) } }, { merge: true }))
    await assertFails(setDoc(doc(db, me), { profile: { birthDate: '17.04.1983' } }, { merge: true }))
    await assertFails(setDoc(doc(db, me), { profile: { weight: 70 } }, { merge: true }))
    await assertFails(setDoc(doc(db, me), { profile: { photo: 'data:image/jpeg;base64,' + 'A'.repeat(60_000) } }, { merge: true }))
    await assertFails(setDoc(doc(db, me), { profile: { photo: 'data:image/svg+xml;base64,AAAA' } }, { merge: true }))
    await assertFails(setDoc(doc(db, me), { profile: { photo: 'https://example.com/me.jpg' } }, { merge: true }))
    await assertFails(setDoc(doc(db, me), { settings: { reminders: { birthday: 'yes' } } }, { merge: true }))
    await assertFails(setDoc(doc(db, me), { settings: { reminders: { push: true } } }, { merge: true }))
    await assertFails(setDoc(doc(db, me), { reminders: { weightMonth: 'December' } }, { merge: true }))
    await assertFails(setDoc(doc(db, me), { reminders: { birthdayDone: '2026' } }, { merge: true }))
  })

  it('another user can neither read nor change them', async () => {
    const db = env.authenticatedContext(OTHER).firestore()
    await assertFails(setDoc(doc(db, me), { profile: { name: 'Eve' } }, { merge: true }))
    await assertFails(setDoc(doc(db, me), { reminders: { weightMonth: '2026-12' } }, { merge: true }))
  })
})

describe('Imported workouts (INC-3)', () => {
  const device = '05ddff3133394d4b51177808'
  const key = `${device}_1700000000`
  const path = `users/${OWNER}/workouts/${key}`
  const valid = {
    deviceId: device, startEpoch: 1700000000, start: '2023-11-14T22:13:20', distanceM: 1000,
    poolM: 25, totalS: 1500, restS: 300, importedAt: 1765600000000, debugCopy: true, decoderVersion: 1,
  }

  it('owner saves a new workout under its own key', async () => {
    const db = env.authenticatedContext(OWNER).firestore()
    await assertSucceeds(setDoc(doc(db, path), valid))
  })

  it('a key that does not match the workout, or missing fields, are refused', async () => {
    const db = env.authenticatedContext(OWNER).firestore()
    await assertFails(setDoc(doc(db, `users/${OWNER}/workouts/${device}_1`), valid))
    await assertFails(setDoc(doc(db, path), { ...valid, poolM: 0 }))
    const { totalS: _drop, ...partial } = valid
    void _drop
    await assertFails(setDoc(doc(db, path), partial))
  })

  it('a saved workout is never overwritten; only the cleanup turns debugCopy off', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), path), valid)
    })
    const db = env.authenticatedContext(OWNER).firestore()
    await assertFails(setDoc(doc(db, path), { ...valid, distanceM: 2000 }))
    await assertFails(updateDoc(doc(db, path), { distanceM: 2000 }))
    await assertFails(updateDoc(doc(db, path), { debugCopy: true, distanceM: 1 }))
    await assertSucceeds(updateDoc(doc(db, path), { debugCopy: false }))
  })

  it('a debug copy larger than a watch file is refused', async () => {
    const db = env.authenticatedContext(OWNER).firestore()
    const big = { name: 'X.WRK', bytes: Bytes.fromUint8Array(new Uint8Array(300_000)), importedAt: 1 }
    await assertFails(setDoc(doc(db, `${path}/debug/wrk`), big))
  })

  it('another user cannot save a workout into the owner\'s account', async () => {
    const db = env.authenticatedContext(OTHER).firestore()
    await assertFails(setDoc(doc(db, path), valid))
  })
})

describe('Deleted workouts (INC-6, ADR-022)', () => {
  const gone = `users/${OWNER}/deleted/05ddff3133394d4b51177808_1568012152`
  const mark = { start: '2019-09-09T06:55:52', distanceM: 1240, deletedAt: 1765700000000 }

  it('owner deletes a workout with its parts and remembers it in one batch', async () => {
    const db = env.authenticatedContext(OWNER).firestore()
    const batch = writeBatch(db)
    batch.delete(doc(db, workout))
    batch.delete(doc(db, `${workout}/detail/data`))
    batch.delete(doc(db, `${workout}/debug/wrk`))
    batch.set(doc(db, gone), mark)
    await assertSucceeds(batch.commit())
    await assertSucceeds(getDoc(doc(db, gone)))
    await assertSucceeds(deleteDoc(doc(db, gone)))
  })

  it('other fields, a change, or another user are refused', async () => {
    const db = env.authenticatedContext(OWNER).firestore()
    await assertFails(setDoc(doc(db, gone), { ...mark, note: 'x' }))
    await assertFails(setDoc(doc(db, gone), { ...mark, deletedAt: 'today' }))
    await assertSucceeds(setDoc(doc(db, gone), mark))
    await assertFails(updateDoc(doc(db, gone), { distanceM: 1 }))
    const other = env.authenticatedContext(OTHER).firestore()
    await assertFails(getDoc(doc(other, gone)))
    await assertFails(setDoc(doc(other, `users/${OWNER}/deleted/x`), mark))
  })
})
