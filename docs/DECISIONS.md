# Decisions

Each entry: context, options, decision, consequences, approval. Newest last.
Status values: **approved** (by the product owner), **proposed**, **superseded**.

---

## ADR-001: Read the watch's own files; do not decompile the old app

- **Date:** 2026-12-08 · **Status:** approved (product owner asked to decode the files; approach accepted)
- **Context:** The company's servers are gone and the old app no longer works. The watch
  files are scrambled. The old app's installer (APK) is available.
- **Options:** (a) work out the format from the files alone; (b) decompile the app.
- **Decision:** (a). The scrambling turned out to be a fixed 18-byte XOR key, found from
  the files. The APK was not opened.
- **Consequences:** Clean interoperability work on the owner's own data. Some fields stay
  unnamed until confirmed (see `docs/FORMAT.md`). The APK and the owner's data files are
  kept out of the repository.

## ADR-002: Web app with a managed cloud backend

- **Date:** 2026-12-08 · **Status:** approved
- **Context:** The owner wants to see her data at any time from any device (Windows PC and
  Android phone). Data leaves the watch over USB to the PC.
- **Options:** (a) web app + managed cloud database with login; (b) web app storing a file
  in the owner's Google Drive / OneDrive; (c) own self-hosted server.
- **Decision:** (a). Lowest maintenance, free tier, login protects the data, works on
  every device; installable on the phone as a web app.
- **Consequences:** Needs two free accounts the owner opens herself (hosting and cloud
  database). Import and sync need an internet connection. The provider choice is made at
  the design gate (stage 2).

## ADR-003: Hebrew and English, following the device language

- **Date:** 2026-12-08 · **Status:** approved
- **Decision:** UI in Hebrew and English. Default = device/browser language (Hebrew if it
  is Hebrew, otherwise English); the user can switch. Hebrew is right-to-left.

## ADR-004: Metres by default

- **Date:** 2026-12-08 · **Status:** approved
- **Decision:** Metres are the default unit; yards available as a setting.

## ADR-005: Bluetooth import deferred to the next version

- **Date:** 2026-12-08 · **Status:** approved
- **Context:** The old Android app synced over Bluetooth. Nothing is known about the
  watch's Bluetooth protocol; working it out is a separate, large piece of work.
- **Decision:** Version 1 imports over USB on the PC only; the phone is for viewing.
  Bluetooth import is planned for the next version.

## ADR-006: Local Git now, GitHub later

- **Date:** 2026-12-08 · **Status:** approved
- **Decision:** Local repository on branch `main`. The owner will create a GitHub
  repository later. Personal data (`watchFiles/`, `output/`) and the APK are ignored.

## ADR-007: English for code and technical documents

- **Date:** 2026-12-08 · **Status:** approved (recommended; not objected to)
- **Decision:** Code, identifiers and technical Markdown in English. Conversation with the
  product owner in Hebrew. Product UI in Hebrew and English (ADR-003).

## ADR-008: Stage 1 approved; answers to Q1 to Q5

- **Date:** 2026-12-08 · **Status:** approved (owner: "מאשרת", approving the specification
  and the recommended answers)
- **Scope approved:** `PROJECT_SPEC.md` (REQ-001..016, NFR-001..008, AC-001..009).
- **Decisions:**
  - Q1: the app name is chosen at stage 2 with the design; a working name until then.
  - Q2: version 1 has one user, the owner. Sign-up is closed.
  - Q3: a private copy of the raw watch files is kept in the cloud (about 17 MB today).
  - Q4: workouts can be deleted, with confirmation (REQ-016).
  - Q5: the watch's stroke rate (event field 28) is stored but not shown until confirmed.
- **Consequences:** stage 2 (design) may start. NFR-001 now reads: decoded data and a
  private copy of the raw files leave the PC; nothing else.

## ADR-009: Hosting and cloud database provider

- **Date:** 2026-12-08 · **Status:** approved (owner: "כן" to option B)
- **Context:** ADR-002 picked a web app with a managed backend. Needs: email + password
  sign-in with reset and closed sign-up (REQ-012, Q2); per-user access enforced by the
  backend (NFR-002, AC-007); a small database; private file storage for the raw watch files
  (about 17 MB, Q3); static hosting; $0 per month (NFR-003). Free-tier terms checked on
  2026-12-08 and must be re-checked at setup.
- **Options:**

  | | A. Supabase + static host | B. Firebase (one Google account) | C. Cloudflare (Pages, Workers, D1, R2, Access) |
  | --- | --- | --- | --- |
  | Sign-in | email + password, reset, sign-up can be closed | email + password, reset, sign-up can be closed | Cloudflare Access: one-time code by email, no password |
  | Per-user access | row-level security in Postgres | security rules | our own code in a Worker |
  | Database | Postgres, 500 MB | Firestore, 1 GiB, 50k reads / 20k writes per day | D1 (SQLite), 500 MB |
  | Raw file storage | 1 GB | Cloud Storage; may need the Blaze plan (card on file, still $0 at this size): verify at setup | R2 |
  | Hosting | separate account (Cloudflare Pages / Netlify) | included | included |
  | Free-tier catch | project **paused after a week of low activity**; restore by hand or a scheduled keep-alive | Storage plan requirement above | more code to write and maintain; no password sign-in |
  | Accounts to open | 2 | 1 | 1 |

- **Recommendation:** B. No pausing, one account, sign-in and access rules built in, free
  quotas far above one swimmer's needs. Fallback if Cloud Storage needs a card and the owner
  does not want one: keep the raw-file backup (Q3) on the PC for now.
- **Decision:** B, Firebase: Authentication, Cloud Firestore, Cloud Storage, Hosting, in one Google account opened by the owner.

## ADR-010: Front-end stack

- **Date:** 2026-12-08 · **Status:** approved at the stage 2 gate (ADR-013)
- **Decision:** TypeScript, React + Vite, installable web app (PWA), Chart.js,
  i18next, plain CSS with logical properties; Vitest, Playwright and the Firebase Local
  Emulator Suite for tests. Details and alternatives: `docs/DESIGN.md` section 2.

## CR-001: Two watches; tolerant import

- **Date:** 2026-12-08 · **Status:** approved at the stage 2 gate (ADR-013)
- **Request:** the owner added a second watch's data (9 workouts) to `watchFiles/`.
- **Findings:** format confirmed on the second watch; one workout has a truncated summary
  and inconsistent set records (`docs/FORMAT.md`, last section).
- **Change:** (1) one list for workouts of several watches, kept apart by device id;
  (2) import splits checks into critical (reject the workout) and set checks (import with
  a warning, rebuild sets from lengths).
- **Affected:** REQ-001..003, REQ-009, AC-001, AC-009, NFR-008 (reference values),
  `docs/DESIGN.md` §5, decoder tests (golden test now covers both watches).

## ADR-011: App name and chart direction

- **Date:** 2026-12-08 · **Status:** approved (owner: "WasserLaps זה השם", "כיוון גרפים משמאל לימין")
- **Decision:** the app is called **WasserLaps** (Q1). Charts run left to right in both
  languages (`docs/DESIGN.md` §7).
- **Consequences:** palette and icon are designed for the name (TASK-015). The name is for
  personal use; if the app is ever published, run a trademark and store-name check first.

## ADR-012: Dark theme by default, with a switch (Q6)

- **Date:** 2026-12-08 · **Status:** approved (owner: "כהה עם מתג")
- **Decision:** the app opens in the dark theme (navy, like the logo). Settings has a
  switch to the light theme; the choice is saved per user.
- **Consequences:** new requirement REQ-017 and acceptance criterion AC-010 in
  `PROJECT_SPEC.md`; both palettes in `docs/brand/palette.json` are used; every screen is
  checked in both themes during QA.

## ADR-013: Stage 2 approved

- **Date:** 2026-12-08 · **Status:** approved (owner: "מאשרת שלב 2")
- **Scope approved:** `docs/DESIGN.md` (architecture, data model, security, import flow,
  screens, language and direction, accessibility, look, test strategy); ADR-010 (front-end
  stack); CR-001 (two watches, tolerant import); palette and icon derived from the owner's
  logo (`docs/brand/palette.json`, `docs/brand/icon.svg`).
- **Consequences:** stage 3 may start: implementation plan and foundation
  (`NEXT_STEPS.md`). The plan itself needs the owner's approval before scaffolding.

## ADR-014: Stage 3 plan approved

- **Date:** 2026-12-08 · **Status:** approved (owner: "מאשרת")
- **Scope approved:** the stage 3 plan and stage 4 increments in `NEXT_STEPS.md`
  (TASK-020..029, INC-1..6, Definition of Done, test environments), including local Git
  commits and merges at checkpoints. Nothing is pushed or published without a separate
  go-ahead; screens are built only after the owner approves their wireframes.

## CR-002: Free plan; debug copy of the small watch files, kept 3 months (D-1)

- **Date:** 2026-12-13 · **Status:** approved (owner: "כן, זה הכיוון")
- **Context:** decision D-1 (TASK-026). Cloud Storage needs the Blaze plan and a card.
  The owner's view: past workouts are kept as decoded data and are not re-decoded later
  ("מה שהיה היה"); the raw files are useful only for debugging, mainly at the start.
  Sizes for the 15 workouts: `.WRK` 320 KB in all (largest 36 KB); `WORKOUTS.SUM`,
  `.REG`, `LOG.TXT` under 80 KB; `.RAW` 47 MB, which the decoder does not read.
- **Options:** (a) Blaze with a budget alert, all raw files in Cloud Storage (Q3 as
  approved); (b) Spark, no raw files kept; (c) Spark, a debug copy of the small files only,
  in Firestore, deleted 3 months after import.
- **Decision:** (c). The project stays on the free Spark plan; no card; Cloud Storage is
  not used. At import, the app keeps a copy of each new workout's `.WRK`, and per import
  the watch's `WORKOUTS.SUM`, `.REG` and `LOG.TXT`, as bytes in Firestore. `.RAW` is not
  kept. Copies are deleted 3 months after their import date (not the file's creation
  date, so old workouts imported now are kept for the first 3 months); the app does the
  cleanup itself when it opens or imports, since scheduled server jobs need Blaze. The
  decoded data is never deleted by the cleanup.
- **Consequences:** supersedes Q3 and the Cloud Storage part of ADR-009; NFR-001 and the
  data model change (`PROJECT_SPEC.md`, `docs/DESIGN.md` §1, §3, §4, §5); new REQ-018 and
  AC-011; `storage.rules` and the Storage emulator leave the project at TASK-027; INC-3
  includes the debug copy and cleanup. Re-decoding old workouts after 3 months is not
  possible, by choice. Moving to Blaze later stays possible.

## ADR-015: Stage 3 approved

- **Date:** 2026-12-13 · **Status:** approved (owner: "מאשרת")
- **Scope approved:** the stage 3 baseline (TASK-020..028): decoder `--json` reference;
  app skeleton (Hebrew RTL and English, dark and light themes, PWA); owner-only Firestore
  rules, deployed to `wasserlaps`; the owner's Firebase project on the Spark plan (CR-002);
  setup guide and test plan; evidence in `PROJECT_STATUS.md`. AC-012 (password reset)
  added.
- **Consequences:** stage 3 is merged into `main`; stage 4 starts with INC-1 (decoder in
  TypeScript, no screens). Each screen waits for the owner's approval of its wireframe;
  sign-in and forgot-password are the first. Open before stage 4 screen planning: whether
  progress over time moves into version 1.

## ADR-016: Sign-in and forgot-password wireframes approved

- **Date:** 2026-12-13 · **Status:** approved (owner: "שפה נייטרלית זה מצויין", "כן, לבנות")
- **Decision:** SC-01 and SC-02 as in the wireframes shown on 2026-12-13: language and
  theme switches above the sign-in form; show-password button; one message for a wrong
  email or password; "forgot password" carries the typed email over; after sending, the
  same "if this address is registered" answer for any address (AC-012), with "send again".
  Texts are gender-neutral in Hebrew (infinitive and impersonal forms, e.g. "אפשר לנסות
  שוב"); this holds for every screen. Both languages, both themes.
- **Consequences:** built in INC-2 (part 1). The rest of INC-2 (settings saved per user,
  units) waits for the settings wireframe.

## ADR-017: Settings screen wireframe approved; settings saved per user

- **Date:** 2026-12-13 · **Status:** approved (owner: "מאשרת, לבנות")
- **Decision:** SC-07 as in the wireframe: language and theme, units (metres by default,
  yards), account (email, sign out); watches (INC-3) and data, import and CSV export
  (INC-3, INC-6) are added with their increments. Changes apply at once, no save button.
  Saved in `users/{uid}.settings`; signed in, the saved choices win and follow changes from
  another device live; a first sign-in keeps what was chosen before it. Two columns on the PC.
- **Consequences:** Firestore rules validate the settings (known keys and values). Fixed on
  the way: the rule for everything under `users/{uid}` (`{document=**}`) also matched the
  user document itself and skipped any check on it; it now covers sub-collections only.
  Sign-out waits up to 10 s for settings still being saved.

## ADR-018: Import screen wireframe approved; how the import behaves

- **Date:** 2026-12-13 · **Status:** approved (owner: "מאשרת, לבנות")
- **Decision:** SC-04 as in the wireframe: start (three steps, folder button), in progress
  (bar "2 of 3", found / already imported / new), report (new, already imported, failed,
  each failed file by name with its reason, warnings for rebuilt sets and unusual pool
  lengths), wrong folder, nothing new. Import is on the PC only (Chrome or Edge, folder
  picker); the phone says so. Only `.WRK`, `.SUM`, `.REG` and `LOG.TXT` are read, never the
  large `.RAW` files. A watch seen for the first time joins Settings › Watches, where it
  can be named.
- **Consequences:** a saved workout is never overwritten; the rules allow only the cleanup's
  change of `debugCopy` to false. Existing workouts are read from the server, never the
  local cache, so an empty cache cannot make every workout look new. Debug copies older
  than 3 calendar months are deleted when the app opens (no paid scheduled jobs, CR-002).
  E2e tests run 4 browsers at a time: with 10 the local Firestore emulator dropped its live
  connections. The test with the owner's real watch folders runs alone
  (`npm run test:e2e:real`).

## CR-003: Progress over time moves into version 1

- **Date:** 2026-12-13 · **Status:** approved (owner: "כן, לגרסה הראשונה")
- **Change:** progress over time (trends across workouts), deferred in spec §8 as a
  candidate for version 2, is part of version 1. The owner wants to see how their
  performance improves.
- **Scope (owner's choices, 2026-12-13):** five measures over time: pace per 100 (swim
  time, without rest), SWOLF, distance per stroke, average strokes per length, and training
  volume (distance and workouts per week or month). Its own "Progress" item in the
  navigation, beside Workouts, Import and Settings. Built as INC-7, right after INC-4 (the
  workout list), before INC-5. Still to agree in its wireframe: the period and stroke
  pickers and how pool lengths are kept apart.
- **Impact:** no new data: the workout summaries saved by INC-3 (date, distance, swim time,
  lengths, strokes, per-stroke totals, pool length) are enough to draw trends.

## ADR-019: Workout list and workout screen wireframes approved; SWOLF against the personal average

- **Date:** 2026-12-13 · **Status:** approved (owner: "אין, מאשרת")
- **Decision:** SC-03 and SC-05 as in the wireframes.
  - **List (SC-03):** newest first, grouped by month; each month header gives its number of
    workouts and total distance. A row: weekday, date and time, distance, lengths, total
    time, calories; it opens the workout. Empty: explains that workouts come from the watch,
    with a button to Import. Offline: a banner, and the workouts already on the device stay.
  - **Workout (SC-05):** header with date and time, the watch (its given name, or its last 4
    characters), sets and lengths, previous / next. Tabs All / Freestyle / Backstroke /
    Breaststroke / Butterfly; a stroke not swum is disabled. All: the ten stats of REQ-006.
    A stroke tab leaves out total time and rest (the watch does not split rest by stroke)
    and shows that stroke's lengths and its share of the workout's distance. A workout whose
    sets were rebuilt says so in its header.
  - **SWOLF indicator (owner's request):** each SWOLF is compared with the owner's own
    average only, never with general tables (SWOLF depends on pool length, stroke and the
    swimmer). The average is of the earlier workouts in the same pool length, for the same
    stroke as the tab; within 3% is "as usual", lower is "better than usual" (green), higher
    "less good than usual" (orange, not red: not an error). With fewer than 3 earlier
    workouts it says there are not yet enough to compare. Lower is better; the card explains
    SWOLF on a tap.
- **Consequences:** built in INC-4. The chart and set list are INC-5; the Progress item in
  the navigation comes with INC-7; delete with INC-6.

## ADR-020: Progress screen wireframe approved

- **Date:** 2026-12-14 · **Status:** approved (owner: "מאשרת את ההמלצות")
- **Decision:** SC-08 Progress as in the wireframe, with the recommendations that settle the
  points CR-003 left open. "Progress" is the second navigation item (Workouts, Progress,
  Import, Settings).
  - **Cards:** one per measure: pace per 100 (swim time, without rest), SWOLF, distance
    per stroke, average strokes per length, and training volume. Distance per stroke and
    strokes per length stay two cards, although in one pool they move together. Each of
    the first four shows the latest workout's value against the average of the workouts
    on its chart, with the ADR-019 verdict: within 3% "as usual", better green, less good
    orange; fewer than 3 earlier workouts on the chart gives no verdict. Each card says
    which way is better (pace, SWOLF and strokes per length: lower; distance per stroke:
    higher).
  - **Charts:** one point per workout, evenly spaced in date order, not on a time scale
    (long breaks would squeeze the points together); a dashed line marks the average.
    Selecting a point shows its date and value and opens the workout.
  - **Period:** 3 months, a year, or everything, counted back from today; everything by
    default. A period with no workouts says so and gives the date of the latest workout.
  - **Stroke:** All, Freestyle, Backstroke, Breaststroke, Butterfly; Freestyle by default.
    A workout joins a stroke's charts only with at least 100 m of that stroke; on All every
    workout joins.
  - **Pool length:** SWOLF and strokes per length depend on it, so the four measures use
    one pool length at a time. The pool picker appears only when workouts exist in more
    than one pool length, and defaults to the one with the most distance. Volume counts
    every pool.
  - **Volume:** bars per month or per week, all strokes, with the period's total distance
    and number of workouts; a bucket without workouts is a thin grey bar. Under
    everything, the bars run from the first workout to the latest one.
- **Consequences:** built in INC-7 with Chart.js (ADR-010). The pickers are kept in the
  address, so going to a workout and back keeps them.

## ADR-021: Set chart and set list wireframe approved (INC-5)

- **Date:** 2026-12-14 · **Status:** approved (owner: "מאשרת, לבנות")
- **Decision:** the chart and set list of SC-05 as in the wireframe, with the five
  recommendations.
  - **Chart (REQ-008):** a bar per set, coloured by stroke, with a dashed line for the
    workout's average: the same value as in the stats above it. Measures as on Progress
    (pace per 100, SWOLF, distance per stroke, strokes per length); pace by default. A
    mixed set is split into its strokes in the order swum, so a medley set shows
    butterfly, backstroke, breaststroke, freestyle (AC-004). Each card says which way is
    better.
  - **Axis:** distance by default (each length gets the same width); time as a switch,
    where the rest shows as gaps between the bars. The y axis starts at zero.
  - **Stroke tab:** the chart shows only that stroke's parts, in their place in the
    workout, and the dashed line is that stroke's average; the list shows only the sets
    with that stroke, each with that stroke's part.
  - **Set list (REQ-009):** per set its number, stroke (a mixed set names its strokes in
    order), lengths, distance, time, the chosen measure and the rest after it. Selecting a
    bar or a row opens the set's lengths in place under its row (time, strokes, SWOLF,
    stroke); SC-06 is not a separate screen. Earlier / later buttons move between sets
    without a mouse.
  - The measure, the axis and the open set are kept in the address; previous / next
    keep the measure and the axis.
- **Consequences:** built in INC-5. The set chart is drawn as SVG, not with Chart.js
  (ADR-010): its bars have different widths (the set's distance or time), which Chart.js
  bars do not offer, and the workout screen stays free of the chart library. Fixed with
  it: the Progress charts ran right to left in Hebrew, against ADR-011; they now run left
  to right in both languages.

## ADR-022: Delete, CSV export, install, offline and yards wireframes approved (INC-6)

- **Date:** 2026-12-14 · **Status:** approved (owner: "מאשרת, לבנות")
- **Decision:** INC-6 as in the wireframes, with the five recommendations.
  - **Delete (REQ-016):** a "Delete workout" button at the foot of the workout screen,
    with a confirmation that names the workout (date, time, distance, sets, lengths) and
    says it cannot be undone. It removes the workout, its sets and lengths and its debug
    copy, then returns to the list with a short message. Needs a connection.
  - **A deleted workout does not come back:** the app remembers each deleted workout
    (`users/{uid}/deleted/{key}`); an import skips it and lists it in the report, with
    "Import it anyway", which imports it and forgets the deletion.
  - **CSV export (REQ-015):** in Settings › Data, with the counts. One ZIP file with three
    CSV files (workouts, sets, lengths), UTF-8 with a byte-order mark so Excel reads
    Hebrew. Column headers in the app's language with the unit in the header; values in
    the chosen units; times in seconds as plain numbers; computed values (pace, SWOLF,
    distance per stroke) from the same code as the screens. Needs a connection.
  - **Install (REQ-014):** Settings › Install, a button shown only when the browser offers
    installation; once installed it says so.
  - **Offline:** after signing in, the sets and lengths of every workout are kept on the
    device as well, so every workout opens without a connection, chart and sets included.
    Import, export and delete wait for a connection.
  - **Sign out** deletes the device's copy of the workouts (privacy on a shared device);
    signing in again loads them from the server.
  - **Yards (REQ-010):** every screen, chart, list and the CSV follow the units setting.
- **Consequences:** a rule for `deleted/{key}` (owner only; fixed keys), so the rules
  are deployed again to the owner's project, with the owner's go-ahead.

## ADR-023: Stage 5 plan approved (integrated QA and acceptance)

- **Date:** 2026-12-14 · **Status:** approved (owner: "מאשרת, לכתוב", after one revision:
  sign-in steps grouped at the start and clean-up at the end)
- **Context:** every requirement is covered by automated tests on the local emulators, but
  nothing has been checked on the real project with the owner's devices: PC import then
  phone (AC-008), install on Android, offline on a real phone, speed on mobile data
  (NFR-004), a real password-reset email (AC-012), the CSV in Excel, delete on the real
  project.
- **Decision:** stage 5 as in `docs/qa/TEST_PLAN.md` §5 and §6, with five points.
  1. **The phone reaches the app at a temporary address**, a Firebase Hosting preview
     channel (HTTPS, expires after 7 days, free on Spark); the permanent site is not
     opened. Publishing it needs the owner's separate go-ahead. The alternative, the PC's
     dev server on the home network, has no HTTPS, so install and offline could not be
     tested.
  2. **The import from zero runs on a QA account** that the owner creates in the Firebase
     Console, so AC-001's counts start from zero and the owner's own account is not
     touched. A deleted workout does not come back on import (ADR-022), so emptying the
     owner's account would not work. PC-to-phone (TC-008) runs on the owner's own account.
     AC-007 is checked with `app/scripts/smoke-real.mjs`, now able to try the owner's uid.
  3. **Order and roles.** First, the owner: creates the QA account and signs in once in the
     built-in browser, in the PC browser and on the phone. Claude never receives the
     password. Then Claude runs the viewing cases on the PC on the real data, with
     screenshots, plus all automated checks on the release candidate, HTTPS and PWA
     checks, records results and fixes defects; the owner chooses watch folders, runs the
     phone cases, Excel and the reset email. Last, the owner signs out everywhere (which
     also deletes the device's copy) and deletes the QA account and its data.
  4. **Manual cases TC-001..TC-013 kept, TC-014..TC-019 added:** delete and re-import,
     CSV in Excel, install on Android, offline on the phone, forgot password, debug copies
     in the Console.
  5. **Exit:** every "must" acceptance criterion passed in its environment; no open
     high- or medium-severity defect; a low-severity defect deferred only with the owner's
     approval and a condition to revisit; the owner's acceptance recorded as an ADR.
     Results in `docs/qa/RESULTS.md`, defects in `docs/qa/BUGS.md`.
- **Consequences:** the preview channel, deleting the QA account's data on the real project
  and removing the preview channel early are each done only after the owner's yes at that
  moment. Stage 6 (the permanent site) still needs its own approval.

## CR-004: Reset data

- **Date:** 2026-12-14 · **Status:** approved (owner: "מאשרת, לבנות", on the wireframe)
- **Request:** the owner asked, before the stage 5 preview was published, for a way in
  Settings to delete all the data in the account.
- **Change:** new requirement REQ-020 and acceptance criterion AC-014 (`PROJECT_SPEC.md`),
  built as INC-8 before the stage 5 release candidate.
- **Affected:** SC-07 (`docs/DESIGN.md` §6), `docs/qa/TEST_PLAN.md` (new TC-020; the
  stage 5 end step E2 becomes a reset of the QA account in the app), stage 5 schedule.
  No rule change: the rules already let the owner delete each of these documents.

## ADR-024: Reset data wireframe approved (INC-8)

- **Date:** 2026-12-14 · **Status:** approved (owner: "מאשרת, לבנות")
- **Decision:** as in the wireframe, with the recommendations.
  - **What is deleted:** every workout with its sets and lengths and its debug copy, the
    import records (`imports/`) and the record of deleted workouts (`deleted/`), so that
    importing the watch folders afterwards brings every workout back.
  - **What stays:** the account and `users/{uid}` with the settings (language, units,
    theme) and watch names.
  - **Where:** a "Reset data" card in Settings above Account, with the counts.
  - **Confirmation:** a dialog with the counts, that it cannot be undone, a link to
    Export to CSV to keep a copy first, and a word to type: "מחיקה" in Hebrew, DELETE in
    English. The delete button works only once the word is typed.
  - **While deleting:** progress in the dialog (workouts deleted of the total); the dialog
    cannot be closed. Order: workouts first (each with its sets, lengths and debug copy in
    one batch, so a remaining workout stays whole), then import records, then deleted
    records.
  - **Stopped:** a lost connection stops it with what was deleted; "Continue deleting"
    carries on from there. Needs a connection to start; with nothing to delete, no button.
  - **Done:** "All data was deleted. Settings were kept."; the list shows its empty state
    on every device.

## CR-005: Profile, weight tracking from the watch, and reminders

- **Date:** 2026-12-15 · **Status:** approved (owner: "כן, לרשום"); built after the stage 5
  gate and before Bluetooth import (ADR-005). Wireframes before building, as usual.
- **Request:** the watch keeps personal settings that are set on the watch itself (sex,
  age, weight, wrist) in `WCONFIG.BIN` (88 bytes, not yet decoded, `docs/FORMAT.md`). The
  owner wants to follow their weight over time, a profile screen, and reminders to keep
  the watch's settings up to date, since the watch uses them for its calories.
- **Profile screen:** name, photo or avatar, birth date (entered in the app); age worked
  out from the birth date; sex, wrist and current weight from the watch, shown only (not
  editable). Photo: built-in avatars, or the owner's own picture made small in the browser
  (about 15 KB) and kept in the user document (no Cloud Storage, CR-002); by default a
  circle with the name's first letter. Opened from the top of Settings; the navigation
  keeps its four items.
- **Weight only from the watch:** no weight entry or editing in the app. At each import
  the app reads `WCONFIG.BIN` on the device; only the decoded values are saved, never the
  file. A point is saved in the weight tracking when weight, age or sex differ from the
  saved values (saved at once, and the current values updated), or when a month has
  passed since the last point with nothing changed (so a steady weight still draws a
  line). Otherwise nothing is saved. A point is dated by its import, since the watch does
  not say when its weight was set. Tracking starts at the first import after the build;
  past workouts have no weight.
- **Trend:** a weight chart over time on the Progress screen; a flat line is expected
  when the weight is kept.
- **Two watches:** the values of the watch imported last are the current ones; if the
  other watch holds different values, a reminder to update it too.
- **Folder:** `WCONFIG.BIN` sits beside `WORKOUTS`, like `LOG.TXT`. When `WORKOUTS` itself
  is chosen the browser cannot read it, so the import report says the watch settings were
  not read and to choose the watch's drive (as BUG-002).
- **Reminders:** shown inside the app when it opens; no push notifications, no server,
  the project stays on the Spark plan. Each stays until marked done or "later":
  - age: at import, when the age worked out from the birth date differs from the watch's;
  - birthday: on the first opening on or after the birthday: happy birthday, "הופ הופ
    טרללה, גדלנו בשנה", update the age on the watch;
  - weight: once a month, "Has your weight changed? If so, update it on the watch; it is
    picked up at the next import";
  - the two watches disagree (above).
  Each kind can be switched off in Settings. Hebrew and English, gender-neutral wording.
- **Data and privacy:** profile and weight tracking under `users/{uid}`, readable and
  writable by the owner only (a rule change, deployed after the owner's go-ahead). Weight
  tracking is in the CSV export and is deleted by Reset data; name, photo and birth date
  stay, as the settings do.
- **Before building:** decode `WCONFIG.BIN` by a short experiment: the owner changes the
  weight and the age on the watch and copies the file over USB after each change; the
  files are compared (this also tells whether the weight is kept in kg or lb). The old
  app's APK may confirm the layout; reading it needs a tool download, after the owner's
  yes.
- **Unchanged:** changing the watch's settings from the app stays excluded (spec §8).

## ADR-025: Profile and reminders wireframe approved (INC-9, part 1)

- **Date:** 2026-12-15 · **Status:** approved (owner: "מאשרת, לבנות")
- **Decision:** as in the wireframe, with the recommendations. Built now, on its own
  branch during stage 5, without touching the release candidate at the preview address;
  the part that needs the watch's settings waits for TASK-041.
  - **Entry:** a row at the top of Settings with the photo (or the name's first letter)
    and the name; it opens the Profile screen. The navigation keeps its four items.
  - **Profile:** name and birth date, saved at once (no save button); age worked out from
    the birth date. "Change photo": a picture from the device, made small in the browser
    and kept in the user document, or a built-in avatar; without one, the name's first
    letter.
  - **Reminders:** a card at the top of the workout list when the app opens: the
    birthday (on or after the birthday, once a year; "Done" or "Later") and the monthly
    weight question (once a calendar month; "Got it"). Switches in Settings turn each
    kind off.
  - **Later (part 2, after TASK-041):** the "From the watch" card (weight, age on the
    watch with a warning when it differs, sex, wrist, which import and watch), the weight
    chart on Progress (its own wireframe), the reminders for an age that differs and for
    two watches that disagree, and their switch.

## ADR-026: Development first, the owner's manual tests at the end

- **Date:** 2026-12-15 · **Status:** approved (owner: "אני רוצה לסיים לפתח הכל ובסוף
  בדיקות ידניות שלי. תבצע עד סוף הפיתוח את הבדיקות שאתה יכול לעשות בלעדיי, ומה שתלוי בי
  אני אבדוק אחרי שנסיים הכל")
- **Decision:** replaces the order in CR-005 ("built after the stage 5 gate"). Development
  goes on now: INC-9 part 2 (CR-005), then Bluetooth import (ADR-005, version 2). Stage 5
  stays open; its gate (TASK-040) moves to the end of development.
- **Claude, during development:** every automated check of each increment (unit, rules,
  e2e, build), screens by eye in both languages and themes, and any manual case that needs
  no sign-in, password, watch or phone of the owner's.
- **The owner, at the end:** the manual cases still open (TC-018, BUG-002 retest), the
  manual cases of the new increments, end steps E1..E4, then the stage 5 gate on one
  release candidate with everything in it. Wireframe approvals and go-aheads to deploy
  or publish stay as before: they are decisions, not tests.
- **Consequences:** the `qa` preview channel expires on 2026-12-22 and is not renewed; the
  final release candidate gets a new preview channel. The QA account stays until the end
  steps.

## ADR-027: Watch values, weight tracking and two more reminders, wireframe approved (INC-9, part 2)

- **Date:** 2026-12-15 · **Status:** approved (owner: "כן, לבנות"), wireframe and the seven
  recommendations given with it. `WCONFIG.BIN` decoded in TASK-041 (`docs/FORMAT.md`).
- **Reading:** at every import, also with no new workout, the app reads `WCONFIG.BIN`
  beside `WORKOUTS` on the device and keeps only the decoded values: weight and its unit,
  age, sex, wrist, per watch, with the time of the read (`users/{uid}.watchValues`). The
  watch imported last gives the current values.
- **Weight tracking:** a point in `users/{uid}/weights` when weight, its unit, age or sex
  differ from the last point, or when a calendar month has passed since it (same day of
  the next month; the 31st becomes the month's last day). With two watches that disagree,
  imports that switch watches add points until the watches agree.
- **Profile:** a "From the watch" card: weight (in the watch's unit), age on the watch,
  sex, wrist, which watch and which import; a warning when the age on the watch differs
  from the age worked out from the birth date. Before the first read: a line saying the
  values come with the next import from the watch's drive.
- **Progress:** a "Weight" card after the volume card, following the period choice only;
  the latest weight and the change since the period's first point, a line with a point
  per saved point, no better or worse direction. One point: the value only, no line. In
  the unit of the latest point; points in the other unit are converted.
- **Import report:** "Watch settings read: 90 kg, age 38." and "The weight was added to the
  tracking." when a point was saved. The `WORKOUTS` folder itself chosen: one note that the
  watch's log and settings were not read (replacing the BUG-002 note when workouts were
  added). A settings file that cannot be read: a note saying so; the workouts are saved.
- **Reminders:** age on the watch differs from the birth date ("Done" hides it until the
  next import, "Later" for the day; not shown on a day the birthday reminder shows); the
  watches disagree on weight, its unit, age, sex or wrist (same buttons). Two switches in
  Settings › Reminders. The monthly weight question again ends with "it is picked up at
  the next import".
- **Export and reset:** `weights.csv` in the CSV export; Reset data deletes the weight
  tracking; the current watch values stay, as the profile does.
- **Rules:** `watchValues` (a map), the new reminder keys and switches, and
  `users/{uid}/weights/{at}` (created and deleted only, validated). Deployed after the
  owner's go-ahead.

## ADR-028: Bluetooth import on the phone: summaries only, a read-only probe first

- **Date:** 2026-12-16 · **Status:** approved (owner's answers in chat, 2026-12-16)
- **Context:** ADR-005 deferred Bluetooth import. With part 2 of INC-9 done, the owner
  asked to start it. The old Android app's code (read locally with `dexdump`, as in
  TASK-041) shows the protocol: service `0xFFF0`, commands written to `0xFFF5`, replies as
  notifications on `0xFFF4`; each command is `aa <len> <code> [index] ff` and the reply
  repeats the code. Reading uses a warm-up, settings, stats, battery, the workout count,
  and seven parts per workout (two summary parts, date, and one summary per stroke).
  There is no command for sets or lengths: over Bluetooth the watch gives a summary of
  each workout only. A web app reaches Bluetooth through Web Bluetooth, which works in
  Chrome on Android and in no browser on iPhone.
- **Decision:**
  - The owner's phone is Android with Chrome: Bluetooth import is built into the web app
    with Web Bluetooth, on the phone.
  - **Summaries only:** a workout read over Bluetooth is saved and marked as a summary. A
    later USB import of the same workout adds its sets and lengths, with no duplicate.
  - **Read commands only:** the app never sends the old app's write commands (settings,
    stats, watch time) to the watch.
  - **A read-only probe first**, before building: a separate page,
    `app/public/bt-probe.html`, on branch `spike/bt-probe` (never merged), published on its
    own preview channel after the owner's go-ahead. The owner runs it once on the phone
    (about 5 minutes) and pastes the result in the chat. This is a small exception to
    ADR-026, chosen by the owner, so that the build does not rest on guesses. The result
    holds personal workout data: it is used to decode the replies and is never committed;
    `docs/FORMAT.md` gets the layout only.
- **Consequences:** the import screen, the data model's summary marker and the merge with
  USB imports are designed after the probe, with a wireframe for the owner's approval.


## ADR-029: Bluetooth import wireframe approved (INC-10)

- **Date:** 2026-12-16 · **Status:** approved (owner: "כן, לבנות", 2026-12-16)
- **Context:** TASK-045 decoded the watch's Bluetooth replies (ADR-028); the wireframe of
  four phone screens (start, reading, report, a workout with a summary only) was shown in
  the chat with its rules.
- **Decision:**
  - **Where:** on the phone, the Import screen gets a Bluetooth card with "Connect to the
    watch" (Web Bluetooth). Where the browser has no Bluetooth, the card says Chrome on
    Android is needed. The PC keeps the USB folder import as it is.
  - **Reading:** settings, the workout count, then each workout's date. A workout whose
    start is already in the account (from either import), or that the owner deleted, is
    skipped; only new ones are read in full. "Stop" ends the reading; what was read is
    saved. The app sends read requests only (ADR-028).
  - **Saving:** each new workout is saved as a summary (`summaryOnly: true`), with no sets,
    lengths or debug copy. The watch's settings feed the watch values and the weight
    tracking as a USB import does (ADR-027).
  - **Which watch:** Bluetooth does not send the files' device id. The watch is known by
    its Bluetooth System ID; the first time one of its workouts is already in the account
    from a USB import, that workout's device id is remembered for it (`bleWatches` in the
    user document), so its name and key match the USB import. Until then its workouts use
    `ble-<System ID>` as the device id.
  - **USB completes summaries:** a USB import of a workout saved as a summary replaces it
    with the full workout, sets and lengths included, and reports how many it completed.
    The rules allow exactly that change, and no other change to a saved workout.
  - **Screens:** the report shows new, already imported and failed, the watch's settings,
    and a note that USB adds sets and lengths. A summary-only workout shows a "Summary
    only" mark, its summary and per-stroke figures, and a note instead of sets and lengths.
