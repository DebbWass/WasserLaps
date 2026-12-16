# Next steps

Backlog by stage. State: **done**, **in progress**, **waiting** (on a decision or approval), **todo**.

## Stage 1: discovery and requirements

| ID | Task | Depends on | Evidence | State |
| --- | --- | --- | --- | --- |
| TASK-001 | Decode the watch files and verify | - | `python tools/swimwatch.py watchFiles/watch2 --check` (6 OK) and `watchFiles/watch1` (8 OK, 1 known glitch) | done |
| TASK-002 | Document the file format | TASK-001 | `docs/FORMAT.md` | done |
| TASK-003 | Map the old app's screens from the walk-through video | - | `docs/research/old-app-video.md` | done |
| TASK-004 | Record decisions ADR-001..007 | - | `docs/DECISIONS.md` | done |
| TASK-005 | Local Git repository, personal data ignored | - | commit `a4259b4` on `main` | done |
| TASK-006 | Write the specification | TASK-003, TASK-004 | `PROJECT_SPEC.md` | done |
| TASK-007 | Owner approves the specification and answers Q1 to Q5 | TASK-006 | ADR-008 | done |

## Stage 2: product and technical design (approved, ADR-013)

| ID | Task | Depends on | State |
| --- | --- | --- | --- |
| TASK-010 | Choose hosting and cloud database provider (options, costs, free-tier limits) | TASK-007 | done (ADR-009: Firebase) |
| TASK-011 | Choose the front-end stack and charting library | TASK-007 | done, approved (ADR-010, `docs/DESIGN.md` §2) |
| TASK-012 | Data model and access rules (one user sees only her rows) | TASK-010 | done, approved (`docs/DESIGN.md` §3, §4) |
| TASK-013 | Plan the in-browser decoder, tested against `tools/swimwatch.py` on the six workouts | TASK-011 | done, approved (`docs/DESIGN.md` §1, §5, §10) |
| TASK-014 | Screen flows and states (empty, loading, error) for import, list, detail, settings, sign-in; Hebrew RTL | TASK-007 | done, approved (`docs/DESIGN.md` §6, §7) |
| TASK-015 | App name, colours, icon (Q1) | TASK-007 | name approved: WasserLaps (ADR-011); owner's logo received; palette (dark and light) and icon derived from it, approved (`docs/brand/`, 35/35 contrast pairs pass); dark theme by default with a switch (ADR-012) |
| TASK-016 | Test strategy and test plan outline | TASK-012..014 | done, approved (`docs/DESIGN.md` §10) |
| TASK-017 | Owner approves the design (stage 2 gate): `docs/DESIGN.md`, ADR-010, CR-001, palette and icon | TASK-011..016 | done (ADR-013) |

## Stage 3: implementation plan and foundation (approved, ADR-015)

Goal: a working, tested, empty app skeleton, locally and on the owner's Firebase project,
so that stage 4 only adds features.

### Layout

```
SwimWatch/
  app/            web app (Vite + React + TypeScript), its tests and Playwright specs
  firebase.json   hosting, emulators;  firestore.rules, firestore.indexes.json (no Cloud Storage, CR-002)
  tools/          Python reference decoder (unchanged role, NFR-008)
  docs/           spec, design, decisions, format, brand, qa/, setup/
```

### Tasks

| ID | Task | Depends on | Evidence when done | State |
| --- | --- | --- | --- | --- |
| TASK-020 | Commit the stage 1 and 2 documents on `docs/stage1-spec` and merge into `main` | TASK-017 | `git log` on `main` | done |
| TASK-021 | `tools/swimwatch.py --json`: full decoded output (summaries, sets, lengths, warnings) as the golden reference | - | `--check` still passes on both watches; JSON written to `output/` (ignored) | done |
| TASK-022 | Scaffold `app/`: Vite + React + TypeScript (strict), React Router, ESLint; npm scripts `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`, `test:rules` | TASK-020 | `npm run build`, `lint`, `typecheck` pass | done |
| TASK-023 | Firebase local setup without a cloud account: `firebase.json` with Auth, Firestore, Storage and Hosting emulators; rules that deny everything except `users/{uid}` for that uid; rules tests | TASK-022 | `npm run test:rules` passes (owner allowed, other user and signed-out denied) | done |
| TASK-024 | App shell: theme variables from `palette.json` (dark default), i18next with Hebrew RTL and English, empty routes for SC-01..SC-07, PWA manifest and icons from `icon.svg` | TASK-022 | Vitest unit test and one Playwright smoke test (opens, switches language and theme) pass against the emulators | done |
| TASK-025 | Firebase setup guide for the owner, `docs/setup/firebase.md`: create the project, enable email sign-in, close sign-up, create her user, get the web config into `app/.env.local`. Re-check free-tier and Cloud Storage plan terms first | - | guide written; terms checked with date | done (`docs/setup/firebase.md`; terms checked 2026-12-08: Storage needs Blaze) |
| TASK-026 | **Owner** follows the guide and opens the Firebase project (Claude never enters passwords or card details). Decision D-1 below | TASK-025 | project id recorded; owner can sign in | done 2026-12-13: project `wasserlaps`; email sign-in on, sign-up and deletion off, owner's user created; Firestore `nam5`, production mode; web config in `app/.env.local` (ignored); D-1 decided (CR-002) |
| TASK-027 | Connect the skeleton to the real project: remove Cloud Storage (`storage.rules`, its emulator and rules tests; CR-002); deploy Firestore rules only (not the app); sign-in smoke test from `npm run dev` | TASK-023, TASK-026 | owner signs in locally; rules deployed; second account denied | done 2026-12-13: Storage removed; Firestore rules deployed to `wasserlaps`; signed-out REST read 403; owner's `node scripts/smoke-real.mjs` passed (signed in, own data read, other user's data denied). Sign-in screen itself comes with INC-2 |
| TASK-028 | QA documents: test plan and environment table in `docs/qa/` (manual cases per AC) | TASK-024 | `docs/qa/` | done (`docs/qa/TEST_PLAN.md`) |
| TASK-029 | Stage 3 gate: report baseline evidence to the owner | TASK-020..028 | approval recorded in `docs/DECISIONS.md` | done (ADR-015, 2026-12-13) |

**Decision D-1 (at TASK-026, owner):** Cloud Storage for Firebase requires the Blaze plan
(checked 2026-12-08: a card on file; no-cost usage remains, "Always Free" storage in US
regions; a budget alert warns but does not stop charges). Options:
(a) Blaze with a $1 budget alert, raw-file backup in the cloud as approved (Q3);
(b) stay on the free Spark plan and keep the raw-file backup on the PC only (ADR-009 fallback).
The guide will show the current terms so the owner can choose.
**Decided 2026-12-13 (CR-002):** stay on Spark, no Cloud Storage; a 3-month debug copy
of the small watch files (`.WRK`, `WORKOUTS.SUM`, `.REG`, `LOG.TXT`) in Firestore.

## Stage 4: delivery in increments (scope as approved in the spec and design)

Each increment is one branch (`feat/inc-N-...`), merged into `main` when its Definition of
Done is met. Screens are shown to the owner as wireframes before they are built
(`docs/DESIGN.md` §6); building waits for her approval of the wireframes.

| Increment | Content | Requirements | Acceptance | State |
| --- | --- | --- | --- | --- |
| INC-1 | Decoder in TypeScript and shared metrics module; golden test against TASK-021 output for all 15 workouts; synthetic broken-file tests | NFR-008, CR-001 | AC-002, AC-003 values; AC-009 decoder part | done 2026-12-13 (`app/src/decoder/`; golden 19/19 on 15 workouts, synthetic 17/17). Per-tab stats move to INC-4 |
| INC-2 | Sign in, forgot password, sign out; settings for language, units and theme saved per user | REQ-011, 012, 017 | AC-006, AC-007, AC-010, AC-012 | done 2026-12-13: sign in, forgot password, sign out (ADR-016); settings screen with units, saved per user (ADR-017). Rules deployed to `wasserlaps` 2026-12-13 |
| INC-3 | Import from the watch folder: decode, check, upload, duplicates, report; two watches; rebuilt sets with warning; debug copy of the small files and its 3-month cleanup (CR-002) | REQ-001..003, 013, 018 | AC-001, AC-009, AC-011 | done 2026-12-13 (ADR-018); the owner's 15 real workouts import completely; rules deployed to `wasserlaps` |
| INC-4 | Workout list and workout detail: stats and stroke tabs | REQ-004..007 | AC-002, AC-003 | done 2026-12-13 (ADR-019; SC-03, SC-05; SWOLF against the owner's own average; e2e 55 of 55) |
| INC-5 | Chart per set with metric and axis pickers; set list and set detail | REQ-008, 009 | AC-004 | done 2026-12-14 (ADR-021; set detail opens in place; e2e 71 of 71) |
| INC-7 | Progress over time (CR-003), built right after INC-4: "Progress" in the navigation; pace per 100, SWOLF, distance per stroke, strokes per length, volume per week or month | REQ-019 | AC-013 | done 2026-12-14 (ADR-020; SC-08; e2e 63 of 63) |
| INC-6 | Yards, CSV export, delete workout, install to the home screen, offline viewing | REQ-010, 014..016 | AC-005, AC-008 | done 2026-12-14 (ADR-022; e2e 86 of 86); rules deployed to `wasserlaps` 2026-12-14 |
| INC-8 | Reset data in Settings (CR-004), before the stage 5 release candidate | REQ-020 | AC-014 | done 2026-12-14 (ADR-024; no rule change) |

## Stage 5: integrated QA and acceptance (plan approved, ADR-023)

Session order, roles and cases: `docs/qa/TEST_PLAN.md` §5, §6. Results: `docs/qa/RESULTS.md`.
Claude never receives a password; every sign-in is the owner's.

**Order (ADR-026, 2026-12-15):** development comes first. What is left here for the owner
(TC-018, BUG-002 retest, E1..E4, the gate) runs at the end of development, on one release
candidate with everything in it.

| ID | Task | Depends on | Evidence when done | State |
| --- | --- | --- | --- | --- |
| TASK-030 | Stage 5 plan | INC-1..7 | ADR-023 | done 2026-12-14 |
| TASK-031 | Detailed manual cases TC-001..TC-020, session order, results record; smoke script can try the owner's uid | TASK-030 | `docs/qa/TEST_PLAN.md` §5, §6; `docs/qa/RESULTS.md` | done 2026-12-14 |
| TASK-032 | Release candidate: every automated check (§3) on one commit | TASK-031 | results in RESULTS.md with the commit | done 2026-12-14 (`c5c684b`, with INC-8) |
| TASK-033 | Publish the release candidate at a Firebase Hosting preview channel (7 days); HTTPS and PWA files checked | TASK-032, owner's go-ahead | preview address and commit in RESULTS.md | done 2026-12-14; `461f3ed` published 2026-12-15 (expires 2026-12-22 08:15) |
| TASK-034 | Start steps S1..S4 (owner): QA account, sign-ins on the built-in browser, PC browser and phone | TASK-033 | RESULTS.md | done 2026-12-14 (S1..S4 passed) |
| TASK-035 | Part A, owner on the PC (QA account) | TASK-034 | RESULTS.md | in progress: TC-001, 007, 009, 011 step 1, 015 (contents), 020 passed; TC-019 failed (BUG-002, fixed); TC-018 not run |
| TASK-036 | Part B, Claude in the built-in browser (QA account), screenshots | TASK-034 | RESULTS.md | done 2026-12-14: TC-002..005, 010, 013, 014 passed; TC-012 failed (BUG-001, fixed); HTTPS and PWA checked |
| TASK-037 | Part C, owner on the phone and PC (own account) | TASK-034 | RESULTS.md | done 2026-12-15: BUG-003 found and fixed; TC-006, 008, 010 phone, 011 step 2, 016, 017 passed (owner's report) |
| TASK-038 | Defects fixed and retested (`docs/qa/BUGS.md`) | TASK-035..037 | BUGS.md, RESULTS.md | in progress: BUG-001..003 fixed in `461f3ed`; BUG-001 and BUG-003 retested and passed; BUG-002 fix checked by e2e only, its retest on the PC (choose the `WORKOUTS` folder itself: the report says LOG.TXT was not kept) still to run |
| TASK-039 | End steps E1..E4: sign out everywhere; QA account reset in the app, its user document and the account deleted; preview channel removed or expired (each deletion after the owner's yes) | TASK-035..038 | RESULTS.md | todo |
| TASK-040 | Stage 5 gate: coverage, results, defects, deferrals; owner's acceptance | TASK-039 | ADR in `docs/DECISIONS.md` | todo |

Then stage 6 (the permanent site on Firebase Hosting: needs the owner's separate
go-ahead).

## Profile, weight and reminders (CR-005)

Approved 2026-12-15 (`docs/DECISIONS.md` CR-005, `PROJECT_SPEC.md` §10). Before Bluetooth.
Built now, before the stage 5 gate (ADR-026): the owner's manual tests come at the end.

| ID | Task | Depends on | Evidence when done | State |
| --- | --- | --- | --- | --- |
| TASK-041 | Decode `WCONFIG.BIN`: fields and weight unit in `docs/FORMAT.md`, tested in the decoder | - | `docs/FORMAT.md`; unit tests | done 2026-12-15 on branch `feat/inc-9-part2`: read from the old app's settings parser (local Android SDK `dexdump`, no download) and checked on both watches' files; no experiment with the watch needed. `readConfig` in `app/src/decoder/config.ts` |
| TASK-042 | Wireframes: profile, weight chart on Progress, reminders, the import report's note; acceptance criteria | TASK-041 | owner's approval (ADR) | done 2026-12-15: part 1 (ADR-025), part 2 (ADR-027) |
| INC-9 part 1 | Profile (name, photo or avatar, birth date, age), birthday and monthly weight reminders, their switches (REQ-022, REQ-024 in part); branch `feat/inc-9-profile` | ADR-025 | Definition of Done | done 2026-12-15, merged into `main` (`f352fae`) at the owner's request; rules deployed to `wasserlaps` and `38c987b` published at its own preview channel `profile` (https://wasserlaps--profile-tuvx6nf8.web.app, expires 2026-12-22 21:17) with the owner's go-ahead, 2026-12-15; the stage 5 channel `qa` is unchanged |
| INC-9 part 2 | The watch's values at import, weight tracking and chart, age and two-watch reminders (REQ-021, REQ-023, REQ-024 rest); branch `feat/inc-9-part2` | ADR-027 | Definition of Done | done 2026-12-15, merged into `main` (`b2bbeb6`) at the owner's request; rules not deployed (needs the owner's go-ahead, with the final release candidate); the owner's manual check comes at the end (ADR-026) |

## Bluetooth import on the phone (ADR-028)

| ID | Task | Depends on | Evidence when done | State |
| --- | --- | --- | --- | --- |
| TASK-043 | Read-only Bluetooth probe: page on branch `spike/bt-probe`, tested against a fake watch | - | tests pass; owner's go-ahead to publish | done 2026-12-16 (`9b23e10`): 4 e2e tests pass (PC, phone); published at the owner's go-ahead on preview channel `bt-probe` (https://wasserlaps--bt-probe-fhfs8gft.web.app/bt-probe.html, expires 2026-12-23 10:25); served page identical to the build; rules and the live site untouched |
| TASK-044 | Owner runs the probe on the phone and pastes the result | TASK-043 | the log in the chat | done 2026-12-16: second watch, 6 workouts, every request answered; the log is kept outside Git |
| TASK-045 | Decode the replies (summary, date, strokes) against the same workouts' USB files; layout in `docs/FORMAT.md` | TASK-044 | unit tests on synthetic replies | done 2026-12-16 on branch `feat/inc-10-bluetooth`: `app/src/decoder/ble.ts`; 8 synthetic tests, and the owner's log matches the files on all 4 workouts read (times and strokes per length are whole numbers over Bluetooth) |
| TASK-046 | Wireframe: Bluetooth import screen, summary marker, merge with USB imports | TASK-045 | owner's approval (ADR) | done 2026-12-16: approved by the owner (ADR-029) |
| INC-10 | Bluetooth import on the phone | TASK-046 | Definition of Done | built 2026-12-16 on branch `feat/inc-10-bluetooth`, merged into `main` 2026-12-16 at the owner's go-ahead (`16df20c`): typecheck, lint, 149 unit tests, 27 rules tests, 130 e2e tests (18 skipped) and the build pass; the e2e tests use a simulated watch answering as the owner's did. Rules deployed and preview channel `bluetooth` published 2026-12-16 at the owner's go-ahead (https://wasserlaps--bluetooth-3ioswyew.web.app, expires 2026-12-23 11:20); the owner's run with the real watch is a manual test at the end (ADR-026) |

## Definition of Done (every task and increment)

- The behaviour works through the app's normal screens and meets its acceptance criteria.
- `npm run lint`, `typecheck`, `test`, `test:rules` and `test:e2e` pass; the golden test
  passes where `watchFiles/` exists. Each check is reported as passed, failed, blocked or
  not run, and whether it ran on the emulators, the real project or a real phone.
- Both languages and both themes checked on every new screen.
- No secrets or personal watch data in Git; diff reviewed.
- `NEXT_STEPS.md`, `PROJECT_STATUS.md` and affected docs updated; work committed.

## Test environments

| Environment | Used for | Data |
| --- | --- | --- |
| Local, Firebase emulators (Windows, Chrome and Edge) | unit, rules and end-to-end tests; daily work | synthetic files; owner's files only for the golden test |
| Owner's Firebase project | sign-in, rules, import of the real folders | owner's real data |
| Owner's Android phone (Chrome) | viewing, install to home screen, offline | owner's real data |

## Git

Work goes on a branch per task group or increment and is committed at each checkpoint;
`main` receives merges at gates. No remote until the owner creates the GitHub repository
(ADR-006); nothing is pushed or published without her go-ahead.

## Deferred

- ~~Bluetooth import from the phone (ADR-005)~~: started 2026-12-16 (ADR-028).
- Progress over time across workouts.
- `.RAW` motion-sensor decoding; confirming event field 28 (stroke rate).
- GitHub remote repository (owner will create it; ADR-006).
