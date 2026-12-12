"""Check the four light changes in the finished picture and tones in its AAC.

Use from the repository root with Python, NumPy and FFmpeg. An estimate by
correlation is a synchronization check, not a lossless waveform comparison.
"""

from pathlib import Path
import argparse
import os
import re
import subprocess
import numpy as np

from score import bell
from timing import duration, fps, sample_rate, load_story, sample_pair

ffmpeg = os.environ.get("FFMPEG", "ffmpeg")


def detect(signal, role, expected):
    """Locate a 75 ms mono reference in a window around its planned sample."""
    size = 3600
    r = 1400
    source = signal[expected - r : expected + r + size]
    needle = bell(role).mean(axis=1)[:size]
    cross = np.correlate(source, needle, mode="valid")
    pos = int(np.argmax(cross))
    local = source[pos : pos + size]
    factor = np.linalg.norm(local) * np.linalg.norm(needle)
    if not factor or cross[pos] / factor < 0.53:
        raise ValueError(f"Could not identify the {role} tone around {expected}")
    return expected - r + pos


def decode(movie, *options):
    p = subprocess.run(
        [ffmpeg, "-nostdin", "-hide_banner", "-xerror", "-i", str(movie), *options],
        capture_output=True,
    )
    if p.returncode:
        raise ValueError(p.stderr.decode(errors="replace")[-1024:])
    return p.stdout, p.stderr.decode(errors="replace")


def check_marker(pair, role):
    """The car's indicator should switch from neutral to its color on cue."""
    # The unlit graphics are nearly neutral. Red and teal have opposite
    # R-G signs, with ample separation after H.264 chroma subsampling.
    rgb = np.mean(pair, axis=(1, 2))
    before, at = (rgb[:, 0] - rgb[:, 1]) * (1 if role == "red" else -1)
    if abs(before) > 50 or at < 90:
        raise ValueError(f"{role} marker has wrong timing or color ({before:.1f}, {at:.1f})")


def verify_picture(movie, portrait, story):
    events = sorted(
        (round(sample * fps / sample_rate), role)
        for shot in ("early", "late")
        for role, sample in sample_pair(story, shot).items()
    )
    frames = [k for n, _ in events for k in (n - 1, n)]
    filters = ["select='" + "+".join(f"eq(n,{k})" for k in frames) + "'"]
    # These are the actual tag centers from titles.js and phone.js, independent
    # of the generated frame plan. Rotate the portrait so its two dots share
    # a column, then read four pixels across rather than all eight full frames.
    if portrait:
        filters.append("transpose=clock")
        col, rows = 865, {"silver": 113, "red": 966}
    else:
        col, rows = 1855, {"silver": 443, "red": 775}
    filters.extend(["format=rgb24", f"crop=4:1080:{col - 2}:0:exact=1"])
    raw, _ = decode(
        movie,
        "-an",
        "-vf",
        ",".join(filters),
        "-fps_mode",
        "passthrough",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "pipe:1",
    )
    strips = np.frombuffer(raw, dtype=np.uint8).reshape(len(events), 2, 1080, 4, 3)
    for (n, role), pair in zip(events, strips, strict=True):
        y = rows[role]
        try:
            check_marker(pair[:, y - 4 : y + 4], role)
        except ValueError as error:
            raise ValueError(f"{movie.name}, frame {n}: {error}") from error
    return [n for n, _ in events]


def inspect(movie):
    stats, log = decode(
        movie, "-map", "0:v:0", "-progress", "pipe:1", "-f", "null", "-"
    )
    frames = int(re.findall(r"^frame=(\d+)", stats.decode(), re.M)[-1])
    size = "1080x1920" if "portrait" in movie.name else "1920x1080"
    if (
        frames != duration * fps
        or f"{fps} fps" not in log
        or size not in log
        or "Video: h264" not in log
        or "Audio: aac" not in log
        or f"{sample_rate} Hz, stereo" not in log
    ):
        raise ValueError(f"Unexpected media properties for {movie}")
    pcm, _ = decode(
        movie,
        "-map",
        "0:a:0",
        "-f",
        "f32le",
        "-ac",
        "1",
        "-ar",
        str(sample_rate),
        "pipe:1",
    )
    signal = np.frombuffer(pcm, dtype="<f4")
    # Some decoders expose the remaining samples of the last AAC packet.
    if not duration * sample_rate <= len(signal) < duration * sample_rate + 1024:
        raise ValueError(f"Unexpected AAC length for {movie}")
    story = load_story()
    hits = verify_picture(movie, "portrait" in movie.name, story)
    delays = []
    for angle in ("early", "late"):
        planned = sample_pair(story, angle)
        found = {k: detect(signal, k, t) for k, t in planned.items()}
        measured = found["silver"] - found["red"]
        drift = max(abs(found[k] - planned[k]) for k in planned)
        if drift > 8 or abs(measured - story[angle] * (sample_rate // 1000)) > 8:
            raise ValueError(f"{angle} cue mismatch at {movie}: {found} vs {planned}")
        delays.append(f"{measured:+d} samples (max offset {drift})")
    print(movie.name, size, frames, "frames", "lights", hits, *delays, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", type=Path, nargs="*")
    files = parser.parse_args().files
    if not files:
        docs = Path(__file__).resolve().parent.parent / "docs"
        files = [
            docs / f"one-lap-{shape}{lang}.mp4"
            for shape in ("", "portrait-")
            for lang in ("zh", "en")
        ]
    for file in files:
        inspect(file)
