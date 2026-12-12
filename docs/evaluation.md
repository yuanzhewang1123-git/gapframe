# Reproduce the checks

All fixtures in this repository are synthetic. These checks measure behavior on known inputs. No adoption, accuracy on a real series, or newsroom time savings are inferred.

## Timing, copy and packaging

Run from the repository root with Node.js 24.

```sh
node --test
node tools/build.mjs
git diff --exit-code -- index.html
node tools/measure.mjs samples/race.json
```

The 72 Node tests include 100 seeded timing traces. For each trace the test computes gaps forward, starts at the final known gap and reconstructs every earlier observation. The expected match is exact to the millisecond. Other cases cover ties, malformed CSV, interrupted windows, penalties, invalid links, project round trips, subtitles, AAC delay estimation, MP4 and MOV sample offsets, the checked-in examples and ZIP checksums.

The four-car fixture yields six possible unordered pairs. The aggregate check exercises all six, three angles per pair and two languages, for 36 generated text checks. The separate scanner considers only neighbours in the final classification and selects three pairs. The first shows SOL moving from 0.376 s behind to 0.812 s ahead of RIV. The second finds a 0.179 s minimum between KAI and AZU.

## Browser

With desktop Chrome installed, run the browser exercise from a clean checkout.

```sh
npm ci --ignore-scripts
npm run test:browser
```

The [test](../tools/browser-check.cjs) opens the bundled HTML from disk. It visits 3 examples × 2 languages × 3 interval lengths × 3 angles × 2 orientations × 2 presentations, or **216 combinations**. It checks for horizontal overflow at 11 widths from 320 to 1540 CSS pixels. It also imports and restores files, checks livery swaps, separate text edits, four distinct shots, the overlay alpha channel, verifies the downloaded text and tests a ZIP without video. It also checks toggling the full mix, the isolated crossing, ties, long gaps and sound-project round trips. It fails on external network requests and page errors.

## Software Canvas

The [benchmark](../tools/poster-benchmark.cjs) runs desktop Chrome headless with `--disable-gpu` and a 1400 × 910 viewport. Each trial opens the local Chinese race story in a fresh browser and records elapsed time from navigation through a downsampled pixel read on the illustrated poster. Browser startup, network and MP4 generation are excluded. The two builds alternate order. The browser suite also checks this path once against a four-second budget.

On one Apple M5 Pro with Chrome 158.0.8127.108, the five trials gave the following results in milliseconds.

| Build | Trial 1 | Trial 2 | Trial 3 | Trial 4 | Trial 5 | Median |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Before](https://github.com/yuanzhewang1123-git/gapframe/commit/6db6165e629e1028729e2f45cd4e438df9e3707b) | 5938 | 5973 | 5935 | 5967 | 5932 | 5938 |
| [Batched lights · v1.1](https://github.com/yuanzhewang1123-git/gapframe/commit/6c6343ea05e81c2f51b94f69289d004a30fda8a4) | 208 | 208 | 244 | 239 | 195 | 208 |

Reproduce with a Git clone containing the baseline commit, desktop Chrome and the pinned test dependencies. Absolute times will vary. This measures one local rendering path and makes no prediction about other devices or internet loading times.

```sh
baseline=$(mktemp -d)
git show 6db6165e629e1028729e2f45cd4e438df9e3707b:index.html > "$baseline/before.html"
git show 6c6343ea05e81c2f51b94f69289d004a30fda8a4:index.html > "$baseline/after.html"
node tools/poster-benchmark.cjs "$baseline/before.html" "$baseline/after.html"
```

## Media

The hardware-dependent checks are separate from CI. Use desktop Chrome with H.264 support, the pinned Playwright dependency and an FFmpeg binary on PATH. The scripts also accept `FFMPEG=/path/to/ffmpeg`. Run `npm run test:media` for all three, or run them separately.

```sh
node tools/sound-check.cjs
node tools/replay-check.cjs
node tools/film-check.cjs
```

- [Direct video](../tools/sound-check.cjs) encodes a 15-second sound edit in both orientations, decodes the tracks with FFmpeg and compares the audio timing with the input. Add `--require-aac` on a machine with an AAC encoder. It also runs with the encoder removed and with an injected configuration failure. In both cases all 720,000 PCM samples must survive.
- [Isolated replay](../tools/replay-check.cjs) checks six combinations of events, languages, aspect ratios and color schemes, then forces the 24 fps fallback. The decoded audio must equal the WAV payload byte for byte. The tool verifies the video frame count and the audio sample count against the signed millisecond plan.
- [Film page](../tools/film-check.cjs) loads the local viewer, checks both languages, both frame sizes, playback, switching and transfer into the editor. A deployed film page URL may be supplied as the first argument. Playback in the automated browser is muted.

A separate local release pass on macOS exported six silent kits and six sound kits. Four cuts cover both languages and orientations. Two more use different paint and burned-in captions. Each video was 15 seconds long with **360 frames at 24 fps**, 1920 × 1080 or 1080 × 1920. The subtitle tracks each had three five-second cues. The six sound MOVs matched their WAV mixes sample for sample. Each mix also equaled the sum of its backing and timing stems. Ten isolated MOVs were compared with their WAV files. Apple’s AVFoundation decoded the files independently of FFmpeg.

The [studio example player](https://yuanzhewang1123-git.github.io/gapframe/docs/watch.html) serves four direct MP4 downloads from the editor. Inspect one with an independent decoder.

```sh
ffmpeg -v error -xerror -i docs/demo.mp4 -f null -
ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=codec_name,width,height,r_frame_rate,nb_read_frames,duration -of default=nw=1 docs/demo.mp4
```

Repeat for a new export. Run `unzip -t` on the downloaded kit, then compare the displayed crossings to [the source note](example.md).

## Film production

The 17 Python tests require NumPy. The published clips can be checked without installing Blender. See [the production notes](../film/README.md) for the optional full render.

```sh
python -B -m unittest discover -s film
python -B film/verify.py
```

These checks cover the cue sheet, 48 fps camera projection, portrait and landscape timing, hold frames, missing title files, indicator colors, frame shifts and tone detection. Each film has 720 frames. The seven film captions and their WebVTT tracks cover the same 15 seconds. After H.264 decoding, the indicator for each car must be neutral one frame before its cue and switch to the right color at the cue. The audio check estimates when each tone occurs after AAC decoding. The 60-second studio walkthroughs are edited screen recordings, with separate chapter captions.

### Can the check catch one misplaced frame?

A release test shifted the picture of the Chinese landscape film by exactly one frame in each direction, kept its original audio and filled the missing frame by holding an endpoint. Both copies still had 720 frames. In both cases the verifier rejected the first crossing at frame 132. The early copy already showed teal on frame 131. The late copy was still neutral on frame 132.

Recreate the late copy locally. The final command should report a marker error at frame 132. A passing test on the unmodified file is the control.

~~~sh
python -B film/verify.py docs/one-lap-zh.mp4
mkdir -p exports
ffmpeg -i docs/one-lap-zh.mp4 \
  -vf 'tpad=start_mode=clone:start=1,trim=end_frame=720,setpts=PTS-STARTPTS' \
  -c:v libx264 -crf 17 -preset ultrafast -pix_fmt yuv420p -c:a copy \
  -movflags +faststart exports/late.mp4
python -B film/verify.py exports/late.mp4
~~~
