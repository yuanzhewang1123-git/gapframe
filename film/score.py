"""Original synthesizer score and timing tones for the 15-second Gapframe film.
Uses NumPy only. There are no recordings, sampled instruments or voice models.
"""

from pathlib import Path
import numpy as np
from math import pi
import argparse
import wave
from timing import sample_pair, sample_rate, load_story, duration

sr = sample_rate
total = sr * duration
pitch = {"silver": 1174.659, "red": 783.991}
TAU = 2 * pi


def secs(n):
    return np.arange(n) / sr


def samples(t):
    return round(t * sr)


def sinphase(p):
    return np.sin(TAU * p)


def zero():
    return np.zeros((total, 2), dtype=np.float64)


def stereo(v, pan=0):
    pan = np.clip(pan, -1.0, 1.0)
    return np.column_stack((v * np.sqrt(0.5 - 0.5 * pan), v * np.sqrt(0.5 + 0.5 * pan)))


def ramp(x):
    t = np.clip(x, 0, 1)
    return t * t * (3.0 - 2.0 * t)


def avg(x):
    return np.sqrt(np.mean(np.square(x)))


def db(x):
    return 20 * np.log10(max(x, 1e-10))


def gain_db(d):
    return 10 ** (d / 20)


def add(dst, t, clip):
    i = samples(t)
    begin = max(0, i)
    last = min(total, i + len(clip))
    if last > begin:
        dst[begin:last] += clip[begin - i : last - i]


def noise(n, lo, hi, seed=10):
    rng = np.random.default_rng(seed)
    freq = np.fft.rfftfreq(n, 1 / sr)
    weight = (1 - np.exp(-((freq / lo) ** 4))) * np.exp(-((freq / hi) ** 4))
    data = np.fft.irfft(np.fft.rfft(rng.normal(size=n)) * weight, n=n)
    return data / avg(data)


def delay(src, t, level, flip=0):
    off = samples(t)
    result = np.zeros_like(src)
    result[off:] = level * (src[:-off, ::-1] if flip else src[:-off])
    return result


def wet(src, level=1):
    r = np.zeros_like(src)
    for i, (t, a) in enumerate(
        (
            (0.0192, 0.12),
            (0.0319, 0.106),
            (0.0545, 0.129),
            (0.0714, 0.093),
            (0.1014, 0.082),
            (0.1597, 0.066),
            (0.1962, 0.047),
            (0.217, 0.039),
            (0.3046, 0.030),
            (0.408, 0.02),
        )
    ):
        r += delay(src, t, a, i % 2)
    return src + r * level


def soft_limit(x):
    # A unity-slope knee protects inter-sample headroom on the final bus.
    amp = np.abs(x)
    return np.sign(x) * np.where(
        amp < 0.58, amp, 0.58 + 0.36 * np.tanh((amp - 0.58) / 0.36)
    )


def bell(role):
    f = pitch[role]
    t = secs(samples(0.29))
    strike = 1 - np.exp(-t / 0.00068)
    partial = (
        sinphase(f * t) * np.exp(-t / 0.065)
        + 0.36 * sinphase(2.0037 * f * t + 0.07) * np.exp(-t / 0.031)
        + 0.13 * sinphase(2.81 * f * t + 0.2) * np.exp(-t / 0.018)
        + 0.39 * sinphase(0.5 * f * t - 0.08) * np.exp(-t / 0.044)
    )
    click = (
        0.177
        * noise(len(t), 1750, 10500, 177 if role == "silver" else 78)
        * np.exp(-t / 0.0033)
    )
    body = partial + 0.382 * sinphase(
        145 * t + 0.386 * (1 - np.exp(-t * 133))
    ) * np.exp(-t / 0.0136)
    return stereo(
        0.318 * strike * (body + click) * ramp((0.29 - t) / 0.04),
        0.15 if role == "silver" else -0.15,
    )


def cues(story, portrait=False):
    sound = zero()
    for name in ("early", "late"):
        for role, i in sample_pair(story, name).items():
            turn = bell(role)
            sound[i : i + len(turn)] += turn
    # Silver is on the left in the overhead phone composition.
    return sound[:, ::-1] if portrait else sound


def bass_hit(length, root, seed, drive=1):
    t = secs(samples(length))
    env = ramp(t / 0.002) * ramp((length - t) / 0.035)
    boom = sinphase(
        root * t + 1.31 * (1 - np.exp(-t * 58)) + 0.526 * (1 - np.exp(-t * 277))
    )
    voice = np.tanh((boom + 0.31 * sinphase(2.01 * root * t)) * 1.73)
    edge = noise(len(t), 260, 2680, seed) * np.exp(-t / 0.0167) * 0.16
    return stereo((0.81 * voice * np.exp(-t / 0.16) + edge) * env * drive)


def bass_note(f, length):
    t = secs(samples(length))
    env = ramp(t / 0.025) * ramp((length - t) / 0.13)
    body = (
        0.86 * sinphase(f * t)
        + 0.36 * sinphase(2 * f * t + 0.02 * sinphase(4 * t))
        + 0.18 * sinphase(3 * f * t + 0.09)
        + 0.13 * sinphase(6 * f * t)
    )
    return stereo(np.tanh(body) * env * (0.89 + 0.11 * sinphase(1.6 * t)))


def keys(f, length, pan, seed):
    t = secs(samples(length))
    env = ramp(t / 0.009) * ramp((length - t) / 0.19) * np.exp(-t / 0.222)
    mod = 0.306 * np.exp(-t / 0.083) * sinphase(2.005 * f * t)
    partial = (
        sinphase(f * t + mod)
        + 0.219 * sinphase(2.998 * f * t)
        + 0.11 * sinphase(f * 5.003 * t) * np.exp(-t / 0.15)
    )
    click = 0.041 * noise(len(t), 1800, 10780, seed) * np.exp(-t / 0.046)
    return stereo(np.tanh(partial * 0.912 + click) * env, pan)


def pad(notes, length, seed):
    t = secs(samples(length))
    arr = np.zeros((len(t), 2))
    env = ramp(t / 0.56) * ramp((length - t) / 0.76)
    rng = np.random.default_rng(seed)
    for j, f in enumerate(notes):
        for d in (-1, 1):
            offset = rng.random()
            a = f * t * (1 + d * 0.0021) + offset
            drift = 0.029 * sinphase(t * (0.366 + 0.07 * j) + offset)
            signal = (
                sinphase(a + drift)
                + 0.223 * sinphase(2 * a - 2 * drift)
                + 0.104 * sinphase(3 * a + drift)
            )
            arr += stereo(signal * env, (0.58 - 0.059 * j) * d)
    return arr / np.sqrt(len(notes) * 2)


def score():
    # Sparse harmonic motion leaves a quiet space around each timed pair.
    bed = zero()
    ak = [
        (0.0, 49.0),
        (3.75, 58.2705),
        (5.0, 65.406),
        (6.25, 73.416),
        (7.5, 49.0),
        (8.75, 49.0),
        (11.25, 58.2705),
        (12.5, 49.0),
        (13.75, 49.0),
    ]
    for at, f in ak:
        length = 0.86 if at == 8.75 else 1.26
        add(
            bed, at, bass_note(f, length) * (0.074 if at in (0.0, 5.0, 12.5) else 0.041)
        )
    for i, at in enumerate(
        [
            0,
            0.625,
            1.25,
            1.735,
            3.75,
            4.375,
            4.838,
            5.0,
            5.625,
            6.25,
            6.875,
            7.5,
            8.125,
            8.75,
            11.25,
            11.875,
            12.5,
            13.125,
            13.75,
        ]
    ):
        hit = at in (0, 1.735, 5, 8.75, 12.5)
        add(
            bed,
            at,
            bass_hit(0.59, 51.9 if hit else 63.0, 50 + i, 0.307 if hit else 0.133),
        )
    keys_stem = zero()
    for k, (start, ns) in enumerate(
        [
            (0, [196.0, 293.665, 392.0, 174.615]),
            (3.75, [146.832, 195.998, 293.665, 349.228]),
            (
                5.0,
                [
                    196.0,
                    293.665,
                    392.0,
                    466.164,
                    293.665,
                    261.626,
                    349.228,
                    392.0,
                    233.082,
                    293.665,
                    391.995,
                    587.33,
                ],
            ),
            (
                11.25,
                [
                    146.832,
                    195.998,
                    261.625,
                    293.665,
                    195.998,
                    293.665,
                    391.995,
                    0.0,
                    587.33,
                ],
            ),
        ]
    ):
        for j, f in enumerate(ns):
            if not f:
                continue
            at = start + 0.3125 * j
            value = 0.077 if j % 4 == 0 else 0.048
            if at >= 13.75:
                value *= 0.68
            add(
                keys_stem,
                at,
                keys(f, 0.84, 0.402 * np.sin(j * 2.11), k * 100 + j) * value,
            )
    bed += (
        wet(keys_stem, 1.3)
        + delay(keys_stem, 0.46875, 0.235, 1)
        + delay(keys_stem, 0.9375, 0.107)
    )
    for k, (t0, notes, d) in enumerate(
        [
            (-0.16, [97.999, 146.832, 233.082, 293.665], 3.08),
            (3.03, [116.541, 174.614, 261.626, 293.665], 2.87),
            (4.7, [130.812, 195.998, 293.665, 349.228], 2.18),
            (6.17, [146.832, 220.0, 261.626, 391.996], 2.324),
            (7.47, [97.999, 146.832, 293.665, 391.996], 2.453),
            (10.51, [116.541, 174.614, 261.626, 349.228], 2.76),
            (12.037, [97.999, 146.832, 195.998, 293.665, 391.996], 3.131),
        ]
    ):
        add(bed, t0, pad(notes, d, seed=4231 + k) * 0.046)
    # Low metal chatter is timed to the musical grid, ducked under the gates.
    for j in range(93):
        t = j * 0.15625
        if 1.72 < t < 3.6 or 8.67 < t < 11.17 or t > 13.92:
            continue
        u = secs(samples(0.13))
        a = 0.012 if j % 4 == 0 else 0.006
        tap = noise(len(u), 5220, 9930, 907 + j) * np.exp(
            -u / (0.025 if j % 4 == 0 else 0.013)
        )
        add(bed, t, stereo(a * tap * ramp(u / 0.004), 0.4 if j % 2 else -0.4))
    return bed


def whoosh(t0, fast, peak, wide, seed):
    # Broad sweeps bridge the camera cuts. The high part leads the low rumble.
    span = 1.28 * wide
    tau = secs(samples(span))
    t = tau - 0.74 * wide
    env = np.where(t > 0, np.exp(-t / (0.165 * wide)), np.exp(t / (0.184 * wide)))
    hiss = noise(len(t), 510, 7966 if fast else 3225, seed) * (
        0.28 + 0.11 * np.cos(t * 7)
    )
    low = noise(len(t), 45, 334 if fast else 154, seed + 999)
    signal = 0.542 * low + hiss
    out = stereo(
        peak * signal * env * ramp(tau / 0.09) * ramp((span - tau) / 0.073),
        np.tanh(6 * t / max(0.05, wide)) * 0.84,
    )
    return t0 - 0.74 * wide, out


def motion():
    tr = zero()
    for i, t in enumerate((1.75, 5.0, 8.75, 12.5)):
        start, sound = whoosh(t, True, 0.151 if i % 2 else 0.118, 0.76, 400 + i)
        add(tr, start, sound)
    for j, t in enumerate(
        (0.46, 2.739, 3.125, 5.811, 7.234, 8.25, 9.754, 10.561, 13.48)
    ):
        start, sound = whoosh(
            t, False, 0.136 if j in (0, 3, 4, 5, 8) else 0.067, 1.25, 900 + j
        )
        add(tr, start, sound)
    t = secs(total)
    for k in range(2):
        env = np.interp(
            t,
            [
                0,
                0.66,
                1.77,
                3.13,
                4.74,
                5.35,
                8.3,
                8.91,
                10.561,
                12.22,
                12.72,
                14.2,
                15,
            ],
            [
                0.011,
                0.017,
                0.007,
                0.010,
                0.002,
                0.018,
                0.022,
                0.01,
                0.009,
                0.002,
                0.012,
                0.009,
                0,
            ],
        )
        tr[:, k] += env * (
            0.658 * noise(total, 92, 947, k + 117)
            + 0.402 * noise(total, 1740, 8144, k + 146)
        )
    return wet(tr, 0.69)


def motor(start, length, control, gliss, pan, seed, amp):
    """A stylized pulsed engine voice. Pitch is not measured telemetry."""
    t = secs(samples(length))
    u = t / length
    rng = np.random.default_rng(seed)
    curve = np.interp(u, *zip(*control))
    env = np.interp(u, *zip(*gliss))
    env *= ramp(t / 0.042) * ramp((length - t) / 0.097)
    jitter = noise(len(t), 3, 35, seed) * 0.0025 + 0.00072 * noise(
        len(t), 64, 360, seed + 748
    )
    # Partial grouping with a gentle fall in pitch at each simulated shift.
    phase = np.cumsum(curve * (1 + jitter)) / sr
    sound = np.zeros_like(t)
    for harmonic, a in (
        (1 / 6, 0.315),
        (1 / 3, 0.378),
        (0.5, 0.451),
        (2 / 3, 0.246),
        (1, 0.854),
        (4 / 3, 0.275),
        (1.5, 0.173),
        (2, 0.347),
        (3, 0.18),
        (4, 0.109),
        (5, 0.071),
        (6, 0.038),
        (7, 0.024),
    ):
        sound += a * sinphase(
            harmonic * phase
            + rng.random()
            + (0.017 * harmonic) * sinphase(phase / 12 + 0.283)
        )
    grit = noise(len(t), 216, 2020, seed + 41)
    low = noise(len(t), 45, 162, seed + 42)
    intake = noise(len(t), 1210, 6745, seed + 43)
    texture = (0.241 * grit + 0.334 * low + 0.119 * intake) * (
        0.85 + 0.15 * sinphase(phase)
    )
    air = 0.064 * sinphase(np.cumsum(926 + 3.21 * curve) / sr)
    a = np.tanh(0.92 * sound + texture) + air + 0.128 * low
    return start, stereo(a * env * amp, pan[0] + (pan[1] - pan[0]) * ramp(u))


def engines():
    out = zero()
    for seq in [
        (
            -0.11,
            2.23,
            [(0, 391), (0.34, 534), (0.375, 433), (0.86, 587), (1, 541)],
            [
                (0, 0.4),
                (0.22, 1),
                (0.34, 0.94),
                (0.365, 0.38),
                (0.402, 0.65),
                (0.69, 0.91),
                (0.914, 0.56),
                (1, 0),
            ],
            (-0.657, 0.21),
            117,
            0.133,
        ),
        (
            -0.156,
            2.27,
            [(0, 366), (0.61, 519), (0.647, 433), (0.94, 570), (1, 568)],
            [
                (0, 0.33),
                (0.36, 0.65),
                (0.617, 0.778),
                (0.636, 0.32),
                (0.69, 0.555),
                (0.875, 0.652),
                (1, 0),
            ],
            (0.602, -0.112),
            100,
            0.092,
        ),
        (
            4.795,
            4.34,
            [
                (0, 359),
                (0.32, 541),
                (0.34, 428),
                (0.61, 569),
                (0.641, 476),
                (0.868, 596),
                (1, 551),
            ],
            [
                (0, 0),
                (0.14, 0.94),
                (0.31, 0.893),
                (0.336, 0.272),
                (0.372, 0.826),
                (0.61, 1),
                (0.636, 0.24),
                (0.665, 0.73),
                (0.86, 1),
                (0.967, 0.26),
                (1, 0),
            ],
            (-0.51, 0.437),
            655,
            0.158,
        ),
        (
            12.384,
            2.505,
            [(0, 379), (0.311, 497), (0.349, 413), (0.864, 564), (1, 586)],
            [
                (0, 0),
                (0.152, 0.86),
                (0.313, 0.77),
                (0.334, 0.33),
                (0.371, 0.64),
                (0.597, 0.846),
                (0.84, 0.476),
                (1, 0),
            ],
            (-0.46, 0.44),
            860,
            0.116,
        ),
        (
            12.233,
            2.201,
            [(0, 485), (0.344, 555), (0.39, 414), (0.88, 535), (1, 461)],
            [
                (0, 0),
                (0.147, 0.46),
                (0.33, 0.67),
                (0.37, 0.13),
                (0.431, 0.425),
                (0.77, 0.32),
                (1, 0),
            ],
            (0.473, -0.21),
            566,
            0.078,
        ),
    ]:
        add(out, *motor(*seq))
    # Atmospheric pass-by gestures. Chimes are the precise timing markers.
    story = load_story()
    for idx, name in enumerate(("early", "late")):
        points = sample_pair(story, name)
        for j, (which, sample) in enumerate(points.items()):
            t = sample / sr
            amp = 0.08 if which == "silver" else 0.109
            f0 = 531 if j else 494
            add(
                out,
                *motor(
                    t - 0.881,
                    1.704,
                    [
                        (0, f0 * 0.88),
                        (0.36, f0),
                        (0.485, f0 * 0.984),
                        (0.532, f0 * 0.763),
                        (0.671, f0 * 0.673),
                        (1, f0 * 0.572),
                    ],
                    [
                        (0, 0),
                        (0.221, 0.44),
                        (0.47, 0.862),
                        (0.532, 0.63),
                        (0.723, 0.32),
                        (1, 0),
                    ],
                    (-0.862, 0.842),
                    1072 + idx * 17 + j,
                    amp,
                )
            )
    return wet(out, 0.63)


def write(path, x):
    assert np.isfinite(x).all() and np.abs(x).max() <= 1
    v = np.rint(np.clip(x, -1, 1) * 8388607.0).astype("<i4")
    pc = np.ascontiguousarray(v.reshape(-1).view(np.uint8).reshape((-1, 4))[:, :3])
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(3)
        w.setframerate(sr)
        w.writeframes(pc.tobytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--portrait", action="store_true")
    portrait = parser.parse_args().portrait
    dest = Path.cwd() / "sound"
    dest.mkdir(exist_ok=True)
    story = load_story()
    t = secs(total)
    duck = np.ones(total)
    for name in ("early", "late"):
        for role, i in sample_pair(story, name).items():
            dt = t - i / sr
            duck *= 1 - 0.58 * np.exp(-(((dt - 0.045) / 0.121) ** 2))
    taper = (ramp(t / 0.019) * ramp((14.997 - t) / 0.336))[:, None]
    beds = {
        "score": score() * taper * (duck[:, None] * 0.603 + 0.397),
        "motors": engines() * taper * duck[:, None] * 0.796,
        "air": motion() * taper * (duck[:, None] * 0.72 + 0.28) * 0.85,
        "timing": cues(story, portrait),
    }
    musicbed = sum(beds.values())
    mixes = {
        "one-lap": soft_limit(musicbed * 1.979),
        "no-music": soft_limit((musicbed - beds["score"]) * 2.138),
    }
    for name, a in {**beds, **mixes}.items():
        write(dest / (name + ".wav"), a)
        print(
            "%-12s  RMS %+5.1f dBFS   peak %+5.2f dBFS"
            % (name, db(avg(a)), db(np.max(np.abs(a))))
        )


if __name__ == "__main__":
    main()
