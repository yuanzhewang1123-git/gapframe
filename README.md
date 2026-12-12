# Gapframe

**Turn lap timing into a 15-second race graphic and a reporting note you can check.** Choose a battle, edit the copy, and export in English or Simplified Chinese. The studio runs in a single HTML file.

[**Open the studio**](https://yuanzhewang1123-git.github.io/gapframe/) · [中文界面](https://yuanzhewang1123-git.github.io/gapframe/?lang=zh) · [Portrait example](https://yuanzhewang1123-git.github.io/gapframe/?view=portrait&palette=sunset) · [中文指南](docs/zh.md)

[![A recorded walk through the fictional Harbor Sprint, from picking a pair and checking the times to producing a media kit](docs/walkthrough.gif)](docs/walkthrough.mp4)

[Full walkthrough · 34s](docs/walkthrough.mp4) · [Exported clip · 15s](docs/demo.mp4) · [Caption track](docs/demo.srt) · [Source note](docs/example.md) · [Still preview](docs/studio.png)

All bundled events, drivers and timings are fictional. This is an independent post-race tool. It has no live feed, tracking scripts or account requirement.

## Was it a 0.812-second lead or a 1.188-second gain?

Both. In the [Bay Circuit sample](samples/bay.csv), SOL starts lap 47 **0.376 seconds behind** RIV. At the next crossing, SOL is **0.812 seconds ahead**. That makes the single-lap gain `(+0.812) − (−0.376) = +1.188 s`.

A headline, chart and caption can easily mix up these numbers. Gapframe computes them once in integer milliseconds. The source panel highlights both observations and shows the equation. A change of order at the line cannot tell you where or why it happened.

## Try a cut

1. **Find stories** scans the fictional four-car Harbor Sprint. Pick the leaders or look at the 0.179-second margin between KAI and AZU. To work offline, save [index.html](index.html) locally and open it in a browser.
2. Set the window length and change the end lap beside **Story angles**. Hover or tap a crossing. Open **Source check** to inspect the signed gaps and verify a claim.
3. **Edit** the headline, three timed cues and news lead. Times missing from the selected data trigger a review notice. **Design** changes the channel credit, local logo, palette and burned-in captions.
4. **Media kit** puts the selected outputs in one ZIP. **Save project** keeps the current angle, crossings, language and design for later. Reopen it through **Import → Project** and reselect your logo.

| File | In the edit |
| --- | --- |
| `clip.mp4` | Optional 15-second silent H.264 clip at 24 fps, 1920 × 1080 or 1080 × 1920 |
| `chart.png` | Full-resolution chart with the two relevant crossings or closest margin |
| `overlay.png` | Transparent lower third that fits the selected video frame |
| `captions.srt` | Three five-second cues using the same text as the narration |
| `notes.md` | News lead, script, equation, selected readings, caveats and supplied source |

Desktop Chrome was used for video verification. MP4 requires browser H.264 encoding support. If unavailable, leave video unchecked and export the rest of the kit. The narration is editable text, with no recorded voice or music.

## Bring a timing sheet

Use a [two-column CSV](samples/bay.csv) for known crossings, or a [normalized race JSON](samples/race.json) to screen neighbouring finishers. The CSV expects 3–201 consecutive observations in seconds. **Positive means A leads** because the gap is B's elapsed time minus A's.

```csv
lap,gap_s
45,-0.845
46,-0.376
47,0.812
48,1.457
```

The race scanner estimates gaps from results and lap durations. It checks for interruptions, stops and some penalty messages, then suggests up to three different pairs. Verify the finish margin, timing records and decisions before reporting a reconstructed gap. See [inputs, formulas and limits](docs/method.md).

Your imports and edits stay in the current tab. Reloading clears them. Downloads can include the selected readings, source label and any link you supply. Only use material you have permission to use and share.

## Build and verify

Node.js 24 runs the core tests and build without package installation. The checked-in HTML is generated from [src/](src/). Run these commands from the repository root.

```sh
node --test
node tools/build.mjs
git diff --exit-code -- index.html
node tools/scan.mjs samples/race.json
```

For the optional browser suite, install desktop Chrome and run `npm ci --ignore-scripts` followed by `npm run test:browser`. The [workflow](.github/workflows/check.yml) checks the model, reproducible build and browser behavior on pushes and pull requests.

- [Engineering notes](docs/engineering.md) explain how Codex-assisted development surfaced a false red flag and a lost source warning.
- [Reproduce the checks](docs/evaluation.md) covers seeded timing traces, 108 rendered combinations and independent MP4 decoding.
- [Try the reporting exercise](docs/pilot.md) if you make race videos or write recaps.
