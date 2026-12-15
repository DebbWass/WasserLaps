# WasserLaps defects

Found in stage 5 (`docs/qa/RESULTS.md`). Severity: high (wrong data, data loss, a must
requirement fails), medium (a should requirement fails, or a must works only with a
workaround), low (cosmetic or a small accessibility gap).

## BUG-001: Progress "open workout" link is a small touch target

- **Severity:** low · **State:** fixed in `461f3ed`, retested on the preview (link 44 px) · **Found:** 2026-12-14, run QA-1, TC-012
- **Build and environment:** `c5c684b`, preview address, built-in browser of the Claude
  app, phone-width layout, Hebrew, QA account.
- **Steps:** Progress › any measure card › the link "לפתיחת האימון" (Open workout) under
  the chosen point.
- **Expected:** touch targets at least 44 px (NFR-006).
- **Observed:** the link is 22 px tall (97 px wide), in each of the four measure cards.
  Every other control checked is 44 px or more.
- **Evidence:** focus log in the page (bounding box of each focused element).

## BUG-002: LOG.TXT is not kept when the WORKOUTS folder itself is chosen

- **Severity:** low · **State:** fixed in `461f3ed` (the browser cannot give the app a file outside the chosen folder, so the report now says LOG.TXT was not kept and to choose the watch's drive; e2e test) · **Found:** 2026-12-14, run QA-1, TC-019
- **Build and environment:** `c5c684b`, preview address, QA account; imports by the owner
  in a PC browser.
- **Steps:** Import › choose the `WORKOUTS` folder inside the watch's folder (instead of
  the watch's folder or drive that holds it).
- **Expected:** the import record keeps `WORKOUTS.SUM`, `.REG` and `LOG.TXT` (AC-011,
  REQ-018).
- **Observed:** 2 of the 3 import records have no `LOG.TXT`, although both watch folders
  have one. The import succeeds and says nothing. The workouts and their `.WRK` copies are
  complete.
- **Cause:** `filesToRead` (`app/src/import/importer.ts`) looks for `LOG.TXT` beside the
  `WORKOUTS` folder. When `WORKOUTS` itself is chosen, the browser gives the app only the
  files inside it, so `LOG.TXT` cannot be read. Which folder the owner chose was not
  recorded; this is the only path in the code that leaves `LOG.TXT` out at this size.
- **Confirmed:** the TC-011 import with the `watch2` folder itself chosen kept `LOG.TXT`
  (12,305 bytes) in its import record.
- **Evidence:** the import records read from the signed-in page (TC-019).

## BUG-003: the phone's menu bar scrolls away

- **Severity:** medium · **State:** fixed in `461f3ed`; retested on the owner's phone 2026-12-15, passed (the bar stays at the bottom) · **Found:** 2026-12-15, run QA-1, part C (owner,
  own phone)
- **Build and environment:** `c5c684b`, preview address, the owner's Android phone.
- **Steps:** open any screen longer than the phone's screen (the list, a workout,
  Progress, Settings).
- **Expected:** the bottom bar (Workouts, Progress, Import, Settings) is always on screen,
  as a phone's bottom bar is (`docs/DESIGN.md` §6, "bottom bar on the phone").
- **Observed:** the bar is the last row of the page, so it is seen only after scrolling to
  the end.
- **Cause:** `.nav` is placed in the page grid (`app/src/styles/app.css`) and never held
  to the bottom of the screen.
