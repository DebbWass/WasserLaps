# Project status

Last update: 2026-12-13

## Where we are

- **Stage:** 4, delivery in increments. Stage 3 approved on 2026-12-13 (ADR-015).
- **Last completed:** stage 3 (TASK-020..029): decoder `--json` reference; app skeleton in
  `app/`; owner-only Firestore rules, deployed to the owner's project `wasserlaps` (Spark
  plan, CR-002); owner's sign-in verified on the real project; setup guide; test plan.
- **In progress:** stage 4. INC-1 done 2026-12-13: decoder in TypeScript
  (`app/src/decoder/`) gives exactly the Python reference's values on all 15 workouts.
  INC-2 done 2026-12-13: sign in, forgot password, sign out, every other screen needs
  sign-in (ADR-016); settings screen with units, saved per user (ADR-017).
  INC-3 done 2026-12-13: import from the watch folder, only new workouts, report, debug
  copies with their 3-month cleanup, watch names in settings (ADR-018).
  TASK-026 done 2026-12-13 (project opened by the owner; D-1 decided as CR-002: free
  Spark plan, no Cloud Storage, 3-month debug copy of the small watch files in Firestore).
- **Next approved action:** INC-4, the workout list and workout screen, starting with
  their wireframes. Open question before INC-4: progress over time in version 1?
  INC-3 Firestore rules deployed to `wasserlaps` on 2026-12-13.

## Stages and gates

| Stage | State |
| --- | --- |
| 1. Discovery and requirements | approved 2026-12-08 (ADR-008) |
| 2. Product and technical design | approved 2026-12-08 (ADR-013) |
| 3. Implementation plan and foundation | approved 2026-12-13 (ADR-015) |
| 4. Delivery in increments | in progress: INC-1 |
| 5. Integrated QA and acceptance | not started |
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
| Owner sign-in on the real project (TASK-027) | owner ran `node scripts/smoke-real.mjs` in `app/` | passed: signed in, own data read, other user's data denied | 2026-12-13 |

## Blockers and pending decisions

- Open question, not decided: progress over time across workouts is deferred to version 2
  in the spec (§8); the owner said she wants to see her improvement. To settle before
  stage 4 planning of the screens.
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
- `docs/qa/TEST_PLAN.md` — test plan, environments, coverage by AC
