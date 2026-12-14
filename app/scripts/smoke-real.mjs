// Smoke test against the real Firebase project (TASK-027; AC-007 in stage 5, TC-007). The
// owner runs it and types the password; it is never stored or printed. It writes nothing:
// it signs in, reads the account's own user document (allowed) and another user's (must
// be denied), and with a uid given also that user's workouts (must be denied), then signs
// out.
//   cd app; node scripts/smoke-real.mjs [another user's uid]
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { collection, doc, getDoc, getDocs, getFirestore, limit, query, terminate } from 'firebase/firestore'

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^VITE_FIREBASE_\w+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
)

// One readline for both questions; lines are queued so piped input also works. While
// `muted` is on, typed characters are not echoed.
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
let muted = false
rl._writeToOutput = (s) => { if (!muted) rl.output.write(s) }
const lines = []
const waiting = []
rl.on('line', (l) => (waiting.length ? waiting.shift()(l) : lines.push(l)))
function ask(question, hidden = false) {
  muted = false
  rl.output.write(question)
  muted = hidden
  return new Promise((resolve) => {
    const done = (answer) => {
      muted = false
      if (hidden) rl.output.write('\n')
      resolve(answer.trim())
    }
    if (lines.length) done(lines.shift())
    else waiting.push(done)
  })
}

const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
})
const auth = getAuth(app)
const db = getFirestore(app)
let failed = 0
const report = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${text}`); if (!ok) failed++ }

console.log(`Project: ${env.VITE_FIREBASE_PROJECT_ID}`)
const email = await ask('Email: ')
const password = await ask('Password (hidden): ', true)
rl.close()
try {
  const { user } = await signInWithEmailAndPassword(auth, email, password)
  report(true, 'signed in')
  try {
    await getDoc(doc(db, 'users', user.uid))
    report(true, 'reads its own data')
  } catch (e) {
    report(false, `cannot read its own data: ${e.code ?? e.message}`)
  }
  const other = process.argv[2] || 'someone-else'
  try {
    await getDoc(doc(db, 'users', other))
    report(false, "read another user's data: the rules are NOT protecting it")
  } catch (e) {
    report(e.code === 'permission-denied', `another user's data is denied (${e.code ?? e.message})`)
  }
  try {
    await getDocs(query(collection(db, 'users', other, 'workouts'), limit(1)))
    report(false, "read another user's workouts: the rules are NOT protecting them")
  } catch (e) {
    report(e.code === 'permission-denied', `another user's workouts are denied (${e.code ?? e.message})`)
  }
  await signOut(auth)
} catch (e) {
  report(false, `sign-in failed: ${e.code ?? e.message}`)
}
await terminate(db)
console.log(failed ? `${failed} check(s) failed` : 'All checks passed')
process.exitCode = failed ? 1 : 0
