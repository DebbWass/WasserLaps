# WasserLaps test plan (version 1)

Status: stage 3 baseline, 2026-12-08. Implements `docs/DESIGN.md` §10. Results are recorded
per run in `docs/qa/RESULTS.md` (created at the first manual run) and the latest evidence in
`PROJECT_STATUS.md`.

## 1. Scope

Everything in `PROJECT_SPEC.md` version 1: REQ-001..017, NFR-001..008, AC-001..010.
Out of scope: Bluetooth import, `.RAW` decoding (spec §8). Progress over time is in scope (CR-003).

## 2. Environments

| ID | Environment | Used for | Data |
| --- | --- | --- | --- |
| ENV-1 | Owner's PC, Windows 11, local Firebase emulators, Edge (Playwright) | unit, rules and end-to-end tests; daily development | synthetic files; the owner's files only for the golden test |
| ENV-2 | Owner's PC, Edge and Chrome, owner's Firebase project | import of the real watch folders, sign-in, rules on the real project | owner's real data |
| ENV-3 | Owner's Android phone, Chrome, owner's Firebase project | viewing, install to the home screen, offline viewing, Hebrew/English | owner's real data |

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
| AC-011 debug copies deleted after 3 months | rules tests + e2e (INC-3, done) | - | ENV-1 |
| AC-013 progress points equal each workout's own values; volume adds up | unit tests on the owner's 15 workouts + e2e (INC-7, done) | TC-013 | ENV-1, ENV-3 |
| NFR-004 import under 10 s, list under 3 s | - | TC-011 | ENV-2, ENV-3 |
| NFR-006 keyboard, touch targets | e2e checks per screen | TC-012 | ENV-1, ENV-3 |

## 5. Manual test cases

Written in full when the feature exists; listed now so coverage is visible.

| Case | Steps (short) | Expected |
| --- | --- | --- |
| TC-001 | Import `watchFiles/watch2`, then `watch1`, then `watch2` again | +6, +9, then 0 new and 6 "already imported" |
| TC-002 | Open the workout of 2019-09-09 06:55 | 1240 m, 62 lengths, 17 sets, 298 kcal, total 36:21, rest 13:30 |
| TC-003 | For three workouts, compare each stroke tab with the All tab | distances and times add up |
| TC-004 | Open the workout of 2019-10-15, chart by distance; open set 11 | six medley sets (11 to 16) coloured fly, back, breast, free from left to right, in Hebrew too; set 11's lengths in the same order |
| TC-005 | Switch to yards, sign out and in, open a workout | all distances, paces and distance per stroke in yards |
| TC-006 | Phone in Hebrew, open the app; switch to English and back | Hebrew RTL at start; both switches work |
| TC-007 | Sign in with a second test account on the real project | no workouts visible; direct reads refused |
| TC-008 | Import on the PC, refresh on the phone | the new workouts appear |
| TC-009 | Import `watch1` | 9 workouts; workout 9 with a warning and 29 rebuilt sets |
| TC-010 | First open on a new device; switch to light; sign out and in | dark first; light everywhere; choice kept |
| TC-011 | Time the import of `watch2`; time the list on the phone on mobile data | under 10 s; under 3 s |
| TC-012 | Use every screen with the keyboard only on the PC | everything reachable, focus visible |
| TC-013 | Open Progress, freestyle, all; choose the latest point and open its workout; switch volume to weeks | the point's value is the workout's value on its own screen; month bars add up to 29,020 m and 15 workouts |

## 6. Defects

Recorded as `BUG-NNN` in `docs/qa/BUGS.md` (created with the first defect): severity,
environment, steps, expected, actual, evidence, state.
