# Old app: what the walk-through video shows

Source: "FINIS Live (Mobile Application Walk-Through)", FINIS Swim, YouTube,
https://www.youtube.com/watch?v=9wB57HhEKuI (about 4 minutes, 2016, no narration,
on-screen captions). Watched on 2026-12-08. Reference only: nothing from it (logo,
names, artwork, wording) goes into our app.

## Overall

The mobile app was a companion to the watch ("Swimsense Live") and to a web
"dashboard account". It synced the watch over Bluetooth and showed workouts.

## Screens, in the order shown

| # | screen | content |
| --- | --- | --- |
| S1 | Splash | app name, "mobile application" |
| S2 | Login | email, password, Submit, "Forgot your password?", Create an account. Logs into the web dashboard account |
| S3 | Device management (home) | list of paired watches: name (e.g. "Swimsense Live 0023"), battery %, last sync date and time, a gear button per watch, an owner icon; "+ Pair new device" at the bottom |
| S4 | Device settings | MAC address, device name, wrist (left / right), pool size (e.g. 25 yd), gender, weight (lbs), age, device stats (which stats the watch shows, e.g. "2 stats"), privacy (Everyone), Delete device. Note: "settings are only editable on your Swimsense Live device" |
| S5 | Side menu | user name and email, Device management, Support, Logout |
| S6 | Support | Create a case, FAQ, Contact |
| S7 | Find device | Bluetooth scan list: "Please select the device you would like to pair with" |
| S8 | Authenticate device | enter the 12-digit MAC address printed on the watch, Continue |
| S9 | Device settings (pairing step) | "Almost there!": weight, age, device stats, privacy, Continue |
| S10 | Device sync | the watch with a sync button; "Please sync your device"; battery, "Not synced" |
| S11 | Workout list | grouped by month (July 2016, June 2016); each row: date and time, lengths, calories, duration (e.g. Jul 19 6:29 AM, 40, 134, 25:02) |
| S12 | Workout detail | date heading with next/previous arrow; chart metric picker; pool size (25 yd); bar chart per set, colour per stroke, dashed average line; x axis switch Time / Distance; stroke tabs Global / Free / Back / Breast / Fly; stats below |
| S13 | Chart metric picker | Pace (s/100 y), Avg. stroke cycle, Avg. distance/stroke (y), Avg. stroke rate (s) |

## Workout detail stats (S12)

| label | Global tab | Breast tab |
| --- | --- | --- |
| Active time | 15:28 | (hidden by hand) |
| Distance (y) | 1000 | |
| Pace (s/100 y) | 92.78 | |
| Avg. stroke cycle | 9 | 10 |
| Avg. dist. per stroke (y) | 2.78 | 2.50 |
| Avg. stroke rate (s) | 4.17 | 2.61 |

Checks: pace = active time / distance x 100 = 928 / 1000 x 100 = 92.8.
Distance per stroke = pool / stroke cycle: 25 / 9 = 2.78, 25 / 10 = 2.50. So the app
computed distance per stroke; it was not a stored measurement.

## What this means for our app

- Everything we need for S11 to S13 is in the watch files (`docs/FORMAT.md`).
- Account, login, cloud, support and social/privacy screens belonged to the company's
  service and are not needed for a personal offline app.
- Pairing and sync went over Bluetooth; our data comes from the watch's files instead.
