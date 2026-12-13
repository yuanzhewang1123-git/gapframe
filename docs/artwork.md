# Race story artwork

The [studio](https://yuanzhewang1123-git.github.io/gapframe/?style=story) uses three pre-rendered views of an original open-wheel chassis. Each livery is a separate rendering of that chassis. A small camera script combines the cars with a moving road, lighting, titles and timing in Canvas. All assets ship inside the HTML. The editor does not fetch a car photograph, load a game asset or need Blender at runtime.

## Launch references

These are independent illustrations of the 2026 launch designs. The car geometry, lettering, decals and color boundaries are simplified. The timing samples and driver codes are fictional. A selected design does not associate the sample with a real team, driver or result. Team and sponsor marks belong to their respective owners. There is no affiliation or endorsement.

| Design | Side view from the model | Design reference |
| --- | --- | --- |
| Ferrari SF-26 | ![Scarlet body with a white cockpit surround and dark wings](../src/sf26-side.webp) | [SF-26 launch gallery](https://www.formula1.com/en/latest/article/gallery-check-out-every-angle-of-ferraris-2026-f1-car.7HdOPtJJwN5VHJ8XAWVtuS) |
| McLaren MCL40 | ![Papaya and anthracite panels with four-color rims](../src/mcl40-side.webp) | [McLaren launch and overhead views](https://www.mclaren.com/racing/formula-1/2026/mcl40-launch/) |
| Mercedes W17 | ![Silver nose, black body and turquoise stripe](../src/w17-side.webp) | [Mercedes launch and design details](https://www.mercedesamgf1.com/news/mercedes-amg-f1-2026-challenger-w17-revealed) |

In **Design**, pick a livery for each color role. Choosing the other driver's livery exchanges the pair. For an illustration without team or sponsor graphics, choose one of the four original palettes. The studio keeps the driver's color in sync with the narration, timing labels and chart. Read the [source note](example.md) to check the driver and livery mapping.

## What the viewer sees

- **0–5 seconds.** A fixed lane for each color, a timing stripe and the opening lead. In portrait the cars face up. In landscape they face right.
- **5–10 seconds.** A side view with the time one car gained over the selected interval. For a closest-gap story this shot uses the closest recorded margin instead.
- **10–15 seconds.** The closing crossing, followed by a cover frame. The two cars keep their lanes between the first and final overhead views. A change of order does not locate the pass. An equal reading never selects a winner. A closest-gap cover refers to the closest recorded lap, which may be earlier than the final lap.

Car separation has no distance scale. Speed streaks and wheel rotation are visual effects. The [timing model](../src/model.mjs) only observes gaps at the line. No speed, positioning or trajectory is reconstructed.

## Two sound treatments

The [browser export](https://yuanzhewang1123-git.github.io/gapframe/docs/watch.html?lang=en) uses a fixed timing stripe and individually moving cars for the timed overhead shots. The same scenes run in the editor. If a gap would exceed 2.5 seconds the original illustrated comparison stays on screen without the two tones. The isolated timing insert can stretch to accommodate gaps up to 60 seconds.

The [3D film](../film/README.md) uses new Cycles renders, a four-wheel rig for each car, separate portrait lenses and an independently composed stereo mix. Its shot boundaries differ from the browser edit. Both use the same two readings.

## Rebuild the optional artwork

The normal `node tools/build.mjs` build uses the checked-in WebP files. To explore the underlying 3D work, [chassis.py](../tools/chassis.py) builds the body from cross-sections, models the steering and suspension layout, projects lettering onto curved panels and renders orthographic views under softboxes. The neutral body's red channel is recolored locally by the editor. A launch livery uses its pre-rendered paint boundaries and decals.

The reference renders used Python 3.13, Blender's Python package `bpy==5.2.5`, Cycles on CPU, a transparent film and the Khronos PBR Neutral color transform. Run from the repository root in a scratch environment. GPU, denoiser and Blender version differences can change pixel values.

```sh
python3.13 -m venv .venv
. .venv/bin/activate
python -m pip install bpy==5.2.5
mkdir -p exports/renders
python tools/chassis.py --out exports/renders --width 1160 --samples 36 --angle top --format WEBP
python tools/chassis.py --out exports/renders --width 1760 --samples 36 --angle hero,side --format WEBP
for livery in sf26 mcl40 w17
do
  python tools/chassis.py --livery "$livery" --out exports/renders --width 1080 --samples 38 --angle top --format WEBP
  python tools/chassis.py --livery "$livery" --out exports/renders --width 1760 --samples 44 --angle hero,side --format WEBP
done
```

Add `--save` to one command to save a Blender scene in the specified output directory. Review the renders before replacing any files in `src/`. Rebuild the HTML and run the [checks](evaluation.md) after an artwork change.

## Video editing and the interactive replay

The practice race is original synthetic footage rendered with the Director cameras, fictional drivers and [generated timing](../director/source/practice.mjs). The angle, race clock and timing tower are drawn by [cut-sample.mjs](../director/source/cut-sample.mjs). The gallery poster and animated edit preview use frames from that practice run. The Japanese GP illustration uses timing requested from OpenF1 and illustrative car colours. No broadcast recording is included.

The editor bundles [Mediabunny 1.66.7](https://www.npmjs.com/package/mediabunny/v/1.66.7) for local media reading and decoding. Its unmodified [source archive](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz) is available under the Mozilla Public License 2.0. Copyright and license notices ship inside the standalone HTML. WebCodecs provides the actual codecs on supported devices.
