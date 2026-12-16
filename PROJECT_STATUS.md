# Project status

Last update: 2026-12-15

## Where we are

- **Stage:** 5, integrated QA and acceptance; plan approved 2026-12-14 (ADR-023). Stage 4
  done 2026-12-14 (INC-1..7).
- **Last completed:** stage 3 (TASK-020..029): decoder `--json` reference; app skeleton in
  `app/`; owner-only Firestore rules, deployed to the owner's project `wasserlaps` (Spark
  plan, CR-002); owner's sign-in verified on the real project; setup guide; test plan.
- **In progress:** stage 4. INC-1 done 2026-12-13: decoder in TypeScript
  (`app/src/decoder/`) gives exactly the Python reference's values on all 15 workouts.
  INC-2 done 2026-12-13: sign in, forgot password, sign out, every other screen needs
  sign-in (ADR-016); settings screen with units, saved per user (ADR-017).
  INC-3 done 2026-12-13: import from the watch folder, only new workouts, report, debug
  copies with their 3-month cleanup, watch names in settings (ADR-018).
  INC-4 done 2026-12-13: workout list by month and workout screen with stroke tabs and
  SWOLF against the owner's own average (ADR-019); saved workouts stay on the device for
  offline viewing.
  INC-7 done 2026-12-14: Progress screen (ADR-020): pace, SWOLF, distance per stroke and
  strokes per length over time, one point per workout, against the period's average;
  volume per month or week; period, stroke and pool pickers.
  INC-5 done 2026-12-14: set chart and set list on the workout screen (ADR-021): a bar
  per set coloured by stroke, a medley split into its strokes in order (AC-004), measure
  and axis pickers, the set's lengths opened in place. Progress charts now run left to
  right in Hebrew too, as ADR-011 says.
  INC-6 done 2026-12-14 (ADR-022): delete a workout with a confirmation; a deleted
  workout is not imported again unless the import report is asked to; CSV export as one
  ZIP of three files (workouts, sets, lengths) in the chosen units; install from Settings
  when the browser offers it; every workout's sets kept on the device for offline viewing;
  sign-out deletes the device's copy. New rule for `users/{uid}/deleted/{key}`, deployed to
  `wasserlaps` on 2026-12-14 with the owner's go-ahead.
  TASK-026 done 2026-12-13 (project opened by the owner; D-1 decided as CR-002: free
  Spark plan, no Cloud Storage, 3-month debug copy of the small watch files in Firestore).
- **INC-8 done 2026-12-14** (CR-004, ADR-024), asked for by the owner before the stage 5
  preview: Settings › Reset data deletes every workout of the account (sets, lengths,
  debug copies, import records, deleted-workout records) after a typed confirmation; the
  account, settings and watch names stay. No rule change. Fixed on the way: a workout
  whose sets are missing could keep waiting instead of saying so, once the background
  fetch of every workout's sets (INC-6) had learned they were missing.
- **Stage 5:** plan approved (ADR-023); manual cases TC-001..TC-020 and the session order
  in `docs/qa/TEST_PLAN.md` §5, §6; results in `docs/qa/RESULTS.md` (run QA-1). Start steps
  S1..S4 passed. Parts A and B ran on `c5c684b`: 15 cases passed; TC-012 and TC-019 failed
  (low), recorded as BUG-001 and BUG-002. Part C began on the owner's phone and found
  BUG-003 (medium, menu bar scrolled away). All three fixed in `461f3ed`; BUG-001 and
  BUG-003 retested at the preview address in the built-in browser. Part C passed on the
  owner's phone (2026-12-15, owner's report): BUG-003 retest, TC-006, TC-008, TC-010,
  TC-011 step 2, TC-016, TC-017. Still to run: TC-018 (part A), BUG-002 retest on the PC, end steps E1..E4, then the
  stage 5 gate.
- **Preview address:** https://wasserlaps--qa-p09ldca1.web.app, release candidate
  `461f3ed` (`c5c684b` with the BUG-001..003 fixes), published 2026-12-15 with the owner's
  go-ahead, expires 2026-12-22 08:15. HTTPS and PWA files checked (`docs/qa/RESULTS.md`).
- **Profile preview (INC-9 part 1, not part of stage 5):** https://wasserlaps--profile-tuvx6nf8.web.app,
  `38c987b` from branch `feat/inc-9-profile` (merged into `main` 2026-12-15), published 2026-12-15 with the owner's go-ahead,
  expires 2026-12-22 21:17. Its rules are deployed to `wasserlaps`; they only add fields, so
  the release candidate keeps working.
- **Bluetooth preview (INC-10, for the owner's manual tests):** https://wasserlaps--bluetooth-3ioswyew.web.app,
  `b92af05` from `main`, published 2026-12-16 with the owner's go-ahead, expires 2026-12-23 11:20.
  Its rules are deployed to `wasserlaps`; they only add fields, so the earlier previews keep working.
- **Bluetooth probe (ADR-028, TASK-043, not part of the app):** https://wasserlaps--bt-probe-fhfs8gft.web.app/bt-probe.html,
  `9b23e10` from branch `spike/bt-probe` (never merged), published 2026-12-16 with the owner's
  go-ahead, expires 2026-12-23 10:25. Reads the watch with read commands only; saves and sends nothing.
- **Next approved action (owner, 2026-12-15, ADR-026: development first, the owner's manual
  tests at the end):** INC-9 part 2 (TASK-041 decoding, TASK-042 wireframe for the owner's
  approval, then the build), then Bluetooth import (ADR-028, ADR-029: INC-9 part 2 merged 2026-12-16; INC-10 built and merged into `main` 2026-12-16; its rules deployed and preview `bluetooth` published the same day at the owner's go-ahead; next, the owner's manual tests). Claude runs every
  check that needs no owner. At the end: TC-018, BUG-002 retest, the new increments'
  manual cases, E1..E4, the stage 5 gate. The permanent site still needs its own approval
  (stage 6).

## Stages and gates

| Stage | State |
| --- | --- |
| 1. Discovery and requirements | approved 2026-12-08 (ADR-008) |
| 2. Product and technical design | approved 2026-12-08 (ADR-013) |
| 3. Implementation plan and foundation | approved 2026-12-13 (ADR-015) |
| 4. Delivery in increments | done: INC-1..8 (2026-12-14) |
| 5. Integrated QA and acceptance | in progress: plan approved 2026-12-14 (ADR-023) |
| 6. Release and handover | not started |
| 7. Maintenance | not started |

## Workspace

- Folder: `D:\AI_Agents\SwimWatch`. Stages 1 to 3 merged into `main` (2026-12-13). Each
  stage 4 increment gets its own branch `feat/inc-N-...`, merged into `main` when done.
- Web app: `app/` (`npm install` once, then the commands in `docs/qa/TEST_PLAN.md` §3).
  Firebase config goes in `app/.env.local` (ignored); `app/.env.example` lists the keys.
- Ignored, never committed: `watchFiles/` (owner's watch data: `watch1/` second watch, `watch2/` first watch), `output/` (CSV exports),
  the old app's APK.

## Latest evidence

| Check | Command | Result | Date |
| --- | --- | --- | --- |
| Decoder cross-checks, first watch (6 workouts) | `python tools/swimwatch.py watchFiles/watch2 --check` | passed | 2026-12-08 |
| Brand contrast, WCAG 2.1 AA, dark and light themes | script over `docs/brand/palette.json` | passed (35 of 35 pairs) | 2026-12-08 |
| Decoder cross-checks, second watch (9 workouts) | `python tools/swimwatch.py watchFiles/watch1 --check` | 8 passed; workout 9 failed set checks only (known watch glitch, CR-001) | 2026-12-08 |
| Unit tests (palette = theme.css, translations, preferences) | `npm run test` in `app/` | passed, 9 of 9 | 2026-12-08 |
| TypeScript strict, ESLint, production build with PWA | `npm run typecheck`, `lint`, `build` in `app/` | passed | 2026-12-08 |
| Security rules, Firestore and Storage, emulators (AC-007 baseline) | `npm run test:rules` in `app/` | passed, 7 of 7 (three runs; the first cold run timed out in setup, timeout raised) | 2026-12-08 |
| End-to-end smoke on Edge, PC and phone sizes, emulators | `npm run test:e2e` in `app/` | passed, 12 of 12 | 2026-12-08 |
| Reference decoder after the `--json` change, both watches | `--check` | unchanged: first watch 6 OK; second watch 8 OK, workout 9 set checks only | 2026-12-08 |
| After removing Storage (CR-002): typecheck, lint, unit, build | `npm run typecheck`, `lint`, `test`, `build` in `app/` | passed; unit 9 of 9 | 2026-12-13 |
| Security rules incl. debug-copy paths, emulator | `npm run test:rules` in `app/` | passed, 6 of 6 | 2026-12-13 |
| End-to-end smoke, emulators | `npm run test:e2e` in `app/` | passed, 12 of 12 | 2026-12-13 |
| Firestore rules on the real project | `firebase deploy --only firestore:rules --project wasserlaps`; signed-out REST read | deployed; signed-out read 403 | 2026-12-13 |
| INC-1 golden test: TS decoder = Python reference, 15 workouts, both watches | `npm run test` in `app/` with `SWIMWATCH_WATCH_DIR` and `SWIMWATCH_GOLDEN_DIR` set | passed, 19 of 19 (all unit tests 45 of 45) | 2026-12-13 |
| INC-1 without watch data, as in Git: synthetic decoder and metric tests | `npm run test` in `app/` | passed, 26 of 26; golden skipped | 2026-12-13 |
| INC-1 regression: typecheck, lint, build, rules, e2e | `npm run typecheck`, `lint`, `build`, `test:rules`, `test:e2e` | passed; rules 6 of 6, e2e 12 of 12 | 2026-12-13 |
| INC-2 part 1: unit (auth messages) and all unit tests | `npm run test` in `app/` | passed, 31 of 31 without watch data; 50 of 50 with it | 2026-12-13 |
| INC-2 part 1: e2e on emulators, PC and phone sizes, Hebrew and English (sign in, errors, session, sign out, forgot password and reset by link, unknown address, language and theme on sign-in) | `npm run test:e2e` in `app/` | passed, 32 of 32 (twice) | 2026-12-13 |
| INC-2 part 1: typecheck, lint, build, rules | as above | passed; rules 6 of 6 | 2026-12-13 |
| INC-2 part 1: screens checked by eye, Hebrew dark and English light, PC and phone | Playwright screenshots | two fixes: eye button over the first character in Hebrew; Edge's second eye button hidden | 2026-12-13 |
| INC-2 part 2: rules incl. settings validation | `npm run test:rules` in `app/` | passed, 9 of 9 (found and fixed: `{document=**}` matched the user document) | 2026-12-13 |
| INC-2 part 2: e2e incl. settings on a second device, sign-out and in, first sign-in | `npm run test:e2e` in `app/` | passed, 38 of 38, three runs in a row (fixed on the way: cached empty settings no longer overwrite saved ones; sign-out waits for pending saves) | 2026-12-13 |
| INC-2 part 2: unit, typecheck, lint, build; settings screen by eye, Hebrew dark phone and English light PC | as above; Playwright screenshots | passed; unit 31 of 31 (50 of 50 with watch data) | 2026-12-13 |
| Updated rules (settings validation, ADR-017) on the real project | `firebase deploy --only firestore:rules --project wasserlaps` (owner's go-ahead); signed-out REST read and write | deployed; user document, workouts path and signed-out write all 403 | 2026-12-13 |
| INC-3: rules for workouts, details, debug copies, imports | `npm run test:rules` in `app/` | passed, 14 of 14 | 2026-12-13 |
| INC-3: e2e import (only new, re-import, damaged file, wrong folder, phone, watch name, 3-month cleanup) | `npm run test:e2e` in `app/` | passed, 43 of 43, four runs (fixed on the way: workers 4, existing workouts read from the server) | 2026-12-13 |
| INC-3: the owner's two real watch folders | `npm run test:e2e:real` with `SWIMWATCH_WATCH_DIR` | passed: all 15 workouts imported, then nothing new | 2026-12-13 |
| INC-3: unit, typecheck, lint, build; import screen by eye, Hebrew and English, PC and phone | as above; Playwright screenshots | passed; unit 38 of 38 (57 of 57 with watch data) | 2026-12-13 |
| INC-3 rules on the real project | `firebase deploy --only firestore:rules --project wasserlaps` (owner's go-ahead); signed-out REST reads and write | deployed; user document, workout, debug copy, import and signed-out write all 403 | 2026-12-13 |
| INC-4: what the screens show, per tab; SWOLF verdicts; months; previous / next; AC-002 and AC-003 on the owner's 15 workouts | `npm run test` in `app/` with `SWIMWATCH_WATCH_DIR` | passed, 69 of 69 (48 of 48 and 4 skipped without watch data) | 2026-12-13 |
| INC-4: e2e list and workout (empty, months, stats, tabs, previous / next, yards, offline, rebuilt sets, Hebrew) | `npm run test:e2e` in `app/` | passed, 55 of 55, four runs in a row (fixed on the way: tab row widened the phone page; with the on-device cache, a late echo of the app's own save could flip a setting back for a moment) | 2026-12-13 |
| INC-4: typecheck, lint, build, rules; screens by eye with the owner's 15 real workouts, Hebrew, PC and phone | as above; Playwright screenshots | passed; rules 14 of 14 | 2026-12-13 |
| INC-7: periods, pools, strokes (100 m rule), measures, verdicts, volume per month and week; AC-013 on the owner's 15 workouts (every point equals the workout's own screen; volume adds up to 29,020 m, 15 workouts) | `npm run test` in `app/` with `SWIMWATCH_WATCH_DIR` | passed, 82 of 82 (57 of 57 and 8 skipped without watch data) | 2026-12-14 |
| INC-7: e2e Progress (empty, four measures and volume, choosing a point, opening its workout, stroke with too few or no workouts, empty period, pickers kept, two pool lengths, Hebrew) | `npm run test:e2e` in `app/` | passed, 63 of 63, four runs in a row | 2026-12-14 |
| INC-5: sets split by stroke, rest after each set, a stroke's part on its tab, measures, ticks; AC-004 on the owner's workout of 15.10.2019 (sets 11 to 16: butterfly, backstroke, breaststroke, freestyle); every workout's bars add up to its distance, lengths and swim time | `npm run test` in `app/` with `SWIMWATCH_WATCH_DIR` | passed, 90 of 90 (62 of 62 and 11 skipped without watch data) | 2026-12-14 |
| INC-5: e2e sets (medley order left to right, list, lengths opened by bar, row and arrows, SWOLF on the time axis, backstroke tab, previous keeps the pickers, old set address, sets not readable, Hebrew); AC-004 after importing the owner's real folders | `npm run test:e2e`, `npm run test:e2e:real` in `app/` | passed, 71 of 71 in four of five full runs; one run lost 3 import tests together when the local Firestore emulator dropped its connection (import code unchanged); real import passed | 2026-12-14 |
| INC-5: typecheck, lint, build, rules; screen by eye with the owner's real workouts, Hebrew and English, PC and phone | as above; Playwright screenshots | passed; rules 14 of 14 (fixed on the way: the set list on the phone took 5 lines per set, now 3) | 2026-12-14 |
| INC-6: CSV (headers in Hebrew and English, units, byte-order mark, quoting), ZIP (CRC-32, read back); the owner's 15 workouts give 15, 371 and 1,451 rows and 15.10.2019 matches its screen; the real ZIP opens in Python and in Windows | `npm run test` in `app/` with `SWIMWATCH_WATCH_DIR` | passed, 95 of 95 (66 of 66 and 12 skipped without watch data) | 2026-12-14 |
| INC-6: rules for deleted workouts (owner only, exact fields) | `npm run test:rules` in `app/` | passed, 16 of 16 | 2026-12-14 |
| INC-6: e2e delete (cancel, confirm, gone from the account, remembered), re-import skips it and imports it when asked, export ZIP in yards, yards on the set chart and list, offline every workout with its sets, delete and export wait for a connection, sign-out empties the device's copy, install, Hebrew | `npm run test:e2e`, `npm run test:e2e:real` in `app/` | passed, 86 of 86 in three of three runs after a fix (one earlier run failed a sign-out test: the page reloads after sign-out now, the tests wait for it); real import passed | 2026-12-14 |
| INC-6 rules on the real project | `firebase deploy --only firestore:rules --project wasserlaps` (owner's go-ahead); signed-out REST read, create and delete of a deleted-workout mark, and read of a workout | deployed; all 403 | 2026-12-14 |
| INC-6: typecheck, lint, build; screens by eye with the owner's real workouts, Hebrew and English, PC and phone | as above; Playwright screenshots | passed (fixed on the way: counts in Settings showed 1451, now 1,451) | 2026-12-14 |
| INC-8: e2e reset data (typed word in English and Hebrew, Enter does not delete early, cancel keeps everything, the export link, everything deleted but the settings and watch names, stopped by a lost connection and continued, offline, nothing to delete) | `npm run test:e2e` in `app/` | passed, 24 of 24 in three runs; full suite 94 of 94 in four runs (fixed on the way: the missing-sets message could wait for ever after the INC-6 background fetch; the Data and Reset cards said "nothing" for a moment while loading) | 2026-12-14 |
| INC-9 part 1: profile values, age, 29 February, birthday and monthly weight reminders | `npm run test` in `app/` | passed, 83 of 83 (17 new; 12 skipped without watch data) | 2026-12-15 |
| INC-9 part 1: rules for profile, reminders and reminder switches (owner only, valid values, picture size and kind) | `npm run test:rules` in `app/` | passed, 19 of 19 | 2026-12-15 |
| INC-9 part 1: e2e profile (name and birth date saved at once and seen on another device, future date, photo made 192 px JPEG, unreadable picture, avatar, remove, first letter), birthday (on the day, Later, Done), birth date given after the birthday, monthly weight (starts counting, asks next month, Got it), switches, Hebrew | `npm run test:e2e` in `app/` | passed: full suite 111, 11 skipped by design (PC-only, phone-only, real watch data) | 2026-12-15 |
| INC-9 part 1: typecheck, lint, build; screens by eye, Hebrew dark phone and English light PC | as above; Playwright screenshots | passed (fixed on the way: "Remove the photo" was under 44 px) | 2026-12-15 |
| INC-9 part 1 rules on the real project; `38c987b` at preview channel `profile` | `firebase deploy --only firestore:rules --project wasserlaps` and `firebase hosting:channel:deploy profile --expires 7d` (owner's go-ahead); signed-out REST read of a user document and write of `profile`; curl and built-in browser | deployed; both 403; the channel serves the new build (sign-in screen, deep address `/settings/profile`, manifest, `sw.js`, `http://` 301); channel `qa` still serves `461f3ed`; permanent site still 404 | 2026-12-15 |
| INC-9 part 1 merged into `main`: typecheck, lint, unit, rules, e2e | as above in `app/` | passed: unit 83 (12 skipped without watch data), rules 19 of 19, e2e 111 with 11 skipped by design; profile e2e 70 of 70 in five repeats (fixed on the way: the birthday test could overwrite "Later" before the app's own write reached the emulator; it now waits for that write) | 2026-12-15 |
| TASK-041: `WCONFIG.BIN` reader (weight and unit, age, sex, wrist, pool; wrong size, no end mark, unknown letters refused) | `npm run test` in `app/` with `SWIMWATCH_WATCH_DIR` and `SWIMWATCH_GOLDEN_DIR` set to the owner's files | passed, 118 of 118 (5 new on synthetic files; 1 new on the owner's files: both watches read and agree, and their pool equals every workout's pool) | 2026-12-15 |
| INC-9 part 2: watch values and weight-point rule (month after, 31st, changes, wrist alone), age and two-watches reminders (Done until the next import, Later, switches, birthday first), weights CSV, settings file beside WORKOUTS | `npm run test` in `app/` with the owner's watch files | passed, 135 of 135 | 2026-12-15 |
| INC-9 part 2: rules for `watchValues`, the new reminder keys and switches, `weights/{at}` (owner only, never changed, validated) | `npm run test:rules` in `app/` | passed, 24 of 24 | 2026-12-15 |
| INC-9 part 2: e2e import reads settings (point at first read, none again within the month, one at once on a new weight), unreadable file, WORKOUTS folder itself (with and without new workouts), profile card, age and two-watches reminders, switches, Progress weight card and period, reset deletes the weight tracking, Hebrew | `npm run test:e2e` in `app/` | passed: full suite 124, 14 skipped by design (PC-only, phone-only, real watch data) | 2026-12-15 |
| INC-9 part 2: typecheck, lint, build; screens by eye, Hebrew dark phone and English light PC | as above; Playwright screenshots | passed (fixed on the way: the weight change said with a sign, now in words, "Down 2 kg"; the export's description named three files) | 2026-12-15 |
| INC-10: Bluetooth import (simulated watch answering as the owner's did; read requests only), USB completing a summary, rules for `summaryOnly` and `bleWatches` | `npm run test:rules`, `npm run test:e2e`, `npx vitest run` in `app/` | passed: rules 27, e2e 130 (18 skipped by design), unit 149 | 2026-12-16 |
| INC-10 rules on the real project; `b92af05` at preview channel `bluetooth` | `firebase deploy --only firestore:rules --project wasserlaps` and `firebase hosting:channel:deploy bluetooth --expires 7d` (owner's go-ahead); signed-out REST read of a user document and write of `bleWatches`; curl | deployed; both 403; the channel serves the build byte for byte (`index.html`, scripts, manifest, `sw.js`; deep address `/import` 200; `http://` 301); permanent site still 404 | 2026-12-16 |
| INC-8: unit, rules, real import; screens by eye with the owner's real workouts, Hebrew and English, PC and phone | `npm run test`, `test:rules`, `test:e2e:real`; Playwright screenshots | passed: 95 of 95, 16 of 16, real import passed | 2026-12-14 |
| INC-7: typecheck, lint, build, rules; screen by eye with the owner's 15 real workouts, Hebrew and English, PC and phone | as above; Playwright screenshots | passed; rules 14 of 14 (fixed on the way: in Hebrew the axis moved to the right and the edge dates no longer overlap) | 2026-12-14 |
| Owner sign-in on the real project (TASK-027) | owner ran `node scripts/smoke-real.mjs` in `app/` | passed: signed in, own data read, other user's data denied | 2026-12-13 |

## Blockers and pending decisions

- Decided: progress over time is part of version 1 (CR-003), built as INC-7 (done).
- Decided 2026-12-15: CR-005 (profile, weight tracking from the watch, in-app reminders),
  built after the stage 5 gate and before Bluetooth import; first `WCONFIG.BIN` is decoded
  (TASK-041).
- Known, accepted for now: `npm audit` reports issues in build-time packages (glob and
  minimatch inside the PWA plugin's workbox-build) and in `@grpc/grpc-js`, which the
  Firebase SDK uses only under Node.js, not in the browser bundle. Re-checked at each
  increment; fixed when upstream releases allow.

## Key files

- `PROJECT_SPEC.md` — what we build (requirements, acceptance criteria)
- `NEXT_STEPS.md` — tasks and their state
- `docs/DESIGN.md` — architecture, data model, security, screens, tests
- `docs/brand/` — palette, icon, preview page
- `docs/DECISIONS.md` — decisions and approvals
- `docs/FORMAT.md` — watch file format
- `docs/research/old-app-video.md` — the old app's screens
- `tools/swimwatch.py` — reference decoder, CSV export, `--json` golden reference
- `app/` — the web app; `firebase.json`, `firestore.rules` at the root
- `docs/setup/firebase.md` — Firebase setup guide for the owner (Hebrew)
- `docs/qa/TEST_PLAN.md` — test plan, environments, coverage by AC, stage 5 session and cases
- `docs/qa/RESULTS.md` — manual and real-project results per run
