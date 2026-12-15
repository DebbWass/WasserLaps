# Swim watch file format

Worked out from the watch's own files only (no app code was read; the one exception is
`WCONFIG.BIN`, below). Verified on six workouts: every total below cross-checks against
the others and against `WORKOUTS.REG` (`python tools/swimwatch.py watchFiles --check`).

All numbers are little-endian. `f32` = IEEE float, `u16`/`u32` = unsigned integers.

## Files on the watch

| file | what it is |
| --- | --- |
| `LOG.TXT` | plain-text event log (startup, swim start/stop, battery) |
| `WCONFIG.BIN` | watch settings, 88 bytes, in clear: weight, age, sex, wrist, pool (see below) |
| `WORKOUTS/WORKOUTS.REG` | plain text: device id, firmware `v1.0.2.1`, one line per workout: `swim, <start>, <id>, <distance>m` |
| `WORKOUTS/WORKOUTS.SUM` | one 140-byte summary per workout |
| `WORKOUTS/<id>.WRK` | one workout: sets and pool lengths |
| `WORKOUTS/<id>.RAW` | raw sensor samples, 29-byte records, not decoded (not needed for an app) |

## Scrambling

Every file starts with a 32-byte header in clear:

| bytes | content |
| --- | --- |
| 0-8 | magic: `swim-sum\0`, `swim-wrk\0` or `swim-raw\0` |
| 9-11 | `ff ff ff` |
| 12-19 | `05 00 00 00 15 00 0a 00` (format version?) |
| 20-31 | device id: the `.REG` first line, as three little-endian u32 |

Each record after the header is XOR-ed with the 18-byte key `34thxnilsdfjoe5fzc`,
**restarting at key byte 0 at the start of every record**:
`plain[i] = data[i] ^ KEY[i % 18]`.

## WORKOUTS.SUM

Header, then 140-byte summary records back to back (no type byte).

## .WRK

Header, then a stream of chunks: **1 type byte in clear**, then the scrambled payload.

| type | payload | meaning |
| --- | --- | --- |
| `0x01` | 140 bytes | summary (running totals; the last one is the final total) |
| `0x00` | 36 bytes | event: a pool length or a set |

The stream is summary, event, summary, event... and ends exactly at the end of the file.

## Summary record (140 bytes)

| offset | type | field |
| --- | --- | --- |
| 0 | 8 ASCII | workout id, e.g. `00000001` |
| 12 | u32 | start time, seconds since 1970. Local wall-clock time stored as if UTC |
| 18 | u16 | number of sets |
| 20 | f32 | total time, s |
| 28 | f32 | rest time, s |
| 32 | f32 | average strokes per length |
| 36 | f32 | total distance, m |
| 40 | u32 | calories (= sum of the four stroke blocks) |
| 44 | f32 | average of event field 28 over all lengths (meaning unknown, see below) |
| 52 | f32 | pool length, m |
| 56 | 4 bytes | unknown flags |
| 60, 76, 92, 108 | 16 bytes each | stroke blocks: freestyle (3), backstroke (5), butterfly (6), breaststroke (4) |

Stroke block: `f32` distance m, `f32` average strokes per length, `f32` swim time s, `u32` calories.

## Event record (36 bytes)

| offset | type | field |
| --- | --- | --- |
| 0 | u16 | kind: 2 = one pool length, 1 = a set (group of lengths) |
| 2 | u16 | set only: number of lengths in the set |
| 4 | f32 | duration, s |
| 8 | f32 | start, seconds from workout start |
| 16 | f32 | strokes (set: average per length) |
| 20 | f32 | distance, m |
| 24 | u8 | unknown |
| 26 | u8 | 0 for a length, 3 for a set |
| 27 | u8 | stroke code: 3 freestyle, 4 breaststroke, 5 backstroke, 6 butterfly; 0 on a set that mixes strokes |
| 28 | f32 | a per-length metric, 2.4 to 3.9; meaning unknown (see below) |

## Cross-checks that hold on all six workouts

- distance = sum of length distances; lengths = distance / pool length
- set count = summary field; lengths per set add up to the length count
- per-stroke distance in the summary = sum of lengths with that stroke code
- set durations add up to total - rest; length durations add up to the per-stroke swim times
  (these two can differ by a few seconds: 6.6 s in workout 3, in the watch's own data)

## Stroke codes

Workout 4 has six 4 x 20 m sets with four different strokes, all in the order 6, 5, 4, 3.
Medley order is butterfly, backstroke, breaststroke, freestyle, so 6 = butterfly,
5 = backstroke, 4 = breaststroke, 3 = freestyle. Code 3 is also the bulk of every workout.

## Swim metrics

Stored by the watch:
- **strokes per length**: event offset 16. Workout average at summary offset 32 and per
  stroke in each stroke block; both are exactly the mean of the lengths. Values of 6 to 10
  per 20 m suggest the watch counts arm cycles on one wrist, not single strokes.

Not stored, computed by `swimwatch.py` from stored fields:
- **SWOLF** = seconds for one length + strokes for that length
- **metres per stroke** = length distance / strokes
- **strokes per minute** = 60 x strokes / seconds for the length

### Event field 28: stroke rate in seconds per stroke cycle (probable)

Summary offset 44 is exactly the mean of this field over the workout's lengths.
Exported as `watch_stroke_rate_s` / `watch_avg_stroke_rate_s`.

The old app's workout screen (see `docs/research/old-app-video.md`) shows four metrics:
avg stroke cycle, avg distance per stroke (yards), avg stroke rate **(s)** and pace.
In that screen distance per stroke is exactly pool length / stroke cycle (25 / 9 = 2.78),
so the app computed it and did not need a stored field. Stroke rate in seconds is the
metric the watch would have to measure.

The data agrees: per length, the field correlates with seconds per stroke (r = 0.44
overall, 0.63 for freestyle and butterfly) and much less with distance per stroke
(r = 0.15 overall, negative for breaststroke and backstroke). Its mean is a little below
duration / strokes (2.84 vs 2.97 s), which fits a sensor that times only the stroking,
without push-off and turn.

Caution: in a 20 m pool, seconds per length (about 22) is close to the pool length in
yards (21.9), so averages alone cannot tell the two apart. Only the per-length
correlation does. An earlier version of this document guessed stroke length in yards.

It is not SWOLF (that would be around 30).

## WCONFIG.BIN (2026-12-15, TASK-041)

88 bytes, not scrambled, no header. Worked out from the old app's settings parser
(`DeviceSettings.settingsFromFinisByteArray` in the FINIS Live 2.0.0 APK, read with the
Android SDK's `dexdump`; it reads the same fields, in the same order, from a Bluetooth
packet) and checked on both watches' files: the two agree on every field below, and the
pool length matches the pool of every workout (20 m). This is the only place the old
app's code was read.

| bytes | content | values |
| --- | --- | --- |
| 0-1 | weight, u16, whole units | in the unit of byte 2 |
| 2 | weight unit | 0 = kg, otherwise lb (the old app: `kg`, `lbs`) |
| 3 | pool length, u8 | in the unit of byte 4 |
| 4 | pool unit, ASCII | `M` metres, `Y` yards |
| 5 | age in years, u8 | |
| 6 | sex, ASCII | `M` male, `F` female (the old app: `M` male, anything else female) |
| 7 | wrist, ASCII | `L` left, `R` right (the old app: `L` left, anything else right) |
| 8-83 | not decoded: watch screens and their data fields (the two watches differ here) | |
| 84-85 | u16, differs between the watches (a check value?) | |
| 86-87 | `cd ab`: end mark | |

In the Bluetooth packet the weight is big-endian at bytes 3-4 and the other fields follow
at 5-10; in the file it is little-endian from byte 0. The lb unit has not been seen on a
watch: the owner's watches use kg.

## Still open

- Confirm event field 28 as stroke rate, e.g. against a workout with a known screen
  from the old app.
- Summary offset 56; event offset 24 (a small integer that differs by stroke:
  backstroke about 4, freestyle 5, breaststroke 6, butterfly 7).
- `.RAW` sensor records; `WCONFIG.BIN` bytes 8-83 (below).

## Second watch and irregularities (2026-12-08)

Data from a second watch (device id `05d8ff393733534b51185514`, firmware v1.0.2.1, nine
workouts, August 2019 to June 2020) now sits in `watchFiles/watch1/`; the first watch's
data moved to `watchFiles/watch2/`. Eight of the nine new workouts pass every cross-check
unchanged, which confirms the format on a second device.

Workout 9 of the second watch (2020-06-02) has two irregularities:

1. **Truncated summary chunk.** At byte 4163 a type `0x01` chunk holds only 36 bytes
   instead of 140; the next chunk starts right after it and the stream continues normally
   to the end. Its 36 bytes look like the start of a summary (workout id, start time,
   `sets = 1`, total 641.9 s), as if the watch began writing a summary and was interrupted.
   The decoder skips it with a warning: a later summary carries the totals.
2. **Inconsistent set records.** Distance, lengths, per-stroke totals and length times are
   all correct, but the set events do not match: one set claims 1 length and covers 2, and
   the last set claims 16 lengths with none before it. Summary says 30 sets; there are 29
   set events.

**Rebuilding sets from lengths:** grouping consecutive lengths whenever the gap between
the end of one and the start of the next is more than 1 s reproduces the watch's own sets
exactly in 13 of the 14 regular workouts (results identical for thresholds 0.5 to 3 s).
Workout 9 rebuilt this way has 29 sets.

A rebuilt set takes its lengths' count, distance, start and mean strokes, and stroke code 0
when its lengths mix strokes (as the watch does). Its duration is the sum of its lengths'
times. The watch's own set duration differs from that sum by a few seconds in five of the
regular sets (the same effect as workout 3's 6.6 s above), so rebuilt durations can be a
little shorter than the watch would have written.

`python tools/swimwatch.py WATCH_DIR --json FILE` writes all of this (summaries, events,
critical and set checks, rebuilt sets, warnings) as the reference for the web app's decoder.
