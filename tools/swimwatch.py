"""Read workout files from the swim watch and export them as CSV.

Usage:
    python swimwatch.py WATCH_DIR OUT_DIR      export workouts.csv, sets.csv, lengths.csv
    python swimwatch.py WATCH_DIR --check      decode and cross-check, export nothing

WATCH_DIR is the folder copied from the watch (it holds WORKOUTS/).
The file format is described in docs/FORMAT.md. Standard library only.
"""
import csv
import datetime as dt
import os
import struct
import sys

KEY = b"34thxnilsdfjoe5fzc"
HEADER = 32
CHUNK_SIZES = {0x01: 140, 0x00: 36}  # chunk type -> payload size
# From six 4x20 m medley sets in workout 4, all in the order 6,5,4,3 = fly, back, breast, free.
STROKES = {3: "freestyle", 4: "breaststroke", 5: "backstroke", 6: "butterfly"}
STROKE_BLOCKS = (3, 5, 6, 4)  # stroke code held by summary blocks 0..3


def unscramble(payload):
    return bytes(x ^ KEY[i % len(KEY)] for i, x in enumerate(payload))


def f32(b, o):
    return struct.unpack_from("<f", b, o)[0]


def u16(b, o):
    return struct.unpack_from("<H", b, o)[0]


def u32(b, o):
    return struct.unpack_from("<I", b, o)[0]


def read_header(b, magic):
    if not b.startswith(magic):
        raise ValueError(f"not a {magic.decode()} file")
    return {"device_id": b[20:32].hex()}


def parse_summary(p):
    """A 140-byte workout summary (in WORKOUTS.SUM and as running totals in .WRK)."""
    ts = u32(p, 12)
    s = {
        "workout": p[0:8].decode("ascii"),
        # The watch stores local wall-clock time as if it were UTC.
        "start": dt.datetime(1970, 1, 1) + dt.timedelta(seconds=ts),
        "sets": u16(p, 18),
        "total_s": f32(p, 20),
        "rest_s": f32(p, 28),
        "avg_strokes_per_length": f32(p, 32),
        "distance_m": f32(p, 36),
        "calories": u32(p, 40),
        "watch_stroke_rate_avg": f32(p, 44),  # mean of the per-length watch_stroke_rate
        "pool_m": f32(p, 52),
        "by_stroke": {},
    }
    for k, code in enumerate(STROKE_BLOCKS):
        o = 60 + 16 * k
        s["by_stroke"][code] = {
            "distance_m": f32(p, o),
            "avg_strokes_per_length": f32(p, o + 4),
            "swim_s": f32(p, o + 8),
            "calories": u32(p, o + 12),
        }
    return s


def parse_event(p):
    """A 36-byte event: kind 2 = one pool length, kind 1 = a set (a group of lengths)."""
    return {
        "kind": "length" if u16(p, 0) == 2 else "set",
        "lengths": u16(p, 2) if u16(p, 0) == 1 else 1,
        "duration_s": f32(p, 4),
        "start_s": f32(p, 8),
        "strokes": f32(p, 16),
        "distance_m": f32(p, 20),
        "stroke_code": p[27],
        "watch_stroke_rate": f32(p, 28),  # seconds per stroke cycle, measured by the watch (docs/FORMAT.md)
    }


def read_sum(path):
    b = open(path, "rb").read()
    read_header(b, b"swim-sum")
    return [parse_summary(unscramble(b[i:i + 140])) for i in range(HEADER, len(b), 140)]


TRUNCATED_SUMMARY = 36  # seen once (watch 05d8..., workout 9): a summary cut off after 36 bytes


def _next_ok(b, j):
    """True if offset j is the end of the file or starts a chunk of a known type."""
    return j == len(b) or (j < len(b) and b[j] in CHUNK_SIZES)


def read_wrk(path, warnings=None):
    b = open(path, "rb").read()
    read_header(b, b"swim-wrk")
    i, summary, events = HEADER, None, []
    while i < len(b):
        t = b[i]
        if t not in CHUNK_SIZES:
            raise ValueError(f"{path}: unknown chunk type {t:#x} at byte {i}")
        size = CHUNK_SIZES[t]
        if t == 0x01 and not _next_ok(b, i + 1 + size) and _next_ok(b, i + 1 + TRUNCATED_SUMMARY):
            # The watch sometimes writes a summary that stops after 36 bytes; the stream
            # goes on normally after it. A later summary carries the totals, so skip it.
            if warnings is not None:
                warnings.append(f"{os.path.basename(path)}: truncated summary chunk at byte {i} skipped")
            i += 1 + TRUNCATED_SUMMARY
            continue
        p = unscramble(b[i + 1:i + 1 + size])
        i += 1 + size
        if t == 0x01:
            summary = parse_summary(p)  # the last one is the final total
        else:
            events.append(parse_event(p))
    return summary, events


def load(watch_dir, warnings=None):
    wdir = os.path.join(watch_dir, "WORKOUTS")
    sums = {s["workout"]: s for s in read_sum(os.path.join(wdir, "WORKOUTS.SUM"))}
    workouts = []
    for name in sorted(os.listdir(wdir)):
        if name.upper().endswith(".WRK"):
            summary, events = read_wrk(os.path.join(wdir, name), warnings)
            workouts.append({"id": name[:8], "summary": sums.get(name[:8], summary), "events": events})
    return workouts


def check(watch_dir, workouts):
    problems = 0
    reg = {}
    reg_path = os.path.join(watch_dir, "WORKOUTS", "WORKOUTS.REG")
    if os.path.exists(reg_path):
        for line in open(reg_path, encoding="ascii", errors="replace"):
            parts = [x.strip() for x in line.split(",")]
            if len(parts) == 4:
                reg[parts[2]] = (parts[1], parts[3])
    for w in workouts:
        s, ev = w["summary"], w["events"]
        lengths = [e for e in ev if e["kind"] == "length"]
        sets = [e for e in ev if e["kind"] == "set"]
        checks = {
            "distance = sum of lengths": abs(sum(e["distance_m"] for e in lengths) - s["distance_m"]) < 0.5,
            "lengths = distance / pool": len(lengths) == round(s["distance_m"] / s["pool_m"]),
            "set count matches": len(sets) == s["sets"],
            "lengths in sets add up": sum(e["lengths"] for e in sets) == len(lengths),
            # Set times add up to total - rest; length times add up to the per-stroke swim
            # times. The two can differ by a few seconds (workout 3: 6.6 s) in the watch's own data.
            "set time = total - rest": abs(sum(e["duration_s"] for e in sets) - (s["total_s"] - s["rest_s"])) < 1,
            "length time = per-stroke swim time": abs(sum(e["duration_s"] for e in lengths)
                                                      - sum(v["swim_s"] for v in s["by_stroke"].values())) < 1,
            "avg strokes/length = mean of lengths":
                abs(sum(e["strokes"] for e in lengths) / len(lengths) - s["avg_strokes_per_length"]) < 0.01,
            "avg stroke rate = mean of lengths":
                abs(sum(e["watch_stroke_rate"] for e in lengths) / len(lengths) - s["watch_stroke_rate_avg"]) < 0.01,
            "per-stroke distance matches": all(
                abs(sum(e["distance_m"] for e in lengths if e["stroke_code"] == c) - v["distance_m"]) < 0.5
                for c, v in s["by_stroke"].items()),
        }
        if w["id"] in reg:
            when, dist = reg[w["id"]]
            checks["matches WORKOUTS.REG"] = (s["start"].strftime("%Y-%m-%d %H:%M:%S") == when
                                              and f"{s['distance_m']:.0f}m" == dist)
        bad = [k for k, ok in checks.items() if not ok]
        problems += len(bad)
        print(f"{w['id']}  {s['start']:%Y-%m-%d %H:%M}  {s['distance_m']:6.0f} m  "
              f"{len(lengths):3} lengths  {len(sets):2} sets  "
              + ("all checks OK" if not bad else "FAILED: " + ", ".join(bad)))
    return problems


def export(workouts, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "workouts.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["workout", "start", "distance_m", "pool_m", "lengths", "sets", "total_s", "rest_s",
                    "swim_s", "calories", "avg_strokes_per_length", "avg_swolf", "watch_avg_stroke_rate_s"]
                   + [f"{STROKES[c]}_m" for c in STROKE_BLOCKS])
        for x in workouts:
            s = x["summary"]
            lens = [e for e in x["events"] if e["kind"] == "length"]
            w.writerow([x["id"], f"{s['start']:%Y-%m-%d %H:%M:%S}", f"{s['distance_m']:.0f}", f"{s['pool_m']:.0f}",
                        sum(e["kind"] == "length" for e in x["events"]), s["sets"], f"{s['total_s']:.1f}",
                        f"{s['rest_s']:.1f}", f"{s['total_s'] - s['rest_s']:.1f}", s["calories"],
                        f"{s['avg_strokes_per_length']:.2f}",
                        fmt(sum(derived(e)["swolf"] for e in lens) / len(lens) if lens else None),
                        f"{s['watch_stroke_rate_avg']:.3f}"]
                       + [f"{s['by_stroke'][c]['distance_m']:.0f}" for c in STROKE_BLOCKS])
    for kind, fname in (("set", "sets.csv"), ("length", "lengths.csv")):
        with open(os.path.join(out_dir, fname), "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["workout", "n", "start_s", "duration_s", "distance_m", "lengths", "strokes_per_length",
                        "stroke", "swolf", "m_per_stroke", "strokes_per_min", "watch_stroke_rate_s"])
            for x in workouts:
                n = 0
                for e in x["events"]:
                    if e["kind"] != kind:
                        continue
                    n += 1
                    m = derived(e)
                    w.writerow([x["id"], n, f"{e['start_s']:.2f}", f"{e['duration_s']:.2f}", f"{e['distance_m']:.0f}",
                                e["lengths"], f"{e['strokes']:.2f}", STROKES.get(e["stroke_code"], e["stroke_code"]),
                                fmt(m["swolf"]), fmt(m["m_per_stroke"]), fmt(m["strokes_per_min"], 1),
                                f"{e['watch_stroke_rate']:.3f}"])


def derived(e):
    """Metrics the watch does not store but that follow from what it does store.
    For a set, strokes is already per length, so everything is per average length."""
    per_len_s = e["duration_s"] / e["lengths"]
    per_len_m = e["distance_m"] / e["lengths"]
    k = e["strokes"]
    return {
        "swolf": per_len_s + k,  # seconds + strokes for one length
        "m_per_stroke": per_len_m / k if k else None,
        "strokes_per_min": 60 * k / per_len_s if per_len_s else None,
    }


def fmt(v, digits=2):
    return "" if v is None else f"{v:.{digits}f}"


def main(argv):
    if len(argv) != 3:
        print(__doc__)
        return 2
    warnings = []
    workouts = load(argv[1], warnings)
    for w in warnings:
        print("warning:", w)
    if argv[2] == "--check":
        return 1 if check(argv[1], workouts) else 0
    export(workouts, argv[2])
    print(f"exported {len(workouts)} workouts to {argv[2]}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
