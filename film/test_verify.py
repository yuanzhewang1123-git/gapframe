from unittest import TestCase
import numpy as np
from verify import detect
from score import bell


class EncodedTiming(TestCase):
    def test_delayed_cue_can_be_measured_on_a_noisy_background(self):
        n = 7000
        signal = np.random.default_rng(902).standard_normal(30000) * 0.017
        tone = bell("red").mean(axis=1)
        signal[n + 48 : n + 48 + len(tone)] += tone
        self.assertEqual(detect(signal, "red", n), n + 48)

    def test_no_timing_estimate_from_silence(self):
        with self.assertRaisesRegex(ValueError, "tone"):
            detect(np.zeros(20000), "silver", 6500)

    def test_picture_requires_a_neutral_then_lit_marker_on_the_right_frames(self):
        from verify import check_marker

        for role, color in [("red", [255, 81, 91]), ("silver", [88, 234, 219])]:
            pair = np.empty((2, 8, 4, 3), dtype=np.uint8)
            pair[0] = [121, 135, 157]
            pair[1] = color
            check_marker(pair, role)
            for broken in (pair[[1, 1]], pair[[0, 0]], pair[::-1]):
                with self.assertRaisesRegex(ValueError, "marker"):
                    check_marker(broken, role)

    def test_a_marker_cannot_light_in_the_other_cars_color(self):
        from verify import check_marker

        pair = np.zeros((2, 8, 4, 3), dtype=np.uint8)
        pair[1] = [255, 81, 91]
        with self.assertRaisesRegex(ValueError, "marker"):
            check_marker(pair, "silver")
