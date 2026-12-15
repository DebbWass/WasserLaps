# WasserLaps test results

Manual and real-project results, per run (`docs/qa/TEST_PLAN.md` §5, §6). Automated results
on the emulators are recorded in `PROJECT_STATUS.md`. Each result names its environment:
emulator results are not evidence for the real project, and the real project is not
evidence for the phone. Results: passed, failed, blocked, not run.

## Run QA-1: stage 5 (ADR-023)

- **Release candidate:** commit `c5c684b` (INC-1..8), built against `wasserlaps`; from
  2026-12-15 commit `461f3ed` (`c5c684b` with the fixes of BUG-001, BUG-002, BUG-003). Parts
  A and B ran on `c5c684b`; part C runs on `461f3ed`.
- **Preview address:** https://wasserlaps--qa-p09ldca1.web.app (Firebase Hosting preview
  channel `qa`, published 2026-12-14 with the owner's go-ahead; `461f3ed` published there
  2026-12-15 with the owner's go-ahead; expires 2026-12-22 08:15).
  The permanent site `wasserlaps.web.app` is not opened (404 "Site Not Found").
- **Date:** started 2026-12-14

### Start and end

| Step | Who | Result | Notes |
| --- | --- | --- | --- |
| S1 QA account created, UIDs noted | owner | passed | 2026-12-14 |
| S2 signed in, built-in browser (QA) | owner | passed | the pane was hidden at first; signed in after it was shown |
| S3 signed in, PC browser (QA) | owner | passed | |
| S4 signed in, phone (own account) | owner | passed | |
| E1 signed out everywhere | owner | not run | |
| E2 QA account's data reset in the app; its user document deleted | owner; Claude after the owner's yes | not run | |
| E3 QA account deleted | owner | not run | |
| E4 preview channel removed or expired | Claude, after the owner's yes | not run | |

### Cases

| Case | Requirement | Environment and device | Who | Result | Observed | Evidence | Defect |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Automated checks on the release candidate | §3 | ENV-1 | Claude | passed | typecheck, lint; unit 95 of 95 (with the owner's watch data); rules 16 of 16; e2e 94 of 94 in four runs; real import passed; build | `PROJECT_STATUS.md` | |
| Automated checks on `461f3ed` | §3 | ENV-1 | Claude | passed | typecheck, lint; unit 95 of 95 (with the owner's watch data); rules 16 of 16; e2e 97 of 97 (new: the phone's bar stays at the bottom while Settings scrolls, the PC's bar is a side column, the Progress link is 44 px, choosing `WORKOUTS` itself shows the note and keeps no `LOG.TXT`); real import passed; build against `wasserlaps` | test output | |
| Fixes at the preview address (`461f3ed`) | BUG-001, BUG-003 | ENV-2; built-in browser at 375 × 812 | Claude | passed | The served script is the new build; on Progress the bar stays at 755-812 of 812 px at the top, middle and end of the page; the four "open workout" links are 44 px tall; `http://` still 301; the permanent site still 404 | page script; screenshot | |
| HTTPS and PWA files at the preview address | NFR-002, REQ-014 | ENV-2; Edge for Windows (Playwright, no sign-in) | Claude | passed | `http://` answers 301 to `https://`; HSTS header; manifest (WasserLaps, standalone, icons 192 and 512 load); `sw.js` served with no-cache; deep addresses (`/settings`, old set address) serve the app; in Edge the service worker registers and fills its cache. The built-in browser of the Claude app refuses service workers on any site, so offline and install are tested on the phone (TC-016, TC-017) | curl; Edge check script | |
| BUG-003 retest on the phone | BUG-003 | ENV-3; the owner's Android phone (Chrome), own account, preview address, `461f3ed` | owner | passed | The bottom bar stays at the bottom of the screen while the page scrolls | owner's report, 2026-12-15 | BUG-003 |
| TC-001 import counts | AC-001 | ENV-2; Edge or Chrome on the PC | owner | passed | Order differed from the plan: `watch1` first (9 new), then `watch2` (6 new), then `watch2` again (0 new, 6 already imported). The built-in browser then listed 15 workouts by month (Mar 2021 1, Jun 2020 1, Dec 2019 1, Oct 2019 1, Sep 2019 3, Aug 2019 8), adding up to 29,020 m | owner's report; list read by Claude | |
| TC-002 workout of 09/09/2019 | AC-002 | ENV-2; built-in browser of the Claude app (Chromium), phone-width layout, Hebrew, preview address | Claude | passed | 1,240 m, 62 lengths, 17 sets, 298 kcal, total 36:21, rest 13:30; previous 19.8.2019, next 18.9.2019 | page text | |
| TC-003 stroke tabs add up | AC-003 | ENV-2; built-in browser of the Claude app (Chromium), phone-width layout, Hebrew, preview address | Claude | passed | 09.09.2019: 1,060+80+100 = 1,240 m, 53+4+5 = 62 lengths, 250+16+32 = 298 kcal, swim 22:51 exactly; butterfly disabled. 15.10.2019: 880+400+160+140 = 1,580 m, 44+20+8+7 = 79, 220+76+55+49 = 400 kcal, swim 30:37 against 30:38 (within 1%). 02.06.2020: 1,780+80+20+80 = 1,960 m, 89+4+1+4 = 98, 444+16+1+28 = 489 kcal, swim 38:28 exactly | page text | |
| TC-004 medley order | AC-004 | ENV-2; built-in browser of the Claude app (Chromium), phone-width layout, Hebrew, preview address | Claude | passed | Sets 11 to 16 each butterfly, backstroke, breaststroke, freestyle from left to right, in Hebrew (page right to left, chart left to right) and in English; set 11's lengths in the same order (0:30, 0:23, 0:27, 0:21) and named "Mixed: Butterfly, Backstroke, Breaststroke, Freestyle" | chart bars read by position; screenshot | |
| TC-005 yards | AC-005 | ENV-2; built-in browser of the Claude app (Chromium), phone-width layout, Hebrew, preview address | Claude, owner | passed | 15.10.2019: 1,728 yd, 1:46 per 100 yd, pool 21.9 yd, 2.88 yd per stroke; set 11 87 yd, 1:55 per 100 yd; chart axis in yards; list in yards (26.3.2021 2,865 yd); Progress 1:39 per 100 yd and pool 21.9 yd. After the owner signed out and in: still yards, same values. Set back to metres | page text; screenshot | |
| TC-006 language | AC-006 | ENV-3; the owner's Android phone (Chrome), own account, preview address, `461f3ed` | owner | passed | Owner's report: the app works as expected (Hebrew, switch to English and back) | owner's report, 2026-12-15 | |
| TC-007 another account | AC-007 | ENV-2; built-in browser of the Claude app, QA account signed in, preview address | Claude | passed | Own user document: 200. Another user's document and workouts: 403 PERMISSION_DENIED. Signed out, the QA account's own workouts: 403. A stand-in UID was used instead of the owner's (the rules compare the signed-in UID only, and the owner's UID is not in the records); the smoke script was not run because it needs the password | Firestore REST API from the signed-in page, with the QA account's own sign-in (same rules as the app) | |
| TC-008 PC to phone | AC-008 | ENV-2, ENV-3 | owner | not run | | | |
| TC-009 damaged and rebuilt | AC-009 | ENV-2 | owner; screen by Claude | passed (screen) | The workout of 02.06.2020 19:10 says its sets were rebuilt from the lengths; 29 sets, 1,960 m, 98 lengths, total 58:08, rest 19:41 (as the reference decoder). The import report's warning: as seen by the owner | page text | |
| TC-010 theme | AC-010 | ENV-2; built-in browser of the Claude app (Chromium), phone-width layout, Hebrew, preview address | Claude, owner | passed (ENV-2); phone not run | After sign-out the sign-in screen was dark (owner). Light: every screen light, chart colours and text readable. After the owner signed in again: still light. Set back to dark. The phone (ENV-3) is checked in part C | page text; screenshots | |
| TC-011 speed | NFR-004 | ENV-2 (built-in browser of the Claude app, QA account, after TC-020); ENV-3 not run | owner, Claude | step 1 passed; step 2 (phone) not run | Import of `watch2` (17 files, the `watch2` folder itself chosen) into the empty QA account: 6 new, 0 already imported, 0 failed, in 4.53 s from the folder being chosen to the report (under 10 s). Timed by a script in the page: from the file input's change event to the report with no progress bar left | timer in the page | |
| TC-012 keyboard | NFR-006 | ENV-2; built-in browser of the Claude app (Chromium), phone-width layout, Hebrew, preview address | Claude | failed (low) | Workout screen (45 stops), Progress (30), Settings (14), Import and the list: every stop reachable with Tab in a sensible order, focus ring visible on every one, the hidden file input is not a stop. The delete confirmation opens with Enter with focus on Cancel; Escape closes it without deleting and focus returns. Touch targets 44 px or more, except the Progress "open workout" link: 22 px tall | focus log in the page | BUG-001 |
| TC-013 progress | AC-013 | ENV-2; built-in browser of the Claude app (Chromium), phone-width layout, Hebrew, preview address | Claude | passed | Freestyle, all time, latest point 26.3.2021: pace 1:48, SWOLF 29.5, 2.54 m per stroke, 7.9 strokes per length; the workout's freestyle tab shows the same. All strokes: 1:49 and 29.7, as its All tab. Volume per month and per week: 29,020 m, 15 workouts | page text | |
| TC-014 delete and import again | REQ-016 | ENV-2; built-in browser of the Claude app (Chromium), phone-width layout, Hebrew, preview address | Claude, owner | passed | Cancel kept 15.10.2019; Delete returned to the list with "האימון מ־15.10.2019 נמחק." and 14 workouts. The confirmation named it: 15.10.2019, 16:37, 1,728 yd · 24 sets · 79 lengths · 53:40. The owner imported `watch2` again and chose "import anyway": 15 workouts again; 15.10.2019 shows the same values as before | page text | |
| TC-015 CSV in Excel | REQ-015 | ENV-2; built-in browser of the Claude app, QA account signed in, preview address | Claude | passed (contents); Excel not opened | Data card: 15 workouts, 371 sets, 1,451 lengths. `wasserlaps-2026-12-14.zip` (89,422 bytes): `workouts.csv`, `sets.csv`, `lengths.csv`, each with a BOM and Hebrew headers; 15, 371 and 1,451 rows. 15.10.2019: 1580 m, 79 lengths, 24 sets, pace 116.3 s. Yards: headers say יארד; 1727.9, pool 21.9, pace 106.4. Back to metres. The ZIP was read in the page, not saved to disk; opening in Excel was not done (a ZIP of the same format opened in Windows and Python in INC-6) | ZIP read in the page | |
| TC-016 install on the phone | REQ-014 | ENV-3 | owner | not run | | | |
| TC-017 offline on the phone | ADR-022 | ENV-3 | owner | not run | | | |
| TC-018 forgot password | AC-012 | ENV-2 | owner | not run | | | |
| TC-019 debug copies | AC-011 | ENV-2; built-in browser of the Claude app, QA account signed in, preview address | Claude | failed (low) | All 15 workouts have `debug/wrk` (10 to 49 KB) and `debugCopy` true; nothing from a `.RAW` file anywhere. 3 import records for 4 imports: the import with nothing new writes none (by design: the record belongs to an import that added workouts). All 3 have `WORKOUTS.SUM` and `.REG`, but only the third has `LOG.TXT`, although both watch folders contain one. Retest in TC-011 with the `watch2` folder itself chosen: the record has `LOG.TXT` (12,305 bytes), `WORKOUTS.SUM` and `.REG`, which confirms the cause in BUG-002 | Firestore REST API from the signed-in page, with the QA account's own sign-in (same rules as the app) | BUG-002 |
| TC-020 reset data | AC-014 | ENV-2; built-in browser of the Claude app, QA account signed in, preview address | Claude | passed | Card: 15 workouts · 371 sets · 1,451 lengths. Wrong word: "Delete everything" stays off; Cancel deleted nothing. With the word: progress 0, 5, 10, 15 of 15, then "כל הנתונים נמחקו. ההגדרות נשמרו." in 3.2 s. The list is empty ("עוד אין אימונים"); Settings Hebrew, dark, metres, watch names unchanged. On the server: `workouts`, `imports`, `deleted` empty; the user document with its settings is there | page text; Firestore REST API from the signed-in page, with the QA account's own sign-in (same rules as the app) | |
