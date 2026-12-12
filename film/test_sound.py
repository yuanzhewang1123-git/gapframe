import unittest
import numpy as np
from timing import sample_pair, load_story, sample_rate, duration
from score import cues, bell, sr, soft_limit, pitch


class Sound(unittest.TestCase):
    def test_bells_are_clocked_from_actual_observations(self):
        s = load_story()
        stereo = cues(s)
        self.assertEqual(stereo.shape, (duration * sample_rate, 2))
        self.assertEqual(sr, 48000)
        self.assertTrue(np.isfinite(stereo).all())
        self.assertLess(np.abs(stereo).max(), 0.95)
        spans = []
        for k in ("early", "late"):
            pair = sample_pair(s, k)
            order = sorted(pair, key=pair.get)
            for role in order:
                t = pair[role]
                clip = bell(role)
                spans.append((t, t + len(clip)))
                np.testing.assert_allclose(stereo[t : t + len(clip)], clip)
                self.assertTrue(np.abs(stereo[t : t + 40]).max() > 0.004)
                spectrum = np.abs(np.fft.rfft(clip.mean(axis=1), n=sr))
                self.assertAlmostEqual(np.argmax(spectrum), pitch[role], delta=5)
        self.assertEqual([t for t, _ in spans], [132000, 150048, 468000, 506976])
        gap = np.ones(len(stereo), dtype=bool)
        for t, end in spans:
            gap[t:end] = False
        self.assertEqual(np.abs(stereo[gap]).max(), 0)

    def test_phone_tones_follow_the_left_and_right_lanes(self):
        s = load_story()
        front = cues(s)
        phones = cues(s, portrait=True)
        np.testing.assert_array_equal(front, phones[:, ::-1])
        for name in ("early", "late"):
            for role, i in sample_pair(s, name).items():
                amp = np.sum(np.square(phones[i : i + 1000]), axis=0)
                self.assertEqual(int(np.argmax(amp)), 0 if role == "silver" else 1)

    def test_mixed(self):
        s = np.linspace(-5, 5, 10001)
        l = soft_limit(s)
        self.assertTrue(np.all(np.diff(l) >= 0))
        self.assertLessEqual(np.max(np.abs(l)), 1)
        self.assertAlmostEqual(float(l[len(s) // 2]), 0, places=8)


if __name__ == "__main__":
    unittest.main()
