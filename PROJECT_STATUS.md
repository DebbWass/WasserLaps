# Project status

Last update: 2026-12-13

## Where we are

- **Stage:** 3, implementation plan and foundation. Stage 2 approved on 2026-12-08 (ADR-013).
- **Last completed:** stage 3 foundation tasks TASK-020..025 and TASK-028: documents
  merged into `main`; decoder `--json` reference; app skeleton in `app/` (shell, Hebrew
  RTL and English, dark theme with a switch, PWA icons); Firebase emulators and owner-only
  security rules with tests; Firebase setup guide; test plan.
- **In progress:** stage 3 gate (TASK-029). TASK-027 done 2026-12-13: connected to the
  owner's Firebase project `wasserlaps`, Firestore rules deployed.
  TASK-026 done 2026-12-13 (project opened by the owner; D-1 decided as CR-002: free
  Spark plan, no Cloud Storage, 3-month debug copy of the small watch files in Firestore).
- **Next approved action:** the stage 3 gate (TASK-029): report the baseline to the owner.

## Stages and gates

| Stage | State |
| --- | --- |
| 1. Discovery and requirements | approved 2026-12-08 (ADR-008) |
| 2. Product and technical design | approved 2026-12-08 (ADR-013) |
| 3. Implementation plan and foundation | in progress: plan approved (ADR-014) |
| 4. Delivery in increments | not started |
| 5. Integrated QA and acceptance | not started |
| 6. Release and handover | not started |
| 7. Maintenance | not started |

## Workspace

- Folder: `D:\AI_Agents\SwimWatch`. Stage 1 and 2 documents merged into `main`; stage 3
  work committed on branch `chore/stage3-foundation` (merged into `main` at the stage 3 gate).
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
