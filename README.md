# Gapframe Director

[v2.4.0](https://github.com/yuanzhewang1123-git/gapframe/releases/tag/v2.4.0) · [What's changed](CHANGELOG.md) · [All releases](https://github.com/yuanzhewang1123-git/gapframe/releases)

**Find the pass in a long recording and show how it happened.** Match race footage to lap timing, pick the moments worth telling and let Gapframe cut the video and insert an animated explanation. The recording stays on your device.

[**Cut a recording**](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=video) · [**试剪录像**](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=video) · [**Japan 2025 in 25 seconds**](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=japan&case=watch) · [**日本站互动复盘**](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=japan&case=watch)

[![A fictional race recording cuts to an animated analysis of a pass and reply, then back to the recording](media/previews/Footage-Edit.webp)](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=video)

*Try it without a recording.* Choose **Try sample footage**, tick the exchange and the undercut, then click **Build video**. The fictional 96-second source and its timing are aligned for you. Use the coloured blocks under the result to check each cut.

## Use your own footage

1. **Match the race.** Open a local recording, choose a completed Grand Prix or import matching timing. You can also take a selection from race analysis into the video editor.
2. **Check the start.** The editor can suggest a start from a recording timestamp or a sequence of red lights. A pre-show, an edited break or a late start can shift every clip. Match a known crossing or set the start manually.
3. **Review the pictures.** Timing identifies candidate passes, battles and pit cycles. The broadcaster may be showing a different car or a replay. Check the source, adjust individual in and out points or skip a marker.
4. **Build the edit.** Put the explanation before, inside or after the footage. New animations default to 0.8×. Original sound, footage and narration stay at 1×. Export up to three minutes of video, SRT and a JSON edit list. [Recording and timing guide](director/IMPORT.md#cut-a-local-recording).

**Why did the earlier stop fail?** [Watch 25 seconds](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=japan&case=watch) or [edit the story](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=japan&case=edit) · [打开这段编辑工程](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=japan&case=edit). The offline reconstruction compares verified OpenF1 gaps on laps 19 and 22 with both pit visits. Paths are illustrative. Edit six captions, switch drivers and save a local story. [Check the online archive](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=japan) · [Evidence and project format](director/SUZUKA.md).

[**Choose a real race**](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=real) · [**选择年份和分站**](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=real)

[**Compare two pit stops**](https://yuanzhewang1123-git.github.io/gapframe/strategy.html?lang=en) · [**Analyse a race**](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=analysis) · [**Script to video**](https://yuanzhewang1123-git.github.io/gapframe/?lang=en) · [中文演示](https://yuanzhewang1123-git.github.io/gapframe/strategy.html?lang=zh) · [中文说明](docs/zh.md)

[![Simulated pass and reply. The speed and gear HUD follows FOX and then SKY.](media/previews/Car-HUD.webp)](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=real)

*Simulated preview. FOX takes the position on lap 4. SKY takes it back on lap 5. The car HUD follows the attacker.*

## Build a replay from a completed race

1. Choose a year, then a Grand Prix. **Find moments** reads that race from [OpenF1](https://openf1.org/docs/). Historical coverage starts in 2023 and varies by race.
2. Check **Undercuts**, **Passes** or **Battles**. Open a candidate to see both drivers, the laps and the timing evidence. Try the second pit cycle in Bahrain 2024 or the first stops in Japan 2025.
3. Tick shots across tabs and choose **Build selection**. The optional car HUD requests short speed and gear windows for those shots. Export a 16:9 or 9:16 animation and SRT, or save the project to continue offline.

The cars follow illustrative paths. A pit comparison waits for the later driver's completed out-lap. A change in order alone does not prove a pass on track. [How the clocks, gaps and missing readings work](director/IMPORT.md).

## Can one second cost a place?

[![Two synchronized 3D pit stops. The car released in 2.30 seconds takes the position. One extra second of tyre service costs the other car the move.](media/previews/Pit-duel.gif)](https://yuanzhewang1123-git.github.io/gapframe/strategy.html?lang=en)

Red trails Silver by 1.200 seconds, pits one lap earlier and gains 1.800 seconds on track. Both cars spend 22 seconds driving through the pit lane. Silver's crew takes 2.30 seconds. Change just Red's stationary time and watch the release lights, tyres and order at the rejoin.

| Red's tyre change | Red's entire pit visit | Silver's entire pit visit | Red after both stops |
| ---: | ---: | ---: | --- |
| [2.30 s](https://yuanzhewang1123-git.github.io/gapframe/strategy.html?lang=en&outcome=win) | 24.300 s | 24.300 s | **0.600 s ahead** |
| [3.30 s](https://yuanzhewang1123-git.github.io/gapframe/strategy.html?lang=en&outcome=loss) | 25.300 s | 24.300 s | **0.400 s behind** |

Switch clips at the same frame or [try another stop time](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=pit&outcome=loss&clocks=1). The lane total includes service. A change to service updates the lane total once.

## Find the story in a race

[Open the 22-lap sample](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=analysis) and pick **Exchanges**. FOX gets ahead on lap 4. SKY takes the position back on lap 5. They appear in one two-part replay. **Net swaps** and **Battles** answer different questions about changes that last and cars that stay close.

- Check the original crossings, tyre service and pit-lane time for each car. A missing clock stays blank.
- Compare the order before, during and after a pit cycle. A driver can pass a rival on track and only regain a position they had before stopping.
- Review close finishes, team-mate swaps, short observations and conflicting messages before publication. Unresolved events stay out of automatic edits.
- Download the [fictional timing package](media/examples/Dusk.race.json), or [prepare a historical race locally](director/IMPORT.md). The optional importer can create a single offline HTML editor with the race already loaded.

Event categories overlap. Their sum cannot be used as an overtake count. A pit window shows a change in running order. Tyre effects, strategy intent, penalties and team orders need separate evidence. See the [decision rules](director/README.md#race-analysis).

## More ways to make a clip

| Start with | Try it in your browser |
| --- | --- |
| [Three lines of commentary](media/examples/last-lap.txt) | [Build a sequence](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=script). Change the corner, pass and 38 ms finish. |
| A script with both pit clocks | [Edit the numbers](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=script&input=clocks) or [watch an overcut](media/films/Overcut.mp4). |
| [520 timing rows](media/examples/harbor.csv) | [Watch all four shots](https://yuanzhewang1123-git.github.io/gapframe/?lang=en&demo=race) or [make a 15-second cut](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=scan&limit=15). An unexplained swap on lap 39 stays in review. |
| Several races | [Run a batch export](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=batch). Each race gets its own project, captions, source notes and optional video. [Inspect a sample ZIP](media/Gapframe-Two-Races.zip). |

The studio offers seven shot types, a 3D camera system and a tactical overhead view. Compose 16:9 or 9:16 clips at 720p or 1080p. Export a movie, still, SRT, JSON project or edit kit. **Desktop Chrome is recommended.** Video export requires WebCodecs with H.264 support. A tactical view works without WebGL 2.

## Data and artwork

All bundled timing, practice footage and sample races are **fictional**. The race picker and the Japanese GP feature request historical data directly from OpenF1 when you select a season, load timing or request telemetry. There is no live feed, account, proxy or analytics. The editor keeps the responses in tab memory and processes file imports on your device. A saved real-race project can contain selected timing and telemetry. Review the [OpenF1 usage terms](https://openf1.org/) before sharing or using results commercially.

Race paths, liveries, passing side and vehicle spacing are illustrative. The hosted films include separately synthesized Mandarin narration made with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M). Editable projects exclude the voice track.

## Build and test

Use Node.js 24. From the repository root run the checks below. Browser tests require desktop Chrome.

```sh
npm run check
npm ci --ignore-scripts
npm run test:browser
cd director
npm ci --ignore-scripts
npm run build
npm test
```

From `director/`, `npm run test:cuts` exercises the local video editor and `npm run test:cuts:media` independently decodes that result with FFmpeg and NumPy. `npm run test:practice` runs the sample from the gallery. `npm run test:story` checks playback, seeking, focus changes and recovery with generated responses.

The default browser tests use generated timing. To check the two reference races against the public archive, run `npm run test:archive` from `director/`. For the deployed release use `npm run test:archive -- --pages`. This opt-in check uses OpenF1's free request allowance.

The [Director source](director/source/) includes original Blender geometry, a timing scanner, a frame timeline and a browser video encoder. The self-contained [editor](director/index.html) also works offline. The gallery and comparison use [src/director.html](src/director.html) and [src/strategy.html](src/strategy.html). Run `npm run render:comparison` from `director/` with FFmpeg to recreate the side-by-side preview.

[Classic studio](https://yuanzhewang1123-git.github.io/gapframe/studio.html?lang=en) · [Gap charts and timing tones](docs/classic.md) · [One Lap film](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=en) · [Engineering notes](docs/engineering.md) · [Artwork credits](docs/artwork.md)

The creator defined the audience, scenarios and workflow. Codex assisted with implementation, testing and iteration. This is an independent project with no affiliation to a racing series or team.

GitHub dates record when versions were committed or published. They do not establish when the underlying work was completed.
