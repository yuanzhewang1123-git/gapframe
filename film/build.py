"""Recreate the independent Bay Circuit film or just its five key frames.

The studio's everyday exports run entirely in the browser. This optional
production example uses Blender, desktop Chrome, FFmpeg, and a shared clock.
"""

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

from timing import fps, duration

here = Path(__file__).resolve().parent
ffmpeg = os.environ.get("FFMPEG", "ffmpeg")
proofs = (36, 156, 336, 513, 696)


def call(*args):
    subprocess.run([str(k) for k in args], check=True)


def python(name, *args):
    call(sys.executable, "-B", here / name, *args)


def media(*args):
    call(ffmpeg, "-hide_banner", "-v", "error", "-nostdin", "-xerror", "-y", *args)


def render(flags):
    for style in ("sf26", "w17"):
        python(
            "prepare.py",
            "--livery",
            style,
            "--out",
            Path("models") / style,
            "--angle",
            "none",
            "--width",
            3200,
            "--samples",
            64,
            "--save",
        )
    frames = f"0:{duration*fps}" if flags.full else ",".join(map(str, proofs))
    opts = ["--portrait"] if flags.portrait else []
    if flags.metal:
        opts.append("--metal")
    if flags.resume:
        opts.append("--skip")
    python(
        "render.py",
        "--frames",
        frames,
        "--out",
        "raw",
        "--models",
        "models",
        "--width",
        1920 if flags.full else 960,
        "--samples",
        28 if flags.full else 6,
        *opts,
    )
    call("node", here / "paint.cjs", *([] if flags.full else proofs))


def stills(plan):
    w, h = plan["size"]
    for lang in ("zh", "en"):
        for i in proofs:
            base = plan["frames"][i]["raw"]
            media(
                "-i",
                f"raw/{base:04}.png",
                "-i",
                f"type-{lang}/{i:04}.png",
                "-filter_complex",
                f"[0:v]scale={w}:{h}:flags=lanczos,format=rgb24[bg];[bg][1:v]overlay=format=rgb,format=rgb24",
                "-frames:v",
                1,
                f"{lang}-{i:04}.png",
            )


def check_inputs(root, plan):
    """Prevent the image-sequence reader from silently ending on a missing title."""
    if len(plan["frames"]) != duration * fps:
        raise ValueError(f"Expected {duration * fps} frames")
    w, h = plan["size"]
    for i, entry in enumerate(plan["frames"]):
        if entry["n"] != i:
            raise ValueError(f"Missing frame {i}")
        for f in (
            f"raw/{entry['raw']:04}.png",
            f"type-zh/{i:04}.png",
            f"type-en/{i:04}.png",
        ):
            with (root / f).open("rb") as stream:
                header = stream.read(24)
            if (
                header[:8] != b"\x89PNG\r\n\x1a\n"
                or int.from_bytes(header[16:20], "big") != w
                or int.from_bytes(header[20:24], "big") != h
            ):
                raise ValueError(f"Expected a {w} by {h} render at {f}")


def assemble(plan):
    check_inputs(Path.cwd(), plan)
    variant = "portrait-" if plan["size"][0] < plan["size"][1] else ""
    # A shared held frame after each second hit avoids rendering a static
    # camera hundreds of times. The titles continue moving throughout.
    with tempfile.TemporaryDirectory(prefix="plates-", dir=Path.cwd()) as plates:
        for i, entry in enumerate(plan["frames"]):
            source = Path("raw") / f"{entry['raw']:04}.png"
            dest = Path(plates) / f"{i:04}.png"
            try:
                os.link(source, dest)
            except OSError:
                shutil.copyfile(source, dest)
        for lang in ("zh", "en"):
            output = f"one-lap-{variant}{lang}.mp4"
            media(
                "-framerate",
                fps,
                "-i",
                Path(plates) / "%04d.png",
                "-framerate",
                fps,
                "-i",
                f"type-{lang}/%04d.png",
                "-i",
                "sound/one-lap.wav",
                "-filter_complex",
                "[0:v][1:v]overlay=format=rgb:shortest=1,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]",
                "-map",
                "[v]",
                "-map",
                "2:a:0",
                "-map_metadata",
                "-1",
                "-c:v",
                "libx264",
                "-preset",
                "slow",
                "-threads",
                6,
                "-profile:v",
                "high",
                "-level:v",
                "4.2",
                "-crf",
                19,
                "-g",
                fps * 2,
                "-video_track_timescale",
                48000,
                "-colorspace",
                "bt709",
                "-color_primaries",
                "bt709",
                "-color_trc",
                "bt709",
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-ar",
                48000,
                "-movflags",
                "+faststart",
                "-metadata",
                "title=Gapframe | One Lap",
                "-metadata",
                "comment=Fictional event. Illustrative speed and spacing. Synthesized sound.",
                output,
            )
            media("-i", output, "-f", "null", "-")
            print("Decoded", output, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--full", action="store_true", help="Make the complete 15-second bilingual cut"
    )
    parser.add_argument(
        "--portrait",
        action="store_true",
        help="Shoot the 9:16 version with separate camera positions",
    )
    parser.add_argument(
        "--metal", action="store_true", help="Use an available Metal device in Cycles"
    )
    parser.add_argument(
        "--resume", action="store_true", help="Keep already-rendered raw frames"
    )
    parser.add_argument(
        "--assemble-only",
        action="store_true",
        help="Reuse existing raw and title frames",
    )
    parser.add_argument(
        "--out", type=Path, help="Dedicated output directory for this build"
    )
    flags = parser.parse_args()
    orient = ["--portrait"] if flags.portrait else []
    name = ("film" if flags.full else "proof") + ("-portrait" if flags.portrait else "")
    folder = flags.out or (here.parent / "exports" / name)
    folder = folder.resolve()
    if folder in (here, here.parent):
        parser.error("Choose a separate output directory.")
    folder.mkdir(parents=True, exist_ok=True)
    for program in [ffmpeg, "node"]:
        if not shutil.which(program):
            parser.error(f"Could not find {program}. See film/README.md.")
    os.chdir(folder)
    python("plan.py", *orient)
    plan = json.loads(Path("plan.json").read_text(encoding="utf-8"))
    python("score.py", *orient)
    if not flags.assemble_only:
        render(flags)
    stills(plan)
    if flags.full:
        assemble(plan)
    print("Saved to", folder)


if __name__ == "__main__":
    main()
