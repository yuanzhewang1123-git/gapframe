"""Clock shared by the Bay Circuit illustration and the 48 kHz cue sheet.
The look of the animation is staged. Only the two delays come from timing.
"""

import json
from pathlib import Path

fps = 48
sample_rate = 48000
duration = 15
first = {"early": 132, "late": 468}
speed = 7.25  # illustrative metres per second. No telemetry input.
lane = {"silver": 1.335, "red": -1.335}


def lens(portrait=False):
    """World width or height of the long sensor edge, and camera centre in metres."""
    return (18.9, 0.93, 0.0) if portrait else (15.43, 0.126, 0.553)


def load_story(project=None):
    data = project or json.loads(
        (Path(__file__).parent / "bay.json").read_text(encoding="utf-8")
    )
    event = data["event"]
    rows = event["rows"]
    if (
        event["provenance"] != "demo"
        or event["fromFeed"]
        or (event["a"], event["b"]) != ("SOL", "RIV")
        or data["style"]["palette"] != "sf26-w17"
    ):
        raise ValueError("Use the synthetic red vs silver project.")
    if not all(isinstance(r["gap"], int) and abs(r["gap"]) <= 1_000_000 for r in rows):
        raise ValueError("Milliseconds required.")
    if any(b["lap"] != a["lap"] + 1 for a, b in zip(rows, rows[1:])):
        raise ValueError("Need consecutive crossings.")
    pairs = [(a, b) for a, b in zip(rows, rows[1:]) if a["gap"] < 0 < b["gap"]]
    if len(pairs) != 1:
        raise ValueError("This storyboard shows one change of order.")
    a, b = pairs[0]
    if not all(250 <= abs(r["gap"]) < 870 for r in (a, b)):
        raise ValueError("Camera and sound mix are designed for close readings.")
    return dict(
        early=a["gap"],
        late=b["gap"],
        early_lap=a["lap"],
        late_lap=b["lap"],
        gain=b["gap"] - a["gap"],
    )


def shot(n):
    if not (0 <= n < duration * fps):
        raise ValueError("Frame outside the 15-second film.")
    if n < 84:
        return "intro"
    if n < 240:
        return "early"
    if n < 420:
        return "chase"
    if n < 600:
        return "late"
    return "cover"


def sample_pair(story, key):
    k = first[key] * sample_rate // fps
    diff = story[key] * (sample_rate // 1000)
    return dict(silver=k + max(diff, 0), red=k + max(-diff, 0))


def elapsed(story, key, t):
    return min(abs(story[key]), max(0, round((t - first[key] / fps) * 1000)))


def gate(story, key, which, t):
    # Return the nose position relative to the timing stripe. Only once the
    # second car reaches it do we decelerate the playback to a freeze frame.
    cues = sample_pair(story, key)
    last = max(cues.values()) / sample_rate
    delta = t - last
    if delta > 0:
        ramp = 0.085
        ratio = min(1, delta / ramp)
        t = last + ramp * (ratio - ratio * ratio / 2)
    return speed * (t - cues[which] / sample_rate)


def held_frame(story, n):
    name = shot(n)
    if name not in first:
        return n
    last = max(sample_pair(story, name).values()) / sample_rate
    return min(n, round((last + 0.121) * fps))
