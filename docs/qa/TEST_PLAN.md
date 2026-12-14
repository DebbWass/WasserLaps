# WasserLaps test plan (version 1)

Status: stage 5 plan, 2026-12-14 (ADR-023); stage 3 baseline 2026-12-08. Implements
`docs/DESIGN.md` §10. Results are recorded per run in `docs/qa/RESULTS.md`, defects in
`docs/qa/BUGS.md` (created with the first defect), and the latest evidence in
`PROJECT_STATUS.md`.

## 1. Scope

Everything in `PROJECT_SPEC.md` version 1: REQ-001..020, NFR-001..008, AC-001..014.
Out of scope: Bluetooth import, `.RAW` decoding (spec §8). Progress over time is in scope (CR-003).

## 2. Environments

| ID | Environment | Used for | Data |
| --- | --- | --- | --- |
| ENV-1 | Owner's PC, Windows 11, local Firebase emulators, Edge (Playwright) | unit, rules and end-to-end tests; daily development | synthetic files; the owner's files only for the golden test |
| ENV-2 | Owner's PC, Edge or Chrome and the built-in browser of the Claude app, owner's Firebase project, app at the stage 5 preview address | import of the real watch folders, sign-in, viewing, rules on the real project | owner's real data, on the QA account |
| ENV-3 | Owner's Android phone, Chrome, owner's Firebase project, app at the stage 5 preview address | viewing, install to the home screen, offline viewing, Hebrew/English, speed on mobile data | owner's real data, on the owner's own account |

The stage 5 preview address is a Firebase Hosting preview channel of `wasserlaps` (HTTPS,
expires after 7 days), published with the owner's go-ahead (ADR-023). It serves the
release candidate: one commit, recorded with every result.

Each result says which environment produced it. Emulator results are not evidence for the
real project, and the real project is not evidence for the phone.

## 3. Automated checks

Run from `app/` unless noted. All must pass before a task or increment is done
(Definition of Done, `NEXT_STEPS.md`).

| Command | What | Needs |
| --- | --- | --- |
| `npm run typecheck` | TypeScript, strict | - |
| `npm run lint` | ESLint | - |
| `npm run test` | Vitest unit tests: palette, translations, preferences, decoder (synthetic files), metrics, golden test, sign-in messages | - |
| `npm run test:rules` | Firestore security rules (AC-007, CR-002 debug copies) on the emulator | Java 21, Firebase CLI |
| `npm run test:e2e` | Playwright on Edge at PC and phone sizes, against the emulators, 4 browsers at a time | Edge, Java 21, Firebase CLI |
| `npm run test:e2e:real` | import of the owner's real watch folders, alone | as above, and `SWIMWATCH_WATCH_DIR` |
| `npm run build` | production build with PWA files | - |
| `python tools/swimwatch.py watchFiles/watchN --check` (repo root) | reference decoder cross-checks | owner's watch files |
| `python tools/swimwatch.py watchFiles/watchN --json output/golden/watchN.json` (repo root) | golden reference for the TypeScript decoder (INC-1) | owner's watch files |

The golden test (`app/src/decoder/decoder.golden.test.ts`) reads the watch folders in
`watchFiles/` and `output/golden/*.json`, or the folders named by `SWIMWATCH_WATCH_DIR` and
`SWIMWATCH_GOLDEN_DIR` (needed in a Git worktree, where those ignored folders are absent).
It is skipped where they do not exist (personal data is never committed).

## 4. Coverage by acceptance criterion

| AC | Automated | Manual (case) | Environment |
| --- | --- | --- | --- |
| AC-001 import counts, no duplicates | e2e with synthetic files and the real folders (INC-3, done) | TC-001 | ENV-1, ENV-2 |
| AC-002 workout of 2019-09-09 values | golden test (INC-1); screen values on the owner's data and e2e (INC-4, done) | TC-002 | ENV-1, ENV-2 |
| AC-003 per-stroke stats add up | golden test + metric tests (INC-1); per tab on all 15 workouts (INC-4, done: distance, lengths and calories exactly; swim time per stroke is the watch's own split, within 1%) | TC-003 | ENV-1, ENV-2 |
| AC-004 medley order in the chart | unit test on the owner's workout + e2e synthetic and after the real import (INC-5, done) | TC-004 | ENV-1, ENV-2 |
| AC-005 yards, survives sign-in | unit + e2e: list, workout, set chart and list, CSV export; survives sign-in (INC-2, INC-4, INC-6, done) | TC-005 | ENV-1, ENV-3 |
| AC-006 language follows the device, switch | unit + e2e smoke (stage 3, done for the shell) | TC-006 | ENV-1, ENV-3 |
| AC-007 another user sees nothing | rules tests (stage 3, done) | TC-007 | ENV-1, ENV-2 |
| AC-008 PC import visible on the phone | - (needs two real devices; offline on the phone covered by e2e, INC-6) | TC-008 | ENV-2, ENV-3 |
| AC-009 damaged files; workout 9 rebuilt | synthetic decoder tests + golden (INC-1), e2e damaged file (INC-3, done) | TC-009 | ENV-1, ENV-2 |
| AC-010 dark by default, light switch, contrast | unit (palette) + e2e smoke (stage 3, done for the shell) | TC-010 | ENV-1, ENV-3 |
| AC-011 debug copies deleted after 3 months | rules tests + e2e (INC-3, done) | TC-019 (copies exist on the real project) | ENV-1, ENV-2 |
| AC-012 forgot password, reset, sign in | e2e on the emulator (INC-2, done) | TC-018 | ENV-1, ENV-2 |
| AC-013 progress points equal each workout's own values; volume adds up | unit tests on the owner's 15 workouts + e2e (INC-7, done) | TC-013 | ENV-1, ENV-3 |
| AC-014 reset data deletes all workout data and nothing else; stopped, it carries on | e2e: typed word, cancel, export link, stopped and continued, offline, nothing to delete, Hebrew (INC-8, done) | TC-020 | ENV-1, ENV-2 |
| NFR-004 import under 10 s, list under 3 s | - | TC-011 | ENV-2, ENV-3 |
| NFR-006 keyboard, touch targets | e2e checks per screen | TC-012 | ENV-1, ENV-3 |
| REQ-014 install to the Android home screen | e2e with a simulated browser offer (INC-6, done) | TC-016 | ENV-1, ENV-3 |
| REQ-015 CSV export | unit tests on the owner's data + e2e ZIP contents (INC-6, done) | TC-015 | ENV-1, ENV-2 |
| REQ-016 delete with confirmation; not imported again | e2e (INC-6, done) | TC-014 | ENV-1, ENV-2 |
| Offline viewing of every workout (ADR-022) | e2e (INC-6, done) | TC-017 | ENV-1, ENV-3 |
| NFR-002 HTTPS only | - | checked by Claude on the preview address (§5, part B) | ENV-2 |

## 5. Stage 5 session (ADR-023)

Who does what. Claude never receives a password; every sign-in is the owner's. The QA
account is used for everything on the PC, so the owner's own account is untouched; the
owner's own account is used on the phone.

**Start (owner, about 10 minutes)**

| Step | What |
| --- | --- |
| S1 | Firebase Console › Authentication › Add user: a QA account, with an email address the owner can receive (needed by TC-018). Note the QA account's UID and the owner's own UID from the user list |
| S2 | Open the preview address in the built-in browser of the Claude app and sign in with the QA account |
| S3 | Open the preview address in Edge or Chrome on the PC and sign in with the QA account |
| S4 | Open the preview address in Chrome on the phone and sign in with the owner's own account |

**Part A, the owner on the PC (QA account):** TC-001, TC-009, TC-011 (import time),
TC-019, TC-007, TC-015, TC-018. Last, TC-020 (reset data and import again).

**Part B, Claude in the built-in browser (QA account), with screenshots:** TC-002, TC-003,
TC-004, TC-005, TC-010, TC-012, TC-013, TC-014 (the owner chooses the folder for its
re-import). Also: every automated check of §3 on the release candidate's commit; HTTPS and
the PWA files (manifest, service worker, icons) at the preview address; `http://` is
redirected to `https://`.

**Part C, the owner on the phone and the PC (own account):** TC-008, TC-006, TC-016,
TC-017, TC-011 (list on mobile data).

**End**

| Step | What |
| --- | --- |
| E1 | Sign out in the built-in browser, in the PC browser and on the phone (this also deletes each device's copy of the workouts) |
| E2 | Delete the QA account's data: Settings › Reset data on the QA account (CR-004), by the owner. Its user document with the settings stays; Claude deletes it with `firebase firestore:delete users/<QA UID> --project wasserlaps` after the owner's yes at that moment |
| E3 | Firebase Console › Authentication: the owner deletes the QA account |
| E4 | Remove the preview channel if it is not needed until it expires: Claude runs `firebase hosting:channel:delete <channel> --project wasserlaps` after the owner's yes |

## 6. Manual test cases

Each case: requirement, environment, account, who, steps, expected. Watch folders are
`D:\AI_Agents\SwimWatch\watchFiles\watch1` and `watch2`. Values are those the app shows in
metres unless the case says yards. Record each result in `docs/qa/RESULTS.md`.

### TC-001 Import counts, no duplicates
AC-001 · REQ-001..003 · ENV-2 · QA account (empty) · owner
1. Import › choose `watch2`. Expected: 6 new workouts; nothing failed.
2. Import › choose `watch1`. Expected: 9 new; one warning (TC-009).
3. Import › choose `watch2` again. Expected: no new workouts; 6 already imported.
4. Workouts. Expected: 15 workouts, newest first, by month.

### TC-002 The workout of 9 September 2019
AC-002 · REQ-004..006 · ENV-2 · QA account · Claude
1. Open the workout of 09/09/2019 06:55. Expected: 1,240 m, 62 lengths, 17 sets, 298 kcal,
   total 36:21, rest 13:30.
2. Previous and next workout. Expected: they move to the neighbouring workouts by date.

### TC-003 Stroke tabs add up
AC-003 · REQ-007 · ENV-2 · QA account · Claude
1. For 09/09/2019, 15/10/2019 and 02/06/2020, open every enabled stroke tab.
   Expected: distances, lengths and calories add up to the All tab exactly; swim times
   within 1%. Tabs for strokes not swum are disabled.

### TC-004 Medley order in the chart
AC-004 · REQ-008, REQ-009 · ENV-2 · QA account · Claude
1. Open 15/10/2019 16:37, axis distance. Expected: sets 11 to 16 each show butterfly,
   backstroke, breaststroke, freestyle from left to right, in Hebrew and in English.
2. Open set 11. Expected: its 4 lengths in the same order.

### TC-005 Yards
AC-005 · REQ-010 · ENV-2 · QA account · Claude
1. Settings › units › yards. Open 15/10/2019. Expected: 1,728 yd, pace 1:46 per 100 yd,
   pool 21.9 yd, distance per stroke 2.88 yd; the set chart and list in yards.
2. Sign out and in again (the owner signs in). Expected: still yards.
3. Back to metres.

### TC-006 Language follows the phone
AC-006 · REQ-011 · ENV-3 · own account · owner
1. Phone in Hebrew; open the app. Expected: Hebrew, right to left; charts left to right.
2. Settings › English, then Hebrew. Expected: each switch changes every screen at once.

### TC-007 Another account sees nothing
AC-007 · REQ-012, NFR-002 · ENV-2 · QA account · owner
1. In `app/`: `node scripts/smoke-real.mjs <owner's UID>`; sign in with the QA account.
   Expected: PASS for its own data, PASS for "another user's data is denied" and
   "another user's workouts are denied"; "All checks passed".

### TC-008 Imported on the PC, seen on the phone
AC-008 · REQ-013, REQ-014 · ENV-2, ENV-3 · own account · owner
1. On the PC, sign in with the owner's own account and import both folders. If they were
   imported before, delete one workout instead and import it back with "Import it anyway".
2. On the phone, refresh. Expected: the workout appears without signing in again.
3. Delete a workout on the PC; refresh on the phone. Expected: it is gone. Then import it
   back as in step 1.
4. On the PC, sign out and sign in again with the QA account.

### TC-009 Damaged and rebuilt
AC-009 · REQ-003 · ENV-2 · QA account · owner (during TC-001)
1. After importing `watch1`. Expected: the report warns about the workout of 02/06/2020
   19:10; its screen says its sets were rebuilt from the lengths; 29 sets, 1,960 m.

### TC-010 Theme
AC-010 · REQ-017 · ENV-2, ENV-3 · QA account · Claude, then owner on the phone
1. A new browser profile or after sign-out (the device's copy is gone). Expected: dark.
2. Settings › light. Expected: every screen light, charts readable.
3. Sign out and in. Expected: still light. Back to dark.

### TC-011 Speed
NFR-004 · ENV-2, ENV-3 · owner
1. Time the import of `watch2` (6 workouts) from choosing the folder to the report.
   Expected: under 10 s.
2. Phone on mobile data (Wi-Fi off), signed out and in again so nothing is on the device;
   time from opening the app to the list. Expected: under 3 s.

### TC-012 Keyboard
NFR-006 · ENV-2 · QA account · Claude
1. Every screen with the keyboard only. Expected: everything reachable in a sensible
   order, focus always visible, the delete confirmation closes with Escape.

### TC-013 Progress
AC-013 · REQ-019 · ENV-2 · QA account · Claude
1. Progress, freestyle, all time; choose the latest point and open its workout.
   Expected: the point's value equals the workout's own screen.
2. Volume per month and per week. Expected: adds up to 29,020 m and 15 workouts.

### TC-014 Delete and import again
REQ-016 · ENV-2 · QA account · Claude, then owner
1. Open 15/10/2019; Delete workout; Cancel. Expected: nothing changes.
2. Delete workout; Delete. Expected: back to the list with "deleted"; 14 workouts.
3. (Owner) Import `watch2` again. Expected: no new workouts; the report lists 15/10/2019
   as deleted earlier, with "Import it anyway".
4. (Owner) Import it anyway. Expected: 15 workouts; 15/10/2019 with its 24 sets.

### TC-015 CSV in Excel
REQ-015 · ENV-2 · QA account · owner
1. Settings › Data. Expected: "15 workouts, 371 sets, 1,451 lengths".
2. Export to CSV; open the ZIP. Expected: `workouts.csv`, `sets.csv`, `lengths.csv`.
3. Open each in Excel. Expected: Hebrew headers readable; 15, 371 and 1,451 rows under
   the header; the 15/10/2019 row: 1580 m, 79 lengths, 24 sets, pace 116.3 s.
4. Yards, export again. Expected: headers say yards; 15/10/2019 shows 1727.9. Back to
   metres.

### TC-016 Install on the phone
REQ-014 · ENV-3 · own account · owner
1. Settings › Install › Install WasserLaps (or Chrome's menu › Install app / Add to home
   screen). Expected: the WasserLaps icon on the home screen.
2. Open it from the icon. Expected: opens without the address bar, signed in; Settings
   says it is installed.

### TC-017 Offline on the phone
ADR-022 · ENV-3 · own account · owner
1. Open the list online and wait 10 s. Airplane mode on.
2. Open the app from the icon. Expected: the list, with the no-connection banner.
3. Open three workouts not opened before. Expected: each with its chart and sets.
4. Expected: Delete and Export are disabled with a "needs a connection" note. Airplane
   mode off: the banner goes.

### TC-018 Forgot password
AC-012 · REQ-012 · ENV-2 · QA account · owner
1. Sign out; Forgot password with an address that has no account. Expected: the same
   answer as for a real one.
2. Forgot password with the QA account's address. Expected: an email arrives; its link
   sets a new password; signing in with it works.

### TC-019 Debug copies on the real project
AC-011, REQ-018 · ENV-2 · QA account · owner
1. Firebase Console › Firestore › `users/<QA UID>/workouts/<any>/debug/wrk`. Expected:
   exists.
2. `users/<QA UID>/imports`. Expected: one document per import, with the `WORKOUTS.SUM`,
   `.REG` and `LOG.TXT` copies; nothing from a `.RAW` file anywhere.

### TC-020 Reset data
AC-014 · REQ-020 · ENV-2 · QA account · owner (after the other PC cases)
1. Settings › Reset data. Expected: the counts (15 workouts, 371 sets, 1,451 lengths).
2. Reset data…; type a wrong word. Expected: "Delete everything" stays off. Cancel.
3. Reset data…; type the word; Delete everything. Expected: progress, then "All data was
   deleted. Settings were kept."; the list is empty; the units, theme and watch names are
   as before.
4. Firebase Console › Firestore › `users/<QA UID>`. Expected: no `workouts`, `imports` or
   `deleted`; the user document with its settings is there.
5. Import `watch2` and `watch1`. Expected: 6 and 9 new workouts, nothing listed as deleted
   earlier. (E2 then resets the QA account again.)

## 7. Defects

Recorded as `BUG-NNN` in `docs/qa/BUGS.md` (created with the first defect): severity,
environment, steps, expected, actual, evidence, state.
