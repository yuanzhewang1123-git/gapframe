# Gapframe Classic

**Turn lap timing into a 15-second race story.** Make a video for casual viewers, hear the gap between two cars and give an editor the exact readings behind the headline. The bilingual studio works offline in a single HTML file.

[**Watch One Lap with sound**](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=en) · [**Open the studio**](https://yuanzhewang1123-git.github.io/gapframe/studio.html?lang=en&sound=on) · [看中文短片](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=zh) · [中文编辑器](https://yuanzhewang1123-git.github.io/gapframe/studio.html?lang=zh&sound=on) · [中文指南](zh.md)

[![One Lap. Red goes from 0.376 seconds behind to 0.812 seconds ahead. Watch the 15-second 3D film with sound.](one-lap-cover.webp)](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=en)

[Watch an actual browser export](https://yuanzhewang1123-git.github.io/gapframe/docs/watch.html?lang=en) · [See the vertical cut](https://yuanzhewang1123-git.github.io/gapframe/docs/watch.html?lang=en&view=portrait) · [Inspect the source note](example.md) · [Build the 3D film](../film/README.md) · [Check the tests](https://github.com/yuanzhewang1123-git/gapframe/actions/workflows/check.yml)

All public events, drivers and timing data are fictional. *One Lap* is a separate Blender production built from the same sample. The studio creates graphics and sound in the browser. Open either player to compare their output. With the full repository extracted, open [the local viewer](one-lap.html) in a browser. Its editor links keep the film available offline. The illustrations are independent of the series and teams.

## What does 0.376 seconds sound like?

Try [lap 46](https://yuanzhewang1123-git.github.io/gapframe/studio.html?lang=en&replay=46) and [lap 47](https://yuanzhewang1123-git.github.io/gapframe/studio.html?lang=en&replay=47). Silver plays the higher tone. Red plays the lower one. On the second lap the order reverses.

| [Bay Circuit](../samples/bay.csv) | First at the line | Red’s signed gap |
| --- | --- | ---: |
| Lap 46 | Silver | −0.376 s |
| Lap 47 | Red | +0.812 s |

**Red led by 0.812 seconds. It gained 1.188 seconds in one lap.** The first 0.376 seconds closed the deficit. The other 0.812 seconds put Red ahead. Gapframe computes `812 − (−376) = 1,188` in integer milliseconds and highlights the two source rows. A change in order at the line cannot establish where or why a pass happened.

## Make a cut

[![Gapframe studio with the illustrated story, editable narration, export controls and the lap window. Open this example.](studio.png)](https://yuanzhewang1123-git.github.io/gapframe/studio.html?lang=en&sound=on)

1. **Find stories** scans the fictional four-car Harbor Sprint. Pick a lead change or inspect the 0.179-second gap between KAI and AZU. To work offline, download [studio.html](https://github.com/yuanzhewang1123-git/gapframe/blob/main/studio.html) and open it in desktop Chrome.
2. **Race story** uses color names, two overhead shots and a cover frame. **Lap chart** shows the signed gaps. Adjust the window and end lap, then open **Source check** to inspect the numbers.
3. **Edit** the headline, script and news lead. **Design** selects a credit, a local logo, burned-in captions and paint. Try [Orange and Silver](https://yuanzhewang1123-git.github.io/gapframe/studio.html?style=story&palette=mcl40-w17&sample=ridge&sound=on). Text follows the colors and each pairing keeps its own edits.
4. **Turn on the speaker** beside Play for music, synthesized engines and timing tones. Click **MP4** for a shareable copy, or **Media kit** for editable assets. **Hear the gap** makes a separate insert for one selected crossing.
5. **Save project** keeps the selected readings, language, story and design. Reopen it through **Import → Project** and reselect your logo. Unsaved changes disappear on reload.

<details>
<summary>Watch the 60-second workflow from a four-car result to a finished edit</summary>

[![Edited walkthrough of the Harbor Sprint, including the source check, livery picker and sound controls](walkthrough.gif)](https://yuanzhewang1123-git.github.io/gapframe/docs/walkthrough.mp4)

[English walkthrough](https://yuanzhewang1123-git.github.io/gapframe/docs/walkthrough.mp4) · [中文操作演示](https://yuanzhewang1123-git.github.io/gapframe/docs/walkthrough-zh.mp4)

</details>

## What you can export

| Output | Files |
| --- | --- |
| A 15-second edit | 24 fps H.264 at 1920 × 1080 or 1080 × 1920. The speaker switches between silent MP4 and a cut with sound. |
| A sound mix for editing | The sound-enabled kit includes a PCM MOV when video is selected, a WAV mix and separate backing and tone tracks when there are timing cues. |
| An isolated crossing | A short MOV and a 48 kHz WAV. The two tones use the recorded interval, with simultaneous onsets for a tie. |
| Graphics and text | Full-size poster or chart, transparent lower third, three five-second SRT captions and a Markdown note with the calculation, readings and caveats. |

A full story plays a pair of tones when the gap fits its shot, up to 2.5 seconds. Wider gaps keep their numerical label and omit the tones. Use **Hear the gap** for an uncompressed interval up to 60 seconds. Very short intervals can sound like a single hit.

Direct sound exports use AAC when the browser can encode it and verify synchronization. The fallback is a MOV with the original PCM. H.264 support is required for video. Other assets can be exported without it. The script is editable text. There is no generated voice.

## Bring a timing sheet

Use a [two-column CSV](../samples/bay.csv) for known crossings or a [normalized race JSON](../samples/race.json) to screen neighbouring finishers. The CSV expects 3–201 consecutive lap-end readings in seconds. **Positive means A leads** because the gap is B’s elapsed time minus A’s.

```csv
lap,gap_s
45,-0.845
46,-0.376
47,0.812
48,1.457
```

The scanner estimates gaps from results and lap durations. It checks for interruptions, stops and some penalties. Verify any reconstruction against timing records and decisions before reporting it. The copy checker flags unmatched seconds and explicit laps outside the window. A human editor still needs to check the meaning of a claim.

The application has no account, analytics or live feed. Imports stay in your tab. A downloaded note or project can include selected readings, the supplied source and its link. Use inputs you have permission to process and share. [Three 2026 launch liveries](artwork.md) are independent illustrations on one original model. Team and sponsor marks belong to their respective owners. Four unbranded palettes are also included.

## Build and verify

Run these commands from the repository root with Node.js 24. The core tests and build require no package installation.

```sh
node --test
node tools/build.mjs
git diff --exit-code -- index.html studio.html
node tools/scan.mjs samples/race.json
```

For browser checks, install desktop Chrome, run `npm ci --ignore-scripts` and then `npm run test:browser`. The [workflow](../.github/workflows/check.yml) checks the model, generated HTML and browser behavior. Optional [media checks](evaluation.md) decode real files and compare the audio with the input sample clock.

- [Engineering notes](engineering.md) cover Codex-assisted debugging, a false red flag, a 44 ms audio offset and software rendering.
- [Timing method](method.md) explains the signs, edge cases and limits of a reconstruction.
- [The film pipeline](../film/README.md) builds the camera moves, bilingual titles, music and sound cues for *One Lap*.
- [Reporting exercise](pilot.md) gives creators and journalists a short trial with the fictional examples.
