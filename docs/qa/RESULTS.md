# WasserLaps test results

Manual and real-project results, per run (`docs/qa/TEST_PLAN.md` §5, §6). Automated results
on the emulators are recorded in `PROJECT_STATUS.md`. Each result names its environment:
emulator results are not evidence for the real project, and the real project is not
evidence for the phone. Results: passed, failed, blocked, not run.

## Run QA-1: stage 5 (ADR-023)

- **Release candidate:** commit `c5c684b` (INC-1..8), built against `wasserlaps`
- **Preview address:** https://wasserlaps--qa-p09ldca1.web.app (Firebase Hosting preview
  channel `qa`, published 2026-12-14 with the owner's go-ahead; expires 2026-12-21 14:01).
  The permanent site `wasserlaps.web.app` is not opened (404 "Site Not Found").
- **Date:** started 2026-12-14

### Start and end

| Step | Who | Result | Notes |
| --- | --- | --- | --- |
| S1 QA account created, UIDs noted | owner | not run | |
| S2 signed in, built-in browser (QA) | owner | not run | |
| S3 signed in, PC browser (QA) | owner | not run | |
| S4 signed in, phone (own account) | owner | not run | |
| E1 signed out everywhere | owner | not run | |
| E2 QA account's data reset in the app; its user document deleted | owner; Claude after the owner's yes | not run | |
| E3 QA account deleted | owner | not run | |
| E4 preview channel removed or expired | Claude, after the owner's yes | not run | |

### Cases

| Case | Requirement | Environment and device | Who | Result | Observed | Evidence | Defect |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Automated checks on the release candidate | §3 | ENV-1 | Claude | passed | typecheck, lint; unit 95 of 95 (with the owner's watch data); rules 16 of 16; e2e 94 of 94 in four runs; real import passed; build | `PROJECT_STATUS.md` | |
| HTTPS and PWA files at the preview address | NFR-002, REQ-014 | ENV-2; Edge for Windows (Playwright, no sign-in) | Claude | passed | `http://` answers 301 to `https://`; HSTS header; manifest (WasserLaps, standalone, icons 192 and 512 load); `sw.js` served with no-cache; deep addresses (`/settings`, old set address) serve the app; in Edge the service worker registers and fills its cache. The built-in browser of the Claude app refuses service workers on any site, so offline and install are tested on the phone (TC-016, TC-017) | curl; Edge check script | |
| TC-001 import counts | AC-001 | ENV-2 | owner | not run | | | |
| TC-002 workout of 09/09/2019 | AC-002 | ENV-2 | Claude | not run | | | |
| TC-003 stroke tabs add up | AC-003 | ENV-2 | Claude | not run | | | |
| TC-004 medley order | AC-004 | ENV-2 | Claude | not run | | | |
| TC-005 yards | AC-005 | ENV-2 | Claude | not run | | | |
| TC-006 language | AC-006 | ENV-3 | owner | not run | | | |
| TC-007 another account | AC-007 | ENV-2 | owner | not run | | | |
| TC-008 PC to phone | AC-008 | ENV-2, ENV-3 | owner | not run | | | |
| TC-009 damaged and rebuilt | AC-009 | ENV-2 | owner | not run | | | |
| TC-010 theme | AC-010 | ENV-2, ENV-3 | Claude, owner | not run | | | |
| TC-011 speed | NFR-004 | ENV-2, ENV-3 | owner | not run | | | |
| TC-012 keyboard | NFR-006 | ENV-2 | Claude | not run | | | |
| TC-013 progress | AC-013 | ENV-2 | Claude | not run | | | |
| TC-014 delete and import again | REQ-016 | ENV-2 | Claude, owner | not run | | | |
| TC-015 CSV in Excel | REQ-015 | ENV-2 | owner | not run | | | |
| TC-016 install on the phone | REQ-014 | ENV-3 | owner | not run | | | |
| TC-017 offline on the phone | ADR-022 | ENV-3 | owner | not run | | | |
| TC-018 forgot password | AC-012 | ENV-2 | owner | not run | | | |
| TC-019 debug copies | AC-011 | ENV-2 | owner | not run | | | |
| TC-020 reset data | AC-014 | ENV-2 | owner | not run | | | |
