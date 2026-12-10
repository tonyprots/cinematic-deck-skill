"""Measure authored motion time in a capture or reference score. Click holds are excluded."""

import argparse
import json
import math
from pathlib import Path
from statistics import median


def profile(scenes, threshold):
    rows = []
    all_durations = []
    interior_peaks = []
    for index, scene in enumerate(scenes):
        durations = []
        for beat_index, beat in enumerate(scene["beats"], 1):
            duration = beat["seconds"] if "seconds" in beat else beat["dur"]
            if type(duration) not in (int, float) or not math.isfinite(duration) or duration < 0:
                raise ValueError(f"Invalid duration in {scene['id']}, beat {beat_index}")
            durations.append(duration)
        longest = max(durations, default=0)
        rows.append({
            "scene": scene["id"], "beats": len(durations),
            "seconds": round(math.fsum(durations), 2), "longest": longest,
        })
        all_durations.extend(durations)
        if 0 < index < len(scenes) - 1 and durations:
            interior_peaks.append({
                "scene": scene["id"], "beat": durations.index(longest) + 1, "seconds": longest,
            })

    total = math.fsum(all_durations)
    # Stable sort keeps the earlier scene when durations tie.
    three = sorted(interior_peaks, key=lambda take: take["seconds"], reverse=True)[:3]
    top_seconds = math.fsum(take["seconds"] for take in three)
    return {
        "scene_count": len(rows), "beat_count": len(all_durations), "total_seconds": round(total, 2),
        "longest_threshold_seconds": threshold,
        "scenes_with_long_move": sum(row["longest"] >= threshold for row in rows),
        "median_beat_seconds": median(all_durations) if all_durations else None,
        "longest_interior_takes": three,
        "interior_take_share_percent": round(100 * top_seconds / total, 2) if total else None,
        "scenes": rows,
    }


def read_score(path, threshold):
    data = json.loads(path.read_text())
    return profile(data["scenes"] if isinstance(data, dict) else data, threshold)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("capture", type=Path)
    parser.add_argument("--compare", type=Path, help="Optional reference capture or native score")
    parser.add_argument("--long-seconds", type=float, default=8)
    args = parser.parse_args()
    if not math.isfinite(args.long_seconds) or args.long_seconds <= 0:
        parser.error("Use a positive, finite threshold")
    result = read_score(args.capture, args.long_seconds)
    if args.compare:
        result = {"candidate": result, "reference": read_score(args.compare, args.long_seconds)}
    print(json.dumps(result, ensure_ascii=False, indent=2))
