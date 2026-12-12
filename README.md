# Gapframe Director

**Turn race commentary into editable animation.** Paste a script, pick a moment or scan a timing sheet. Make a clip with your own voice, captions and camera angles, directly in your browser.

[**Watch the 17-second demo**](https://yuanzhewang1123-git.github.io/gapframe/?lang=en) · [**Edit the script**](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=script) · [**Scan a race**](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=scan) · [中文演示](https://yuanzhewang1123-git.github.io/gapframe/?lang=zh) · [中文说明](docs/zh.md)

[![Red chases Silver out of a corner, pulls alongside and crosses the finish line in an overhead shot. Click to watch with sound.](media/previews/Director.gif)](https://yuanzhewang1123-git.github.io/gapframe/?lang=en)

> Red follows Silver through the final corner. Red pulls out on the right and gets ahead. At the line, just 38 milliseconds separate them.

At 24 frames per second, that finish would take less than one frame. Director switches to an overhead camera and slows the crossing to 1/16 speed. Viewers get about 0.61 seconds to see the two noses cross. The timing label still reads **0.038 s**.

## Try a story

| Start with | Try this in your browser | What to look for |
| --- | --- | --- |
| [Three lines of commentary](media/examples/last-lap.txt) | [Build a sequence](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=script) | The script becomes a corner, a pass and a close finish. Change the winner or the margin. |
| A pit strategy | [Edit an undercut](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&example=Undercut) or [an overcut](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&example=Overcut) | Change the gain or pit loss and see which car rejoins ahead. |
| [520 rows of timing](media/examples/harbor.csv) | [Watch the full cut](https://yuanzhewang1123-git.github.io/gapframe/?lang=en&demo=race) or [make a 15-second edit](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=scan&limit=15) | The sample yields four publishable candidates. The unexplained swap on lap 39 stays out for review. |
| Two race files | [Try batch export](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=batch) · [Download the example ZIP](media/Gapframe-Two-Races.zip) | Each race gets a separate project, captions, source notes and optional video. |

The studio has seven event types, a 3D camera system and a tactical overhead view. Compose 16:9 or 9:16 clips at 720p or 1080p. Export a movie, frame, SRT, JSON project or edit kit. **Desktop Chrome is recommended.** Movie encoding needs WebCodecs with H.264 support. The plan view works without WebGL 2.

## What the evidence supports

The examples use **fictional races and timing**. Imported files are processed in the browser. There is no live feed, login or analytics. English and Chinese script rules suggest shots for the editor to review. The curves, liveries, passing side and vehicle spacing are illustrative.

A change of order alone cannot establish an on-track pass. The scanner checks the pass field, flags, missing readings and both stops before classifying a change. Early and late stops are strategy hypotheses that still need editorial verification. See the [input format, decision rules and rendering notes](director/README.md).

## Build and test

Use Node.js 24. Run the following from the repository root. The first command uses only the standard library. The browser checks use desktop Chrome.

```sh
npm run check
npm ci --ignore-scripts
npm run test:browser
cd director
npm ci --ignore-scripts
npm run build
npm test
```

The [Director source](director/source/) includes original Blender geometry, a timing scanner, an editable frame timeline and a browser video encoder. The self-contained [editor](director/index.html) also works offline. The Pages gallery uses [src/director.html](src/director.html) and the checked-in [sample media](media/). The 17-second demo uses separately synthesized Mandarin narration. Bring a recording to voice your own edit.

[Classic studio](https://yuanzhewang1123-git.github.io/gapframe/studio.html?lang=en) · [Gap charts and timing tones](docs/classic.md) · [One Lap film](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=en) · [Engineering notes](docs/engineering.md) · [Artwork credits](docs/artwork.md)

The creator defined the audience, scenarios and workflow. Codex assisted with implementation, testing and iteration. This is an independent project, with no affiliation to a racing series or team.
