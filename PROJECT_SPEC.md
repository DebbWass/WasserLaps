# WasserLaps: specification

Status: **approved at the stage 1 gate on 2026-12-08** (ADR-008) · Owner: product owner (Dorit) · Last update: 2026-12-08

Labels: **confirmed** = approved by the product owner · **proposed** = suggested, awaiting
approval · **open** = decision needed · **deferred** = agreed for a later version.

## 1. Background

The owner has two swim watches (FINIS Swimsense Live) with 15 workouts recorded on them
(2019 to 2021). The maker's app and web dashboard stopped working when its servers went
down. The watch files have been decoded and the decoding verified on 14 of the 15 workouts, the 15th having a known watch glitch
(`docs/FORMAT.md`, `tools/swimwatch.py`). The old app's screens are recorded in
`docs/research/old-app-video.md`.

## 2. Objective

A personal app that imports the watch's workouts and shows them, at any time and on any
device, with the detail the old app had. **confirmed**

## 3. Users

- **Primary:** the owner, a swimmer, on a Windows PC (import and viewing) and an Android
  phone (viewing). **confirmed**
- No other users in version 1: sign-up is closed, the owner's account is created by the owner (Q2). **confirmed**

## 4. Main workflows

1. **Import:** connect the watch to the PC by USB, open the app in Chrome or Edge, choose
   Import, pick the watch folder. The app decodes the files in the browser and uploads
   the decoded workouts. It reports what is new, what was already there and what failed.
2. **Browse:** sign in on any device, see the workout list by month.
3. **Review a workout:** open a workout, see totals, switch stroke tabs, change the chart.
4. **Export:** download the data as CSV.

## 5. Scope of version 1 (MVP)

### Functional requirements

| ID | Requirement | Priority | Status |
| --- | --- | --- | --- |
| REQ-001 | Import workouts from the watch folder (the folder that holds `WORKOUTS/`), on the PC, in the browser | must | confirmed |
| REQ-002 | Re-importing the same workouts creates no duplicates. Identity = watch device id + workout start time | must | confirmed |
| REQ-003 | Import report: counts of new, already imported and failed workouts, with a readable reason per failure | must | confirmed |
| REQ-004 | Workout list, newest first, grouped by month. Each row: date and time, distance, lengths, duration, calories | must | confirmed |
| REQ-005 | Workout detail, header: date and time, previous / next workout | must | confirmed |
| REQ-006 | Workout detail, stats: swim (active) time, total time, rest, distance, pool length, pace per 100, average strokes per length, average distance per stroke, average SWOLF, calories | must | confirmed |
| REQ-007 | Stroke tabs: All / Freestyle / Backstroke / Breaststroke / Butterfly; the stats of REQ-006 per stroke. Tabs for strokes not swum are disabled | must | confirmed |
| REQ-008 | Chart: one bar per set, coloured by stroke, dashed line for the workout average. Metric picker: pace per 100, strokes per length, distance per stroke, SWOLF. X axis: time or distance | must | confirmed |
| REQ-009 | Set list under the chart: per set its lengths, distance, time and stroke; opening a set shows its lengths | should | confirmed |
| REQ-010 | Units: metres by default, yards as a setting. Saved per user | must | confirmed |
| REQ-011 | Languages: Hebrew and English. Default = device language (Hebrew if Hebrew, else English). Switch in settings. Hebrew is right-to-left | must | confirmed |
| REQ-012 | Sign in with email and password; sign out; reset a forgotten password. Only the signed-in owner can read or change her data | must | confirmed (login follows from ADR-002) |
| REQ-013 | Data stored in the cloud; a workout imported on the PC appears on the phone after refresh | must | confirmed |
| REQ-014 | Works in a phone browser and can be added to the Android home screen like an app | must | confirmed |
| REQ-015 | Export all workouts, sets and lengths as CSV | should | confirmed |
| REQ-016 | Delete a workout (with confirmation) | should | confirmed (Q4) |
| REQ-017 | Theme: dark by default (navy, like the logo), light as a setting; saved per user | must | confirmed (ADR-012) |
| REQ-019 | Progress over time: a "Progress" screen shows, across workouts, pace per 100 (swim time), SWOLF, distance per stroke, average strokes per length, and training volume per week or month | must | confirmed (CR-003) |
| REQ-018 | Debug copy: at import, keep a private copy of each new workout's `.WRK` and the import's `WORKOUTS.SUM`, `.REG`, `LOG.TXT` (not `.RAW`); delete each copy 3 months after its import date. Decoded data is never deleted by this | must | confirmed (CR-002) |
| REQ-020 | Reset data: in Settings, delete every workout of the account (sets, lengths, debug copies, import records and the record of deleted workouts) after a typed confirmation; the account and its settings stay | should | confirmed (CR-004) |

### Metrics: definitions

| Metric | Definition | Source |
| --- | --- | --- |
| Swim (active) time | total time - rest | watch |
| Pace per 100 | swim time / distance x 100 (per 100 m or 100 yd) | computed |
| Strokes per length | stroke cycles per length, as counted by the watch | watch |
| Distance per stroke | length distance / strokes per length (as the old app did) | computed |
| SWOLF | seconds for a length + strokes for that length | computed |
| Calories | as counted by the watch | watch |
| Stroke rate (s) | seconds per stroke cycle | watch, meaning **probable** (`docs/FORMAT.md`); not shown in version 1 until confirmed (Q5) |

### Non-functional requirements

| ID | Requirement | Status |
| --- | --- | --- |
| NFR-001 | **Privacy:** decoded workout data and, for 3 months, a private debug copy of the small watch files (CR-002) leave the PC, nothing else; the decoding runs in the browser | confirmed |
| NFR-002 | **Security:** HTTPS only; each user can read only her own rows (enforced in the database, not only in the app); no secrets in the repository | confirmed |
| NFR-003 | **Cost:** $0 per month on free tiers for one user | confirmed |
| NFR-004 | **Performance:** importing the six existing workouts takes under 10 s on the owner's PC; the workout list opens in under 3 s on the phone on mobile data | confirmed |
| NFR-005 | **Browsers:** import on Chrome and Edge for Windows; viewing on Chrome for Android and Chrome / Edge for Windows | confirmed |
| NFR-006 | **Accessibility:** text contrast WCAG 2.1 AA; usable with keyboard on the PC; touch targets at least 44 px | confirmed |
| NFR-007 | **Own identity:** own app name, colours and icon; no FINIS name, logo, artwork or wording | confirmed |
| NFR-008 | **Correctness:** decoded values equal `tools/swimwatch.py` output for all six workouts, which stays the reference decoder | confirmed |

## 6. Acceptance criteria (version 1)

| ID | Criterion | Covers |
| --- | --- | --- |
| AC-001 | Importing the first watch's folder adds 6 workouts and the second watch's adds 9; importing either again adds 0 and reports them as already imported (CR-001) | REQ-001..003 |
| AC-002 | Workout of 2019-09-09 06:55 shows 1240 m, 62 lengths, 17 sets, 298 kcal, total 36:21, rest 13:30 | REQ-004..006, NFR-008 |
| AC-003 | For every workout, stats per stroke add up to the All tab, and match `tools/swimwatch.py` | REQ-007, NFR-008 |
| AC-004 | Workout of 2019-10-15 shows its six medley sets in the order butterfly, backstroke, breaststroke, freestyle in the chart | REQ-008 |
| AC-005 | Switching to yards converts every distance, pace and distance per stroke; the choice survives sign-out and sign-in | REQ-010 |
| AC-006 | With the phone in Hebrew the app opens in Hebrew, right-to-left; in English, in English; the switch works both ways | REQ-011 |
| AC-007 | A second test account cannot see the owner's workouts, even by calling the database directly | REQ-012, NFR-002 |
| AC-008 | A workout imported on the PC appears on the phone | REQ-013, REQ-014 |
| AC-009 | A damaged or foreign file is reported by name and does not stop the other workouts from importing. Workout 9 of the second watch imports with a warning and 29 rebuilt sets (CR-001) | REQ-003 |
| AC-010 | The app opens dark on first use; switching to light changes every screen and survives sign-out and sign-in; text and chart colours pass WCAG 2.1 AA in both themes | REQ-017, NFR-006 |
| AC-011 | After an import, each new workout has a debug copy of its `.WRK` and the import has its `WORKOUTS.SUM`, `.REG` and `LOG.TXT`; no `.RAW` is stored. A copy whose import date is more than 3 months ago is deleted the next time the app opens, and the workout's data stays | REQ-018 |
| AC-013 | The Progress screen shows one point per workout for pace per 100, SWOLF, distance per stroke and strokes per length, each equal to that workout's value on its own screen, and the distance and number of workouts per week or month add up to the workouts in it | REQ-019 |
| AC-012 | From the sign-in screen, "forgot password" sends a reset email to the owner's address; following its link sets a new password, and the owner signs in with it. The app gives the same answer for an unknown address (it does not reveal which addresses exist) | REQ-012 |
| AC-014 | Reset data deletes every workout, set, length, debug copy, import record and deleted-workout record of the account, and nothing else: the settings and watch names stay. The delete button works only after the confirmation word is typed. A reset stopped by a lost connection carries on from where it stopped; importing the watch folders afterwards brings all the workouts back | REQ-020 |

## 7. Constraints

- Data comes only from the watch files over USB (ADR-005). **confirmed**
- Free managed services; the owner opens the accounts herself; Claude never enters
  passwords or payment details. **confirmed**
- Code and technical docs in English (ADR-007). **confirmed**

## 8. Out of scope for version 1

- Bluetooth import from the phone — **deferred** to version 2 (ADR-005).
- ~~Progress over time (trends across workouts) — deferred, candidate for version 2.~~
  Moved into version 1 by CR-003 (2026-12-13): REQ-019.
- Decoding the `.RAW` motion-sensor files — **deferred**.
- Changing watch settings (`WCONFIG.BIN`), pairing, device management — **excluded**.
  Reading the watch's settings (weight, age, sex, wrist) is planned after version 1 by
  CR-005 (§10); changing them stays excluded.
- Social features, sharing, support pages — **excluded**.

## 9. Questions answered at the stage 1 gate (2026-12-08)

| ID | Question | Decision (recommendation approved) |
| --- | --- | --- |
| Q1 | App name | Decide at stage 2 with the design; a working name until then |
| Q2 | Only the owner, or can others (family, friends) sign up? | Only the owner in version 1: sign-up closed, accounts created by the owner. Simpler and safer |
| Q3 | Keep a copy of the raw watch files in the cloud too? | Yes, private: allows re-decoding later (stroke rate, RAW sensor data) without the watch. About 17 MB for the current six workouts, mostly `.RAW`. **Superseded by CR-002 (2026-12-13):** only a 3-month debug copy of the small files, in Firestore |
| Q4 | Delete a workout from the app (REQ-016)? | Yes, with confirmation |
| Q5 | Show the watch's "stroke rate (s)" in version 1 while its meaning is only probable? | Not shown until confirmed; it stays in the data |

## 10. After version 1: profile, weight and reminders (CR-005)

Approved 2026-12-15; built after the stage 5 gate, before Bluetooth import. Acceptance
criteria are written with the wireframes.

| ID | Requirement | Priority | Status |
| --- | --- | --- | --- |
| REQ-021 | Read the watch's settings at import from `WCONFIG.BIN` (weight, age, sex, wrist); save only the decoded values, never the file; if the file cannot be read (the `WORKOUTS` folder itself chosen), say so in the import report | should | approved (CR-005) |
| REQ-022 | Profile screen, opened from Settings: name, photo or avatar (picture made small, kept in the user document) and birth date entered in the app; age from the birth date; sex, wrist and current weight from the watch, not editable | should | approved (CR-005) |
| REQ-023 | Weight tracking from the watch only: a point at an import when weight, age or sex changed, or when a month passed since the last point; a weight trend chart on Progress; in the CSV export; deleted by Reset data | should | approved (CR-005) |
| REQ-024 | Reminders inside the app on opening (no push): age differs from the watch's, birthday, monthly weight question, the two watches disagree; each kind can be switched off | should | approved (CR-005) |
