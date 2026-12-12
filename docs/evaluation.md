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

The 50 Node tests include 100 seeded timing traces. For each one it computes the gaps forwards, starts again from the last known gap and reconstructs every earlier observation. The expected match is exact to the millisecond. Other cases cover ties, malformed CSV, interrupted windows, penalties, invalid links, project round trips, subtitles, MP4 sample offsets and ZIP checksums.

The four-car fixture yields six possible unordered pairs. The aggregate check exercises all six, three angles per pair and two languages, for 36 generated text checks. The separate scanner considers only neighbours in the final classification and selects three pairs. The first shows SOL moving from 0.376 s behind to 0.812 s ahead of RIV. The second finds a 0.179 s minimum between KAI and AZU.

## Browser

With desktop Chrome installed, run the browser exercise from a clean checkout.

```sh
npm ci --ignore-scripts
npm run test:browser
```

The [test](../tools/browser-check.cjs) opens the bundled HTML from disk. It visits 3 examples × 2 languages × 3 interval lengths × 3 angles × 2 orientations × 2 presentations, or **216 combinations**. It checks for horizontal overflow at 11 widths from 320 to 1540 CSS pixels. It also imports and restores files, checks livery swaps, separate text edits, four distinct shots, the overlay alpha channel, verifies the downloaded text and tests a ZIP without video. It fails on external network requests and page errors.

## Software Canvas

The [benchmark](../tools/poster-benchmark.cjs) runs desktop Chrome headless with `--disable-gpu` and a 1400 × 910 viewport. Each trial opens the local Chinese race story in a fresh browser and records elapsed time from navigation through a downsampled pixel read on the illustrated poster. Browser startup, network and MP4 generation are excluded. The two builds alternate order. The browser suite also checks this path once against a four-second budget.

On one Apple M5 Pro with Chrome 158.0.8127.108, the five trials gave the following results in milliseconds.

| Build | Trial 1 | Trial 2 | Trial 3 | Trial 4 | Trial 5 | Median |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Before](https://github.com/yuanzhewang1123-git/gapframe/commit/6db6165e629e1028729e2f45cd4e438df9e3707b) | 5938 | 5973 | 5935 | 5967 | 5932 | 5938 |
| Batched lights | 208 | 208 | 244 | 239 | 195 | 208 |

Reproduce with a Git clone containing the baseline commit, desktop Chrome and the pinned test dependencies. Absolute times will vary. This measures one local rendering path and makes no prediction about other devices or internet loading times.

```sh
baseline=$(mktemp -d)
git show 6db6165e629e1028729e2f45cd4e438df9e3707b:index.html > "$baseline/before.html"
node tools/poster-benchmark.cjs "$baseline/before.html" index.html
```

## Media

A local pass in Chrome on macOS exported six media kits. Four cover both languages in both orientations. Two additional samples have burned-in captions and alternate liveries. Each kit included an MP4, poster, overlay, subtitle file and source note. Each clip decoded as a silent H.264 track with **360 frames at 24 fps**, lasting 15 seconds. The horizontal frame measured 1920 × 1080, the vertical frame 1080 × 1920. All six PNG overlays had transparent pixels outside their lower thirds. The subtitle tracks had three five-second cues, and a separate ZIP reader verified each entry.

To inspect the checked-in [example](demo.mp4) with an independent decoder, use FFmpeg and ffprobe.

```sh
ffmpeg -v error -xerror -i docs/demo.mp4 -f null -
ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=codec_name,width,height,r_frame_rate,nb_read_frames,duration -of default=nw=1 docs/demo.mp4
```

To check a new browser export, repeat with its file path and run `unzip -t` on the downloaded kit. Compare the displayed crossings to [the source note](example.md). The CI workflow exercises the browser without requiring a platform video encoder. The walkthrough is edited for time. The four videos on the [public player](https://yuanzhewang1123-git.github.io/gapframe/docs/watch.html) are smaller H.264 encodes of the browser exports. The studio produces the original files locally.
