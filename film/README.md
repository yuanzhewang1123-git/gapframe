# One Lap

[**Watch the 15-second film**](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=en) · [Portrait](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=en&view=portrait) · [中文版](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=zh) · [Open the browser studio](https://yuanzhewang1123-git.github.io/gapframe/?sound=on)

A viewer should be able to tell who crossed first with their eyes closed. Silver has the higher tone. Red has the lower one. Listen to the change between laps 46 and 47, then look at the two cars in the overhead shot.

[![Red and Silver at the fictional Bay Circuit](../docs/one-lap.webp)](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=en)

This folder contains the production code for a specific fictional example. The [standalone editor](../studio.html) uses Canvas and WebCodecs for arbitrary projects. It can create its own [15-second video with sound](https://yuanzhewang1123-git.github.io/gapframe/docs/watch.html?lang=en) without installing Blender, Python or FFmpeg.

## Four cue points

[bay.json](bay.json) is a saved editor project. Its 11 signed readings match [samples/bay.csv](../samples/bay.csv). The [clock](timing.py) finds the consecutive sign change and places the first sound in each shot. The gap sets the other sound. The two shots are edited together, so the interval between laps in the movie has no relation to a lap duration.

| Lap | Car | Seconds in film | Sample at 48 kHz | Nearest frame at 48 fps | Frame offset |
| ---: | --- | ---: | ---: | ---: | ---: |
| 46 | Silver · RIV | 2.750 | 132,000 | 132 | 0 ms |
| 46 | Red · SOL | 3.126 | 150,048 | 150 | −1 ms |
| 47 | Red · SOL | 9.750 | 468,000 | 468 | 0 ms |
| 47 | Silver · RIV | 10.562 | 506,976 | 507 | +0.5 ms |

Both clocks start at zero. The audio intervals are 18,048 and 38,976 samples. Dividing by 48 gives **376 ms and 812 ms**. Red made up the first margin and opened the second, gaining 1,188 ms in one lap.

## How it works

1. [prepare.py](prepare.py) uses [the studio chassis](../tools/chassis.py) to build two Blender files. Each car has four wheel pivots. Their simplified paint schemes follow the [launch references](../docs/artwork.md).
2. [plan.py](plan.py) creates 720 timing records and writes matching SRT and WebVTT files. Each result cue starts at the second sound. The two orientations share the timing and copy.
3. [render.py](render.py) measures each mesh’s frontmost point and animates it through a fixed timing line. The cars keep their lanes. The motion eases to a freeze only after the second crossing. There are 551 unique background frames per orientation. During the holds the titles can keep moving.
4. The opening, tracking shot and cover have separate 9∶16 camera positions. The portrait timing camera looks down the road with Silver on the left and Red on the right. [phone.js](phone.js) uses a dedicated title layout and shares the [text and drawing functions](titles.js) with the wide version.
5. [score.py](score.py) synthesizes the music, engine sweeps, air and two pitched cues in NumPy. It places the attacks by sample index and lowers the backing near each cue. The portrait mix pans the tones toward their lanes. No race recordings, voice models or sampled music are used.
6. [build.py](build.py) validates frame counts, dimensions and the presence of both languages before assembling H.264 video and AAC audio. [verify.py](verify.py) decodes the finished MP4 with FFmpeg, tests the four indicator changes and estimates when each tone occurs.

The cars, lanes and apparent speeds are illustrative. A timing line cannot establish where the order changed, how far apart the cars were or what caused the change. This shot design expects one close reversal from Silver to Red. It rejects an unsuitable project. Use the browser editor for different events and gaps.

## Make a proof first

The reference setup used Python 3.13, `bpy` 5.2.5, NumPy 2.5.5, Node.js 24, desktop Chrome and FFmpeg 7.1 with libx264 and AAC. Run from the repository root. Use an environment with fonts for both simplified Chinese and Latin text. The reference render used macOS fonts. Fonts, rendering hardware and Blender versions can change pixels.

```sh
python3.13 -m venv .venv
. .venv/bin/activate
python -m pip install bpy==5.2.5 numpy==2.5.5
npm ci --ignore-scripts
python -B -m unittest discover -s film
python -B film/build.py
python -B film/build.py --portrait
```

The proof runs use five lower-resolution background renders each. Check the composited PNGs in `exports/proof/` and `exports/proof-portrait/`. Each directory also contains the raw frames, two title layers, model files, sound stems, subtitles and `plan.json`. Set `FFMPEG` to the binary path if FFmpeg is outside your PATH.

## Make both full versions

Allow several gigabytes of working space. Add `--metal` to select a compatible Apple GPU. CPU is the default. Both languages render in each run.

```sh
python -B film/build.py --full
python -B film/build.py --full --portrait
python -B film/verify.py exports/film/one-lap-*.mp4 exports/film-portrait/one-lap-*.mp4
```

Use `--resume` to keep existing raw frames after an interrupted render. Use `--assemble-only` with `--full` when the original raw and title sequences are complete. Keep the same camera, timing and orientation. Choose a fresh `--out` directory when changing the underlying artwork. The builder regenerates the plan, audio and captions each time.

## Check a published clip without rendering

With NumPy and FFmpeg installed, `python -B film/verify.py` checks the four files in [docs/](../docs/). No Blender installation is needed for this check. The verifier samples the narrow bars beside the car names in landscape and the two dots by the line in portrait. It compares the frame immediately before each cue with the expected frame. A light that is early, late or the wrong color fails the check. The sample coordinates are specific to this layout. Keep them in sync with any redesign of the labels. This tests the indicators. Separate geometry tests cover the car noses.

For audio, the verifier correlates a 75 ms reference for each bell with the decoded audio near its expected onset. A weak match, a timing error over eight samples, a wrong frame size or an incomplete 720-frame video fails the check. AAC is lossy, so the measurement is an estimate of synchronization.

The short PCM inserts in the [browser studio](../src/replay.mjs) have a separate, lossless [byte comparison](../tools/replay-check.cjs). Their place in the edit differs from the film. The gap between tones is the same.
