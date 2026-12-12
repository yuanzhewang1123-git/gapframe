"""Assemble the local gallery from real studio downloads and rendered examples.

Run after the full export tests and the examples renderer. No network access.
"""
import os
from pathlib import Path
import shutil
import subprocess
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output"
TMP = ROOT / "tmp"
SRC = ROOT / "source"
FF = os.environ.get("FFMPEG", "ffmpeg")


def copy(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)


def main():
    for name in ("samples", "films", "previews"):
        (OUT / name).mkdir(parents=True, exist_ok=True)
    copy(SRC / "showcase.html", OUT / "index.html")
    for name in ["harbor.csv", "ridge.csv", "last-lap.txt"]:
        copy(SRC / "samples" / name, OUT / "samples" / name)
    for src, dst in [("script", "Last-Lap-17s"), ("short", "Race-15s")]:
        for ext in (".srt", ".mp4", ".gfd.json"):
            copy(TMP / "creator" / (src+ext), OUT / ("samples" if ext.endswith("json") else "films") / (dst+ext))
    kit = TMP / "checked" / "race-kit.zip"
    copy(kit, OUT / "Gapframe-Race-Kit.zip")
    copy(TMP / "batch" / "two-races.zip", OUT / "Gapframe-Two-Races.zip")
    with ZipFile(kit) as z:
        if z.testzip() is not None:
            raise ValueError("Incomplete edit kit")
        for a, b in [
            ("project.gfd.json","samples/Race-34s.gfd.json"),
            ("animation.mp4","films/Race-34s.mp4"),
            ("captions.srt","films/Race-34s.srt"),
        ]:
            (OUT / b).write_bytes(z.read(a))
    for frame in sorted((OUT / "stills").glob("*.png")):
        dest = OUT / "previews" / (frame.stem + ".jpg")
        subprocess.run([
            FF,"-v","error","-y","-i",str(frame),"-vf",
            "scale=768:432:force_original_aspect_ratio=decrease,pad=768:432:(ow-iw)/2:(oh-ih)/2:color=0x16191c",
            "-q:v","2",str(dest)
        ],check=True)
    print("Local gallery assembled from studio exports.")


if __name__ == "__main__":
    main()
