"""Build one cue sheet for the browser graphics, audio and bilingual SRT."""

from pathlib import Path
import json
import argparse
from timing import (
    load_story,
    sample_rate,
    fps,
    duration,
    sample_pair,
    shot,
    elapsed,
    gate,
    held_frame,
    lane,
    lens,
)

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--portrait", action="store_true")
portrait = parser.parse_args().portrait
here = Path.cwd()
s = load_story()
keys = ("early", "late")
notes = {name: sample_pair(s, name) for name in keys}
# See timeview() in render.py for the camera's orthographic frame in metres.
scale, x, y = lens(portrait)
unit = 1920 / scale
forward = -1 if portrait else 1
stripe = 960 - forward * x * unit
lanes = {k: 540 + (y - pos) * unit for k, pos in lane.items()}
plan = {
    "story": s,
    "sampleRate": sample_rate,
    "fps": fps,
    "duration": duration,
    "size": (1080, 1920) if portrait else (1920, 1080),
    "stripe": stripe,
    "lanes": lanes,
    "notes": notes,
    "frames": [],
}
for n in range(fps * duration):
    name = shot(n)
    t = n / fps
    record = {"n": n, "time": t, "shot": name, "raw": held_frame(s, n)}
    if name in keys:
        cue = notes[name]
        record["nose"] = {k: stripe + forward * gate(s, name, k, t) * unit for k in cue}
        record["hit"] = {k: round(i * fps / sample_rate) for k, i in cue.items()}
        record["winner"] = min(cue, key=cue.get)
        record["started"] = n >= min(record["hit"].values())
        record["both"] = n >= max(record["hit"].values())
        record["clock"] = abs(s[name]) if record["both"] else elapsed(s, name, t)
        record["lap"] = s[name + "_lap"]
    plan["frames"].append(record)
for name in keys:
    for k, i in notes[name].items():
        f = plan["frames"][round(i * fps / sample_rate)]
        position = f["nose"][k] - stripe
        assert abs(position) < 1.05
        print(
            name,
            k,
            "     cue",
            i,
            "selected frame",
            f["n"],
            "nose vs gate",
            round(position, 3),
            "pixel",
        )
(here / "plan.json").write_text(json.dumps(plan, separators=(",", ":")))


def srt(ts):
    return f"00:00:{ts//1000:02d},{ts%1000:03d}"


def gap(k):
    return f"{abs(s[k])/1000:.3f}"


a, b, c = map(gap, ["early", "late", "gain"])
l, r = s["early_lap"], s["late_lap"]
for lang, lines in [
    (
        "zh",
        [
            "红车能反超吗？",
            f"第 {l} 圈，听两次过线声。",
            f"银车先过线，红车落后 {a} 秒。",
            f"第 {r} 圈，红车比银车快了 {c} 秒。",
            f"第 {r} 圈末，再听一次。",
            f"红车先过线，领先 {b} 秒。",
            f"红车从落后 {a} 秒到领先 {b} 秒。",
        ],
    ),
    (
        "en",
        [
            "Can Red get ahead?",
            f"Lap {l}. Listen for two timing tones.",
            f"Silver crosses first. Red trails by {a}s.",
            f"On lap {r}, Red is {c}s quicker than Silver.",
            f"End of lap {r}. Listen for the two crossings.",
            f"Red crosses first, {b}s clear of Silver.",
            f"Red went from {a}s behind to {b}s ahead.",
        ],
    ),
]:
    edges = [
        0,
        1750,
        round(max(notes["early"].values()) / 48),
        5000,
        8750,
        round(max(notes["late"].values()) / 48),
        12500,
        15000,
    ]
    text = "\n\n".join(
        f"{idx+1}\n{srt(edges[idx])} --> {srt(edges[idx+1])}\n{line}"
        for idx, line in enumerate(lines)
    )
    (here / f"one-lap-{lang}.srt").write_text(text + "\n", encoding="utf-8")
    web = "\n\n".join(
        f"{srt(edges[idx]).replace(',', '.')} --> {srt(edges[idx + 1]).replace(',', '.')}\n{line}"
        for idx, line in enumerate(lines)
    )
    (here / f"one-lap-{lang}.vtt").write_text(
        "WEBVTT\n\n" + web + "\n", encoding="utf-8"
    )
