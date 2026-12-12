from pathlib import Path
import json
import subprocess
import sys
from tempfile import TemporaryDirectory
from unittest import TestCase

from timing import load_story, sample_pair, fps


class ViewTest(TestCase):
    def make_plan(self, root, *args):
        path = Path(__file__).parent.resolve() / "plan.py"
        run = subprocess.run(
            [sys.executable, "-B", path, *args],
            cwd=root,
            capture_output=True,
            text=True,
        )
        self.assertEqual(run.returncode, 0, run.stderr)
        return json.loads((root / "plan.json").read_text())

    def test_reframe_without_retiming(self):
        with TemporaryDirectory() as d:
            root = Path(d)
            horizontal = self.make_plan(root)
            tracks = {
                f.name: f.read_bytes()
                for pattern in ("*.srt", "*.vtt")
                for f in root.glob(pattern)
            }
            vertical = self.make_plan(root, "--portrait")
            self.assertEqual(horizontal["size"], [1920, 1080])
            self.assertEqual(vertical["size"], [1080, 1920])
            self.assertEqual(horizontal["notes"], vertical["notes"])
            self.assertEqual(len(tracks), 4)
            for name, content in tracks.items():
                self.assertEqual((root / name).read_bytes(), content)
            self.assertLess(vertical["lanes"]["silver"], vertical["lanes"]["red"])
            self.assertLess(horizontal["lanes"]["silver"], horizontal["lanes"]["red"])
            self.assertEqual(len(vertical["frames"]), 720)
            for a, b in zip(horizontal["frames"], vertical["frames"], strict=True):
                for key in (
                    "time",
                    "shot",
                    "n",
                    "hit",
                    "winner",
                    "raw",
                    "started",
                    "both",
                    "clock",
                ):
                    self.assertEqual(a.get(key), b.get(key))

    def test_noses_approach_the_line_from_below_on_phones(self):
        with TemporaryDirectory() as d:
            portrait = self.make_plan(Path(d), "--portrait")
            for key in ("early", "late"):
                for role, tick in sample_pair(load_story(), key).items():
                    i = round(tick * fps / 48000)
                    at = (
                        lambda n: portrait["frames"][n]["nose"][role]
                        - portrait["stripe"]
                    )
                    self.assertGreater(at(i - 1), 0)
                    self.assertLess(at(i + 1), 0)
                    self.assertLess(abs(at(i)), 1.05)
            # Keep both chassis clear of the portrait headlines once the clock freezes.
            for n in (225, 570):
                ends = portrait["frames"][n]["nose"].values()
                self.assertGreater(min(ends), 365)
                self.assertLess(max(ends) + 575, 1625)
