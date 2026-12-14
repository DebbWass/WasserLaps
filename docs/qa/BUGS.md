# WasserLaps defects

Found in stage 5 (`docs/qa/RESULTS.md`). Severity: high (wrong data, data loss, a must
requirement fails), medium (a should requirement fails, or a must works only with a
workaround), low (cosmetic or a small accessibility gap).

## BUG-001: Progress "open workout" link is a small touch target

- **Severity:** low · **State:** open · **Found:** 2026-12-14, run QA-1, TC-012
- **Build and environment:** `c5c684b`, preview address, built-in browser of the Claude
  app, phone-width layout, Hebrew, QA account.
- **Steps:** Progress › any measure card › the link "לפתיחת האימון" (Open workout) under
  the chosen point.
- **Expected:** touch targets at least 44 px (NFR-006).
- **Observed:** the link is 22 px tall (97 px wide), in each of the four measure cards.
  Every other control checked is 44 px or more.
- **Evidence:** focus log in the page (bounding box of each focused element).
