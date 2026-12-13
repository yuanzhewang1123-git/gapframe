# Gapframe Director

[v2.1.2](https://github.com/yuanzhewang1123-git/gapframe/releases/tag/v2.1.2) · [What's changed](CHANGELOG.md) · [All releases](https://github.com/yuanzhewang1123-git/gapframe/releases)

**Turn race commentary and timing sheets into editable racing animations.** Pick a battle, check the numbers, and export a clip with your own narration. The editor runs in your browser.

[**Compare two pit stops**](https://yuanzhewang1123-git.github.io/gapframe/strategy.html?lang=en) · [**Analyse a race**](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=analysis) · [**Script to video**](https://yuanzhewang1123-git.github.io/gapframe/?lang=en) · [中文演示](https://yuanzhewang1123-git.github.io/gapframe/strategy.html?lang=zh) · [中文说明](docs/zh.md)

[![Two synchronized 3D pit stops. The car released in 2.30 seconds takes the position. One extra second of tyre service costs the other car the move.](media/previews/Pit-duel.gif)](https://yuanzhewang1123-git.github.io/gapframe/strategy.html?lang=en)

## Can one second cost a place?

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

All public timing and sample races are **fictional**. The browser processes imports locally and has no live feed, login or analytics. Only the optional command-line importer contacts timing providers. Race paths, liveries, passing side and vehicle spacing are illustrative. The hosted films include separately synthesized Mandarin narration made with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M). Editable projects exclude the voice track.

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

The [Director source](director/source/) includes original Blender geometry, a timing scanner, a frame timeline and a browser video encoder. The self-contained [editor](director/index.html) also works offline. The gallery and comparison use [src/director.html](src/director.html) and [src/strategy.html](src/strategy.html). Run `npm run render:comparison` from `director/` with FFmpeg to recreate the side-by-side preview.

[Classic studio](https://yuanzhewang1123-git.github.io/gapframe/studio.html?lang=en) · [Gap charts and timing tones](docs/classic.md) · [One Lap film](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=en) · [Engineering notes](docs/engineering.md) · [Artwork credits](docs/artwork.md)

The creator defined the audience, scenarios and workflow. Codex assisted with implementation, testing and iteration. This is an independent project with no affiliation to a racing series or team.

GitHub dates record when versions were committed or published. They do not establish when the underlying work was completed.
