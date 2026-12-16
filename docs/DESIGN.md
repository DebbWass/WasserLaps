# Design (stage 2)

Status: **approved at the stage 2 gate (ADR-013)** · 2026-12-08 · Implements `PROJECT_SPEC.md` (approved, ADR-008)
on Firebase (ADR-009).

## 1. Architecture

```
 PC (Chrome / Edge)                         Firebase (owner's Google account)
 ┌──────────────────────────┐              ┌───────────────────────────────┐
 │ Web app                  │  sign in     │ Authentication (email+password)│
 │  ├ import: pick watch    │─────────────▶│                               │
 │  │  folder, decode in    │  write own   │ Cloud Firestore               │
 │  │  the browser          │─────────────▶│   users/{uid}/...             │
 │  └ list, detail, settings│  data only   │   + debug copies (CR-002)     │
 └──────────────────────────┘              │   (no Cloud Storage: Spark)   │
 Phone (Chrome, Android)                   │ Hosting (the web app itself)  │
 ┌──────────────────────────┐  read own    │ Security rules: uid == owner  │
 │ Same web app, installed  │◀─────────────│                               │
 │ to the home screen       │              └───────────────────────────────┘
 └──────────────────────────┘
```

- **No server code of our own.** The app is static files on Firebase Hosting; all logic
  runs in the browser; Firebase security rules enforce access (NFR-002).
- **Decoding in the browser** (NFR-001): a TypeScript port of `tools/swimwatch.py`. The
  Python tool stays the reference decoder (NFR-008).
- **Offline viewing** comes almost free: Firestore's local cache, kept on the device
  (IndexedDB, INC-4), shows already loaded workouts without a connection. Import needs a
  connection (REQ-013). Settings are taken only from the server, and not while a save of
  this device is still unconfirmed: the device copy, or a late echo of an earlier save,
  could otherwise flip a newer choice back.

## 2. Front-end stack (ADR-010, approved)

| Concern | Choice | Why | Alternatives considered |
| --- | --- | --- | --- |
| Language | TypeScript | the decoder handles binary data; types catch field mistakes | JavaScript |
| UI framework | React + Vite | most widely used, fast builds, large ecosystem | Vue (equally good, smaller ecosystem); no framework (more hand-written code) |
| Installable app | `vite-plugin-pwa` (web app manifest + service worker) | REQ-014 | hand-written service worker |
| Routing | React Router | standard | |
| Charts | Chart.js (`react-chartjs-2`) | small, bar + line on one chart, good touch support | Apache ECharts (heavier), Recharts (weaker on mixed charts) |
| Translations | i18next + `react-i18next` | language detection, plural rules for Hebrew | hand-made dictionary |
| Styling | plain CSS with CSS variables and logical properties (`margin-inline-start`) | right-to-left works without mirrored stylesheets | a UI kit (heavier, fights RTL) |
| Firebase | Firebase JS SDK, current version, modular API | official | |
| Unit tests | Vitest | same toolchain as Vite | Jest |
| End-to-end tests | Playwright against the Firebase Local Emulator Suite | real browser, no cloud needed; Java 21 and Firebase CLI 15 are already installed | Cypress |

Dependencies stay limited to this list; adding one needs a reason in the plan.

## 3. Data model (Cloud Firestore)

All data sits under the owner's user id, so one rule protects everything.

```
users/{uid}
  settings: { units: "m" | "yd", language: "auto" | "he" | "en", theme: "dark" | "light",
              watchNames: { [deviceId]: string },
              reminders: { birthday, weight, age, watches: bool } }  ← INC-9; on unless false
  profile:   { name (≤ 60), birthDate "YYYY-MM-DD" | "",
               photo: "" | "avatar:<id>" | "data:image/jpeg;base64,…" (< 60,000 chars) }   ← INC-9
  reminders: { birthdayDone: year, birthdayLater: "YYYY-MM-DD", weightMonth: "YYYY-MM",
               ageDone / watchesDone: readAt answered, ageLater / watchesLater: "YYYY-MM-DD" }  ← INC-9
  watchValues: { [deviceId]: { weight, weightUnit "kg" | "lb", age, sex "male" | "female",
                 wrist "left" | "right", readAt (ms) } }   ← INC-9 part 2; from WCONFIG.BIN at
                 each import; the latest readAt is the current watch (ADR-027)
  bleWatches: { [systemId]: deviceId }   ← INC-10: which watch a Bluetooth System ID is,
                 learned when one of its workouts is also imported by USB (≤ 10, ADR-029)

users/{uid}/weights/{at}                     ← INC-9 part 2: the weight tracking, never changed
  at (ms, the import), weight, weightUnit, weightKg, age, sex, deviceId
  added when weight, unit, age or sex change, or a month after the last point (ADR-027)

users/{uid}/workouts/{workoutKey}            ← one per workout, small: used by the list
  workoutKey   = "{deviceId}_{startEpoch}"    e.g. "05ddff3133394d4b51177808_1568012152"
  deviceId, watchWorkoutId ("00000001"), start (local wall-clock, ISO string, no zone)
  distanceM, poolM, lengths, sets, totalS, restS, swimS, calories,
  avgStrokesPerLength, byStroke: { free|back|breast|fly: {distanceM, swimS, avgStrokesPerLength, calories} },
  watchStrokeRateAvgS (stored, not shown: Q5), decoderVersion, importedAt, debugCopy (bool)
  summaryOnly: true, bleId   ← INC-10: read over Bluetooth (ADR-029); no detail, no debug
               copy, per-stroke calories 0; a USB import replaces it with the full workout

users/{uid}/workouts/{workoutKey}/detail/data   ← loaded only when a workout is opened
  sets:    [{n, startS, durationS, distanceM, lengths, strokesPerLength, stroke}]
  lengths: [{n, set, startS, durationS, distanceM, strokes, stroke, watchStrokeRateS}]
```

- **Why two documents:** the list reads only small documents; a 144-length workout's
  detail is about 15 KB, far below Firestore's 1 MB document limit.
- **Duplicates (REQ-002):** the key is deterministic, so importing the same workout again
  hits the same key; the import reports it as already imported and does not overwrite.
  The one exception is a Bluetooth summary (ADR-029): a USB import of the same workout
  (same start) writes the full workout over it, or, when the summary was saved before the
  watch was known (`ble-<systemId>` device id), deletes it and saves the full one under
  the watch's own key. The rules allow only that change: from `summaryOnly` to a valid
  workout without it.
- **Stored in metres** as the watch does; yards are computed on display (REQ-010).
- **Computed on display, never stored:** pace, distance per stroke, SWOLF (definitions in
  the spec). One shared module computes them for the screens and the CSV export.
- **Debug copies (CR-002, REQ-018):** no Cloud Storage (the project stays on Spark).
  `users/{uid}/workouts/{workoutKey}/debug/wrk` = `{name, bytes, importedAt}` with the
  workout's `.WRK` (largest so far 36 KB); `users/{uid}/imports/{importId}` =
  `{deviceId, importedAt, files: {WORKOUTS.SUM, .REG, LOG.TXT as bytes}}` per import.
  `.RAW` is not kept. Cleanup: when the app opens or imports, it deletes debug documents
  whose `importedAt` is more than 3 months ago (query on `importedAt`), and clears the
  workout's `debugCopy` flag. Workout data is never touched by the cleanup.
- **Delete (REQ-016):** removes the workout, its detail document and its debug copy, and
  writes `users/{uid}/deleted/{workoutKey}` = `{start, distanceM, deletedAt}` in the same
  batch, so a later import skips it; "Import it anyway" in the import report deletes that
  document again (ADR-022).
- **Sign out** clears the device's copy (Firestore's IndexedDB cache) and reloads the app
  (ADR-022). Signed in, the detail of every workout is fetched once into that copy, so
  every workout opens offline.

## 4. Security

- **Rules (Firestore):** read and write only where `request.auth.uid == uid`. The user
  document's `settings` are validated (known keys and values, ADR-017); sub-collections
  are matched by `/{collection}/{document=**}`, never by `{document=**}` alone, which would
  also match the user document and skip its checks.
  Everything else is denied. Tested with the emulator (AC-007).
- **Closed sign-up (Q2):** turn off "Enable create (sign-up)" in Authentication settings;
  the owner's account is created once in the Firebase console.
- **Sign-in:** email + password; password reset by Firebase's email. Session kept by the
  Firebase SDK.
- **Config in the repo:** the Firebase web config (project id, API key) is public by design
  and is protected by the rules, but it still goes in `.env.local` (ignored), with
  `.env.example` committed. No service-account keys anywhere.
- **Validation:** rules also check types and sizes of written documents (e.g. lengths
  array at most 1000 items), so a broken import cannot write garbage.

## 5. Import flow

1. Settings → Import, or the empty list's button. Text explains: connect the watch by USB,
   choose its drive.
2. Folder picker (`<input type="file" webkitdirectory>`: Chrome and Edge, NFR-005).
3. The app finds `WORKOUTS/`, decodes `WORKOUTS.SUM` and every `.WRK` and checks each
   workout with the same cross-checks as the Python tool (CR-001, approved):
   - **Critical checks** (header, chunk stream, distance = lengths, lengths = distance /
     pool, per-stroke totals, length times): a failure means the workout is reported
     and not uploaded (AC-009).
   - **Set checks** (set count, lengths per set, set times): on a failure the workout is
     imported with a warning, its sets are rebuilt from the lengths (a gap of more than
     1 s between lengths starts a new set, see `docs/FORMAT.md`), and the detail screen
     notes that sets were rebuilt.
   - A truncated summary chunk is skipped with a warning.
4. For each workout not yet in Firestore: write summary + detail and the `.WRK` debug
   copy; once per import, the `WORKOUTS.SUM`, `.REG`, `LOG.TXT` copy (CR-002).
   Progress bar "3 of 6".
5. Report: new / already imported / failed with reason (REQ-003).
6. Existing workouts are read from the server, never the cache. A saved workout is never
   overwritten (rules). Debug copies older than 3 calendar months are deleted when the app
   opens (ADR-018). On the phone the screen is the Bluetooth import (below).

Two watches: each import is one watch's folder; the device id in the key keeps their
workouts apart, and one list shows both (CR-001). The detail screen names the watch by
the last 4 characters of its id unless the owner gives it a name in settings.

**Bluetooth on the phone (INC-10, ADR-028, ADR-029):** Web Bluetooth, Chrome on
Android only; other browsers get a message. Read requests only (`docs/FORMAT.md`):
warm-up, settings, workout count, then each workout's date. A workout already in the
account (by start time, from either import) or deleted before is skipped; the others are
read in full (six more requests each) and saved one by one as summaries. Its device id:
the one remembered in `bleWatches`, else the one of a workout of the same watch already
imported by USB (then remembered), else `ble-<systemId>`. Settings go through the same
watch values and weight tracking as USB (ADR-027). "Stop", or the link dropping, keeps
what was saved; the next reading goes on from there.

Edge cases: wrong folder chosen (no `WORKOUTS/`): clear message. Connection lost midway:
finished workouts stay, the rest are reported failed and can be re-imported. Unknown chunk
type or bad header: reported by file name.

Open risk: all six workouts are in a 20 m pool. If the watch writes pool length in yards
when set to yards (`LOG.TXT` shows a `25y` pool in 2017), pool and distances would be read
wrong. Until a yards workout exists, the import warns when the pool length is not a
common metric length (25, 33.33, 50) or 20.

## 6. Screens and states

| ID | Screen | Content | States |
| --- | --- | --- | --- |
| SC-01 | Sign in | email, password, "forgot password" | error (wrong password, offline) |
| SC-02 | Forgot password | email → reset mail | sent, error |
| SC-03 | Workout list (home) | months, newest first; row: date, time, distance, lengths, duration, calories | loading, empty (explains import), offline (cached) |
| SC-04 | Import | instructions, choose folder, progress, report | wrong folder, partial failure, nothing new |
| SC-04, phone (INC-10, ADR-029) | Import over Bluetooth | how to put the watch in its Bluetooth menu; Connect; reading "Workout 2 of 5" with Stop; report (new, already imported, failed; saved as summaries; watch settings read). SC-05 marks a summary "Summary only", shows a note instead of the chart and sets, and "–" for calories per stroke | no Web Bluetooth (Chrome on Android needed); connecting; link dropped; stopped; nothing new |
| SC-05 | Workout detail | header with previous / next; stats (REQ-006); stroke tabs (REQ-007); chart with metric and axis pickers (REQ-008); set list (REQ-009); delete | loading, stroke not swum (tab disabled), sets loading or not loaded |
| SC-06 | Set detail (ADR-021: opens in place in the SC-05 set list) | the set's lengths: time, strokes, SWOLF, stroke | |
| SC-07 | Settings | language, units, theme (dark / light), watch names, data: export CSV as a ZIP of three files (REQ-015), install (REQ-014), reset data with a typed confirmation (REQ-020), sign out | export without a connection, install not offered, installed; reset: confirming, deleting with progress, done, stopped (carries on), offline, nothing to delete |
| SC-08 | Progress (CR-003, ADR-020) | period, stroke and pool pickers; pace, SWOLF, distance per stroke, strokes per length over time; volume per month or week | no workouts, nothing in the period, stroke not swum in the period |
| SC-09 | Profile (CR-005, ADR-025), opened from the top of SC-07 at `/settings/profile` | name, birth date and age; photo from the device (192 px JPEG in the user document), built-in avatar, or the name's first letter. SC-07 gains a Reminders card with a switch per kind; SC-03 shows due reminders at the top (birthday: Done / Later; monthly weight: Got it) | loading, picture not readable, birth date in the future, no birth date (no age, no birthday reminder) |
| SC-09, part 2 | Profile › From the watch; Progress › Weight; import report lines; two more reminders (ADR-027) | weight, age on the watch, sex, wrist, which watch and import; a warning when the age differs from the birth date. Weight card following the period. Report: settings read and point added. Reminders: age differs (Done until the next import / Later), watches set differently (same) | no values read yet; WORKOUTS folder itself chosen; settings file unreadable; one weight point (no line); no point in the period |

Navigation: bottom bar on the phone (Workouts, Progress, Import, Settings); same items in a side
column on the PC. Wireframes are made at the start of stage 4 for each screen and shown to
the owner before the screen is built.

## 7. Language, direction, units

- Language: on first open, Hebrew if `navigator.language` starts with `he`, otherwise
  English; stored in settings once changed (REQ-011).
- Hebrew sets `<html dir="rtl" lang="he">`. Layout uses logical CSS properties.
- **Charts stay left to right in both languages**, with time and distance increasing to
  the right, as in sports apps in Hebrew; labels and legends are translated. (approved, ADR-011)
- Numbers, times (`36:21`) and dates use the language's format via `Intl`.
- Stroke names: חתירה / גב / חזה / פרפר — Freestyle / Backstroke / Breaststroke / Butterfly.

## 8. Accessibility (NFR-006)

- Stroke colours chosen for colour-blind readers and checked for contrast; every bar also
  has its stroke in the tooltip and the set list, so colour is never the only cue.
- Keyboard: all actions reachable with Tab; visible focus.
- Touch targets at least 44 px; text scales with the phone's font size.

## 9. Name and look

Name: **WasserLaps** (approved, ADR-011). Logo: the owner's own artwork,
`docs/brand/logo-source.jpg` (navy, white, cyan; tagline "Swim. Analyze. Improve.").

- **Palette** (`docs/brand/palette.json`): sampled from the logo. Two themes, both checked
  against WCAG 2.1 AA (35 of 35 pairs pass): **dark** (navy background, white text, cyan
  active items and buttons) and **light** (light background, navy text, water-blue active
  items, cyan buttons). Stroke colours per theme. **Dark is the default, with a switch to
  light in settings** (ADR-012, REQ-017).
- **App icon** (`docs/brand/icon.svg`): simplified from the logo so it stays readable at
  16 to 48 px: white and cyan W with lane-line dashes and a wave, on a navy tile, usable as
  a maskable PWA icon.
- **Logo use:** the full logo image on the sign-in screen and as the install splash; the
  icon everywhere small. The wordmark in the app bar is set in text (Wasser white or navy,
  Laps cyan or water blue) so it stays sharp.
- **Tagline:** "Swim. Analyze. Improve." / "שוחים. מנתחים. משתפרים."
- Preview of both themes: `docs/brand/preview.html`.

## 10. Test strategy (TASK-016)

| Level | What | Tool | Covers |
| --- | --- | --- | --- |
| Decoder golden test | TypeScript decoder output = Python `--json` output for the six workouts. Runs only where `watchFiles/` exists (personal data is never committed) | Vitest | NFR-008, AC-002, AC-003 |
| Decoder synthetic tests | small fake watch files built by a test helper (scramble + chunk), including broken and foreign files; committed | Vitest | AC-009, edge cases |
| Metric unit tests | pace, distance per stroke, SWOLF, yard conversion | Vitest | REQ-006, REQ-010 |
| Security rules tests | owner can read/write own data; second user and signed-out user cannot | Firebase emulator + `@firebase/rules-unit-testing` | AC-007 |
| End-to-end | sign in, import (synthetic files), list, detail, tabs, chart, units, language, delete, re-import | Playwright + emulators | AC-001, AC-004..006, AC-009 |
| Manual QA | on the owner's PC with the real watch folder, and on her Android phone | test plan in `docs/qa/` | AC-001, AC-002, AC-008, NFR-004 |

The Python tool gets a `--json` option for the golden test (small change, stage 3).

Environments: local (emulators, no cloud), then the real Firebase project. The owner opens
the Google / Firebase account at stage 3; Claude writes the steps and never enters
passwords or payment details.

## 11. Requirement trace

| Requirement | Design section |
| --- | --- |
| REQ-001..003 | 5, 3 (key) |
| REQ-004..009 | 6, 3, 7 |
| REQ-010 | 3, 7 |
| REQ-011 | 7 |
| REQ-012 | 4 |
| REQ-013 | 1, 3 |
| REQ-014 | 2 (PWA) |
| REQ-015 | 6 (SC-07), 3 (shared metrics module) |
| REQ-016 | 3 (delete), 6 (SC-05) |
| NFR-001..008 | 1, 4, 2, 10, 8, 9 |
