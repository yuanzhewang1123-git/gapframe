#!/usr/bin/env python3
"""Decode Director's local example exports using Python 3, NumPy and FFmpeg.

Run with python3 scripts/verify-media.py. Set FFMPEG to an executable path
when ffmpeg is outside PATH. No browser, network, ffprobe or project modules
are used. The default report is tmp/verify-media.json.
"""

import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
import wave
import zipfile

import numpy as np


BASE = Path(__file__).resolve().parents[1]
FPS, HZ = 24, 48000
WIDE, TALL = (1920, 1080), (1080, 1920)
# Independent expectations. A cut that loses a frame and rewrites its SRT
# accordingly must still fail this check.
SECONDS = {
    "Cornering": 5, "Defense-Vertical": 6, "Finish-Vertical": 6,
    "Last-Lap-17s": 17, "Lights-Out": 7, "Overcut": 14, "Overtake": 6,
    "Race-15s": 15, "Race-34s": 34, "Slipstream": 5, "Undercut": 14,
}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def decode(path, *args):
    result = subprocess.run(
        [os.environ.get("FFMPEG") or "ffmpeg", "-nostdin", "-hide_banner",
         "-nostats", "-loglevel", "info", "-xerror", "-i", str(path),
         *args, "pipe:1"],
        stdin=subprocess.DEVNULL, capture_output=True, timeout=120,
    )
    check(result.returncode == 0, "FFmpeg decode failed for " + path.name)
    return result.stdout, result.stderr.decode("utf-8", errors="replace")


def check_video(path, size, seconds, codec):
    # Observe native resolution and PTS before shrinking decoded frames
    # for motion analysis. Never ask FFmpeg to create or duplicate frames.
    raw, log = decode(
        path, "-map", "0:v:0", "-vf",
        "showinfo=checksum=0,scale=96:54:flags=area,format=gray",
        "-fps_mode", "passthrough", "-f", "rawvideo",
    )
    streams = log.split("Stream mapping:")[0]
    check("Video: h264" in streams, "expected AVC video")
    check(re.findall(r"Audio:\s+(\w+)", streams) == ([codec] if codec else []),
          "unexpected audio stream count or codec")
    config = re.search(r"config in time_base:\s*(\d+)/(\d+), frame_rate:\s*(\d+)/(\d+)", log)
    check(config, "missing native frame clock")
    a, b, num, den = map(int, config.groups())
    check(num == den * FPS and den > 0, "unexpected frame rate")
    rows = re.findall(r"n:\s*(\d+)\s+pts:\s*(-?\d+)[^\n]*?\bs:(\d+)x(\d+)\b", log)
    count = int(seconds * FPS)
    check(count == seconds * FPS, "non-integral video frame count")
    check(len(rows) == count and len(raw) == count * 96 * 54, "unexpected decoded frame count")
    for i, row in enumerate(rows):
        index, pts, w, h = map(int, row)
        check((w, h) == size, "unexpected frame size")
        check(index == i and pts * a * FPS == i * b, "discontinuous video PTS")
    frames = np.frombuffer(raw, dtype=np.uint8).reshape(count, -1).astype(np.float32)
    contrast = float(frames.std(axis=1).min())
    changes = np.abs(np.diff(frames, axis=0)).mean(axis=1)
    moving = int(np.count_nonzero(changes > 0.25))
    check(contrast > 4, "blank or near-uniform video frame")
    check(moving >= count // 10 and changes.max() > 1, "little or no motion")
    return {"size": list(size), "fps": FPS, "frames": count,
            "moving_transitions": moving, "min_luma_std": round(contrast, 2)}


def boxes(buffer, wanted):
    """Walk only the small, 32-bit boxes emitted by Director's own muxer."""
    offset = 0
    while offset < len(buffer):
        length, kind = struct.unpack_from(">I4s", buffer, offset)
        check(8 <= length <= len(buffer) - offset, "invalid media box size")
        if kind == wanted:
            yield buffer[offset + 8:offset + length]
        offset += length


def box(buffer, kind):
    values = list(boxes(buffer, kind))
    check(len(values) == 1, "missing or duplicate " + kind.decode("ascii"))
    return values[0]


def track_lengths(file_data, seconds, codec):
    """Check presentation duration independently of decoded AAC padding."""
    movie = box(memoryview(file_data), b"moov")
    timebase, duration = struct.unpack_from(">II", box(movie, b"mvhd"), 12)
    check(timebase == FPS and duration == seconds * FPS, "movie duration mismatch")
    tracks = list(boxes(movie, b"trak"))
    check(len(tracks) == 1 + bool(codec), "unexpected track count")
    for track in tracks:
        check(struct.unpack_from(">I", box(track, b"tkhd"), 20)[0] == duration,
              "track presentation duration mismatch")
    if not codec:
        return 0
    audio = tracks[1]
    clock, count = struct.unpack_from(">II", box(box(audio, b"mdia"), b"mdhd"), 12)
    check(clock == HZ, "audio sample rate mismatch")
    if codec == "aac":
        entries, ticks, delay, rate = struct.unpack_from(">IIiI", box(box(audio, b"edts"), b"elst"), 4)
        check(entries == 1 and ticks == duration and 0 <= delay <= 4096 and rate == 65536,
              "unexpected AAC edit list")
        count -= delay
    padding = count - seconds * HZ
    check(0 <= padding < (1024 if codec == "aac" else 1), "invalid padding or audio duration")
    return padding


def check_audio(path, seconds, padding):
    pcm, log = decode(path, "-map", "0:a:0", "-af", "ashowinfo", "-c:a", "pcm_s16le", "-f", "s16le")
    info = re.findall(r"\bn:\s*(\d+)\s+pts:\s*(-?\d+)[^\n]*?channels:(\d+)[^\n]*?"
                      r"\brate:(\d+)\s+nb_samples:(\d+)", log)
    total = 0
    for i, row in enumerate(info):
        index, pts, channels, rate, samples = map(int, row)
        check((index, pts, channels, rate) == (i, total, 1, HZ), "discontinuous or unexpected audio")
        total += samples
    expected = int(seconds * HZ)
    check(expected == seconds * HZ, "non-integral audio sample count")
    # Depending on FFmpeg version, the final AAC packet may be trimmed by
    # the demuxer or delivered with its remaining sub-packet padding.
    check(total * 2 == len(pcm) and expected <= total <= expected + padding,
          "decoded audio length mismatch")
    signal = np.frombuffer(pcm, dtype="<i2")[:expected].astype(np.float64) / 32768
    rms = float(np.sqrt(np.mean(signal ** 2)))
    check(rms > 1e-4, "silent audio stream")
    return signal, {"hz": HZ, "samples": expected, "decoded_samples": total,
                    "padding_samples": padding, "rms": round(rms, 6)}


def check_subtitles(path, seconds):
    def stamp(text):
        h, m, s, ms = map(int, re.fullmatch(r"(\d\d):([0-5]\d):([0-5]\d),(\d{3})", text).groups())
        return (h * 3600 + m * 60 + s) * 1000 + ms

    parts = re.split(r"\n\s*\n", path.read_text(encoding="utf-8-sig").strip())
    end = 0
    for number, cue in enumerate(parts, 1):
        lines = cue.splitlines()
        check(len(lines) >= 3 and lines[0] == str(number) and "".join(lines[2:]).strip(),
              "empty or malformed SRT cue")
        start, stop = map(stamp, lines[1].split(" --> "))
        check(start == end and stop > start, "SRT cue gap or overlap")
        check(abs(stop * FPS - round(stop * FPS / 1000) * 1000) <= FPS / 2, "SRT off frame boundary")
        end = stop
    check(end == seconds * 1000, "subtitle endpoint mismatch")
    return {"cues": len(parts), "end_ms": end}


def compare_audio(reference, decoded):
    """Normalized correlation at three windows. Positive offset means late audio."""
    radius = 4096
    length = 4 * HZ  # include active sound before the frozen finish
    offsets = {}
    starts = (radius, (len(reference) - length) // 2, len(reference) - length - radius)
    for label, start in zip(("head", "middle", "tail"), starts):
        x = reference[start:start + length]
        y = decoded[start - radius:start + length + radius]
        x = x - x.mean()
        n = 1 << (len(x) + len(y) - 2).bit_length()
        raw = np.fft.irfft(np.conj(np.fft.rfft(x, n)) * np.fft.rfft(y, n), n)[:2 * radius + 1]

        def rolling(values):
            cumulative = np.concatenate(([0.0], values.cumsum()))
            return cumulative[length:] - cumulative[:-length]

        energy = rolling(y * y) - rolling(y) ** 2 / length
        check(np.min(energy) > 1e-8 and x @ x > 1e-8, "insufficient waveform in " + label)
        norm = raw / np.sqrt((x @ x) * energy)
        k = int(np.argmax(norm))
        lag, score = k - radius, float(norm[k])
        check(score > 0.9 and lag == 0, f"{label} audio offset {lag} samples, correlation {score:.6f}")
        offsets[label] = {"offset_samples": lag, "correlation": round(score, 6)}
    return offsets


def check_kit(output, digest, audio):
    with zipfile.ZipFile(output / "Gapframe-Race-Kit.zip") as z:
        check(z.testzip() is None, "ZIP checksum error")
        check(hashlib.sha256(z.read("animation.mp4")).hexdigest() == digest, "kit video mismatch")
        check(z.read("captions.srt") == (output / "films/Race-34s.srt").read_bytes(), "kit SRT mismatch")
        with wave.open(io.BytesIO(z.read("mix.wav")), "rb") as wav:
            check((wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) == (HZ, 1, 2),
                  "unexpected WAV format")
            reference = np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2").astype(np.float64)
    check(len(reference) == len(audio), "WAV duration mismatch")
    return {"mp4_identical": True, "srt_identical": True,
            "waveform": compare_audio(reference / 32768, audio)}


def verify(root):
    output = root / "output"
    films = output / "films"
    check({f.stem for f in films.glob("*.mp4")} == set(SECONDS), "unexpected MP4 inventory")
    jobs = [(films / (stem + ".mp4"), TALL if stem.endswith("-Vertical") else WIDE, sec, "aac")
            for stem, sec in SECONDS.items()]
    optional = [(root / "tmp/creator/fallback.mov", (1280, 720), 6, "pcm_s16le"),
                (root / "tmp/checked/no-audio.mp4", TALL, 17, None)]
    result = {"films": {}, "optional": {}, "kit": {}}
    for path, size, seconds, codec in jobs + optional:
        extra = path.parent != films
        if extra and not path.exists():
            continue
        try:
            file_data = path.read_bytes()
            digest = hashlib.sha256(file_data).hexdigest()
            padding = track_lengths(file_data, seconds, codec)
            movie = check_video(path, size, seconds, codec)
            movie.update(seconds=seconds, sha256=digest, audio=None)
            if codec:
                audio, details = check_audio(path, seconds, padding)
                movie["audio"] = {"codec": codec, **details}
            if not extra:
                movie["subtitles"] = check_subtitles(path.with_suffix(".srt"), seconds)
            if path.name == "Race-34s.mp4":
                result["kit"] = check_kit(output, digest, audio)
            result["optional" if extra else "films"][path.name] = movie
            print(f"{path.name}   {movie['frames']} frames   {seconds}s   {codec or 'silent'}")
        except Exception as exc:
            raise RuntimeError(f"{path.name} — {exc}") from exc
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=BASE, help="project directory containing output/")
    parser.add_argument("--report", type=Path, help="JSON report, default <root>/tmp/verify-media.json")
    args = parser.parse_args()
    report = args.report or args.root / "tmp/verify-media.json"
    report.parent.mkdir(parents=True, exist_ok=True)
    try:
        result = verify(args.root)
    except Exception as exc:
        report.write_text('{"passed": false}\n', encoding="utf-8")
        print("FAILED", exc, file=sys.stderr)
        return 1
    report.write_text(json.dumps({"passed": True, **result}, indent=2) + "\n", encoding="utf-8")
    print("PASS", len(result["films"]), "films,", len(result["optional"]), "additional encodings")
    print("Kit sync", result["kit"]["waveform"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
