# Gapframe Director

**Turn a few lines of race commentary into motion graphics you can edit.** Choose a moment, paste a script or let a timing sheet suggest the cuts. The studio runs in a browser and exports locally.

![A three-line script linked to a corner, a pass and an overhead finish](../media/previews/Director.gif)

[Open the standalone studio](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en) · [Try the sample script](source/samples/last-lap.txt) · [Inspect a fictional race](source/samples/harbor.csv)

## See what changes

At 24 frames per second, the interval between frames is 41.7 milliseconds. In the example, Red beats Silver by just **38 milliseconds**. At the finish the camera cuts overhead and slows the action to 1/16 speed. This puts about 0.61 seconds between the two crossings on screen. The displayed margin stays at 0.038 seconds.

Open the hosted editor or save the self-contained index.html file and open it in desktop Chrome. Switch to English with **EN**.

| Start with | Action | Result |
| --- | --- | --- |
| A local recording | [Match a race](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=video), check the start, select incidents and build the edit. | Footage and animated explanations with an SRT and a frame-based JSON edit list. |
| A 25-second pit story | [Load the Japanese GP](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=japan), switch drivers and seek to either stop. | Compare the earlier stop and the eventual gap from the same session. |
| A completed Grand Prix | [Choose a year and race](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=real), review the timing and tick moments from different tabs. | Build the selection with optional speed and gear readings from OpenF1. |
| A single event | Choose **Undercut**. Set the initial deficit to 1.2 seconds. Change pace gain from 1.8 to 0.8. | A lead of 0.600 s becomes a deficit of 0.400 s. The other car leaves the pits ahead. |
| Commentary | Open **Script to shots**, choose **Last lap**, then **Create sequence**. | The editor selects a corner, an overtake and a finish. Edit each shot or add your own voice track. |
| One race | Choose **Scan a race** and use the fictional sample. | Four shots form a 34-second sequence. The unexplained position change on lap 39 stays out. |
| Several races | Choose **Try two races** or load several CSVs, then **Batch export**. Set a per-race limit. | Each race gets its own editable project, SRT, source notes and optional movie in a single ZIP. |

All bundled examples use fictional races, car codes and times. The optional **Real races** picker uses [OpenF1 historical data](https://openf1.org/docs/) on demand. The [archive guide](IMPORT.md) covers timing reconstruction, incomplete sessions and the provider's usage terms. [Classic studio](https://yuanzhewang1123-git.github.io/gapframe/studio.html?lang=en) remains available for gap charts.

## What the editor does

- **Seven events** cover passes, early and late stops, close finishes, corners, slipstream chases and starts. A pass can succeed, be defended, stay level or end before the outcome is known.
- **Three looks** cover night racing, daylight and a tactical plan view. The 3D camera composes both landscape and portrait shots. Clean exports keep the starting lights and animated strategy comparison visible.
- **Script tools** use Chinese and English rules for common actions, colours, driver codes and explicit times. Unmatched lines receive a visible placeholder. Missing numbers remain illustrative. Review the suggested actors, side, lap and result.
- **Sound and captions** use a shared 24 fps timeline. Bring a local recording, fit shot lengths to it, and export separate SRT or burn captions into the picture. Edited settings can update export subtitles without replacing the source text. Voice synthesis is external to the studio.
- **Car HUD** follows one driver through each shot. It reads speed in km/h and the engaged gear from the selected time window. The same overlay draws on the preview, stills and exported movie. Gaps are marked with dashes and synthetic examples carry a simulation label. The project stores available readings for offline replay.
- **Delivery** includes 720p or 1080p video, 16:9 or 9:16 composition, full-HD PNG stills, a JSON project and a ZIP edit kit. Browser H.264 support is needed for movie export. The encoder can use PCM audio in MOV if AAC is unavailable. Without WebGL 2, the editor falls back to a tactical view.

## Race analysis

[Scan Dusk Circuit](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=analysis) or [prepare a completed race locally](IMPORT.md). **Stops** sorts the whole field by service or lane duration. Select a driver to see every visit. **Export findings** saves the evidence as CSV. **Show crossings** provides cumulative times, position, pit markers and signed gaps. Positive means the first named driver is ahead.

| Finding | Evidence and limits |
| --- | --- |
| Pit battle | Start within 4 s and stop 1–6 laps apart. Prefer adjacent rivals. Wider gaps in position require a direct exchange near pit exit and a reversal. An early stop may end ahead, level or behind. |
| Net swap | A change in crossing order, a matching exchange message and two subsequent comparable crossings still ahead. A pass explicitly marked in a CSV can qualify with shorter follow-up. |
| Exchange | Combine a pair's reverse moves within two laps. Two opposing signals on one lap need at least 5 s of separation and a sector crossing between them that confirms the intermediate order. |
| Battle | Adjacent cars, equal stop counts and a gap no larger than 1 s for three or more consecutive crossings. The overlay reports actual gaps. Passing intent and the paths through corners remain unknown. |
| Off-cycle | Show completed stop counts and the order before, during and after the cycle. A pass can restore the previous order. Missing comparable endpoints leave the cycle open. |
| Review | Keep unresolved signals, possible team orders, unusual delays and conflicting pit and track evidence out of automatic edits. Check local cautions and later rulings against independent evidence. |

A race JSON file marks the **in-lap**. Compare at the first shared completed lap after the later car exits. An exchange near that exit belongs to the same window. A pass before pit entry can move the baseline to sector two if both timestamps corroborate it. A tie has no winner. The close-finish filter in this view requires the whole field and a margin up to 120 ms.

## Timing and editorial limits

[The sample CSV](source/samples/harbor.csv) has one row per driver per lap. Supply a single session per file with this exact header. Use simple unquoted fields and decimal seconds with up to three digits after the decimal point.

```csv
session,lap,driver,elapsed_s,pit,pit_loss_s,flag,pass_on
BAY,1,SOL,88.897,0,,G,
BAY,1,RIV,87.697,0,,G,
```

| Column | Interpretation |
| --- | --- |
| `session` and `driver` | Alphanumeric identifiers. Driver codes use 2–8 characters and begin with a letter. |
| `lap` and `elapsed_s` | Positive lap number and elapsed time from the same start to this crossing. Each driver's elapsed time increases. |
| `pit` | Use 1 on the first crossing that includes the stop, otherwise 0. |
| `pit_loss_s` | Optional loss relative to continuing on track. Supply this estimate separately from lane duration. |
| `flag` | G, Y, SC, VSC, RED, PEN or UNK. The scanner uses comparable green-flag windows. |
| `pass_on` | Code of the rival passed, when independently recorded. Leave this empty if only the crossing order is known. |

Append both columns `stationary_s,pit_lane_s` to give the CSV explicit stop clocks. Use seconds on pit rows and leave unavailable readings empty. Stationary service can include repairs. A lane total measures entry through exit and already includes stationary work. The built-in fictional CSV demos add illustrative service clocks. Importing an ordinary eight-column file leaves both readings unknown.

For a script with explicit clocks, [load the two-car example](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=script&input=clocks). Label the stationary and lane values for each car in the same cue. Distinguish time gained on track from a net gain that already includes the pits.

An earlier stop by the car that started behind is an undercut candidate. A later stop is an overcut candidate. The app compares the gap before the first stop to the gap after both stops. It checks adjacent rivals, a maximum six-lap interval, missing crossings and competing pass evidence. Confirm the explanation against footage and timing before using it in reporting. The [strategy reference](https://www.formula1.com/en/latest/article/jolyon-palmers-analysis-singapore-and-the-art-of-undercutting.1NgVyVsZnHTDEA9wi0s5lW) gives background on real race conditions.

For a manual scenario, `final margin = pace gain + pit loss advantage − initial deficit`. A positive margin puts the original chaser ahead. In a scan the net change is observed. Any residual after subtracting pit-loss differences also contains traffic and other effects. Motion, vehicle spacing, passing side and track geometry are illustrative. The software does not reconstruct GPS positions.

Imported files default to **finish excluded**. Only enable the finish when the file includes the actual final crossing. The demo checks the leading pair within one second and requires a complete final field. A crossing result does not incorporate later rulings.

## Run from source

Use Node.js 22 or later and npm. The packaged page needs neither a server nor a package manager. The development checks use Chrome and Playwright.

```sh
npm ci --ignore-scripts
npm run build
npm test
npm run test:browser
npm run test:flat
npm run test:story
npm run test:cuts
npm run test:cuts:media
npm run test:practice
```

The build writes the standalone editor to both `index.html` and `output/Gapframe-Director.html`. The committed example meshes and overhead car renders keep Blender out of the normal build.

### Regenerate the sample suite

The export and gallery commands below use a POSIX shell, desktop Chrome, FFmpeg and Python 3 with NumPy. Set `FFMPEG` to the executable if needed. An optional `VOICE` environment variable supplies your own 17-second audio file to the example workflow. The hosted gallery uses a separately prepared synthetic Mandarin recording from [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) with the [zm_yunjian preset](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231/voices). Web previews use a second H.264 encode for faster streaming. No recording is embedded in the editor.

```sh
npm run test:exports
npm run render:examples
npm run render:hud
python3 scripts/assemble-demo.py
npm run test:media
npm run test:gallery
node scripts/capture-preview.cjs
```

The sample assembly expects Chrome's MP4/AAC path. As with any browser encoder, file bytes can vary by device. For the local gallery, open `output/index.html` after assembling the gallery. Keep all its adjacent folders together.

The cut verification uses Chrome, Python, NumPy and FFmpeg. Set `FFMPEG` if it is outside PATH. The sample starts at the gallery and creates its own video offline. Run `npm run test:practice -- --tall --en --quick --pcm` for the portrait and PCM path. Run `npm run test:story -- --mobile --en --flat` for touch and the fallback view. The optional `--live` flag requests the actual archive only for `test:story`. Use `--playthrough` to measure the full runtime. Keep any `--save` output private.

## Code map

- [cuts.mjs](source/cuts.mjs) maps signed race clocks into local video ranges and a 24 fps edit list. [cut-media.mjs](source/cut-media.mjs) decodes those ranges, mixes the audio and reuses the animation encoder.
- [japan.mjs](source/japan.mjs) checks the evidence for the featured cycle. [japan-frame.mjs](source/japan-frame.mjs) draws the same view for preview and video export.
- [Recording guide](IMPORT.md#cut-a-local-recording) explains offsets, missing frames, pit timing, clip limits and exports.

| Module | Function |
| --- | --- |
| [events.mjs](source/events.mjs) | Timing validation, event inference, bilingual script rules, SRT and the crossing clock |
| [director.mjs](source/director.mjs) | Highlight selection, frame allocation, caption timing and source notes |
| [motion.mjs](source/motion.mjs) and [world.mjs](source/world.mjs) | Vehicle paths, wheel motion, camera selection, projection and procedural lighting |
| [field.mjs](source/field.mjs) and [findings.mjs](source/findings.mjs) | Pairing, timing evidence, pit-cycle context and replay validation |
| [openf1.mjs](source/openf1.mjs) and [archive-ui.mjs](source/archive-ui.mjs) | Archived race selection, bounded requests, cancellation and retry |
| [history.mjs](source/history.mjs) and [timing.mjs](source/timing.mjs) | Full-distance clock reconstruction and shared race-control checks |
| [telemetry.mjs](source/telemetry.mjs) and [hud.mjs](source/hud.mjs) | Driver-specific time windows, sample validation and projected instrument placement |
| [service.mjs](source/service.mjs) and [pit-motion.mjs](source/pit-motion.mjs) | Nested clocks, illustrative service timing, mechanical tyre carriers and rejoin order |
| [pit-scene.mjs](source/pit-scene.mjs) and [strategy.mjs](source/strategy.mjs) | 3D pit lane and tactical plan view |
| [import-race.mjs](scripts/import-race.mjs) | Archive lookup, local cache, conversion and offline HTML creation |
| [batch.mjs](source/batch.mjs) | Independent selection per race, serial video encoding and cancellable ZIP export |
| [aac.mjs](source/aac.mjs) and [mp4.mjs](source/mp4.mjs) | AAC delay measurement, PCM fallback, frame ordering and MP4/MOV assembly |
| [Blender source](source/blender/chassis.py) and [exporter](source/export_cars.py) | Procedural shared open-wheel car, three illustrative liveries, indexed geometry plus a neutral paint option, and four independently rotating wheels |

## Scope and attribution

The creator defined the audience, commentary-first workflow and race scenarios. Codex assisted with implementation, rendering, test design and revisions. The independent car illustrations use simplified launch-style colours and markings. See the [artwork notes and references](https://github.com/yuanzhewang1123-git/gapframe/blob/main/docs/artwork.md). No official footage, game assets or live timing feed are included. Team and sponsor marks belong to their owners. There is no team or series affiliation. Three.js is bundled with its MIT notice in the HTML.
