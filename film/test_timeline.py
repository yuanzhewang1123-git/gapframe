from unittest import TestCase, main
from pathlib import Path
import json
from timing import load_story, gate, sample_pair, elapsed, shot, duration, fps


class CueCheck(TestCase):
    def setUp(self):
        self.story = load_story()

    def test_source(self):
        self.assertEqual((self.story["early_lap"], self.story["late_lap"]), (46, 47))
        self.assertEqual(
            [self.story[k] for k in ("early", "late", "gain")], [-376, 812, 1188]
        )

    def test_gap_samples(self):
        for name, expected, leading in [("early", 376, "silver"), ("late", 812, "red")]:
            s = sample_pair(self.story, name)
            self.assertEqual(abs(s["red"] - s["silver"]), 48 * expected)
            self.assertEqual(min(s, key=s.get), leading)
            self.assertEqual(min(s.values()) % 1000, 0)

    def test_crossings(self):
        for key in ("early", "late"):
            for which, cue in sample_pair(self.story, key).items():
                t = cue / 48000
                self.assertLess(gate(self.story, key, which, t - 0.001), 0)
                self.assertAlmostEqual(gate(self.story, key, which, t), 0, 7)
                self.assertGreater(gate(self.story, key, which, t + 0.001), 0)
                self.assertEqual(shot(round(t * fps)), key)
                self.assertLess(abs(t - round(t * fps) / fps), 0.00101)

    def test_ramp_only_after_both_cars(self):
        for key in ("early", "late"):
            start = min(sample_pair(self.story, key).values()) / 48000
            gap = abs(self.story[key]) * 0.001
            self.assertEqual(elapsed(self.story, key, start), 0)
            self.assertEqual(
                elapsed(self.story, key, start + gap), abs(self.story[key])
            )
            self.assertEqual(
                elapsed(self.story, key, start + gap + 1.2), abs(self.story[key])
            )
            for which in ("red", "silver"):
                f = lambda x: gate(self.story, key, which, x)
                self.assertAlmostEqual(
                    f(start + gap) - f(start), 2 * (f(start + gap / 2) - f(start)), 7
                )
                self.assertAlmostEqual(f(start + gap + 1), f(start + gap + 1.25))

    def test_duration(self):
        self.assertEqual((fps, duration), (48, 15))
        self.assertEqual(
            [shot(f) for f in (0, 83, 84, 239, 240, 419, 420, 599, 600, 719)],
            [
                "intro",
                "intro",
                "early",
                "early",
                "chase",
                "chase",
                "late",
                "late",
                "cover",
                "cover",
            ],
        )

    def test_malformed_data(self):
        d = json.loads((Path(__file__).parent / "bay.json").read_text(encoding="utf-8"))
        for change in ("missing", "false", "nondemo"):
            item = json.loads(json.dumps(d))
            if change == "missing":
                item["event"]["rows"].pop(-2)
            if change == "false":
                item["event"]["rows"][-2]["gap"] = -999
            if change == "nondemo":
                item["event"]["provenance"] = "upload"
            with self.assertRaises(ValueError):
                load_story(item)


if __name__ == "__main__":
    main()
