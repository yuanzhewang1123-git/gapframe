# Engineering notes

The brief for Gapframe was a single browser file that a creator could take into an edit suite and a reporter could use to check a figure. OpenAI Codex assisted with implementation, test generation, browser exercises and review. The shipped application makes its editorial choices with [explicit rules](../src/model.mjs). It does not call a language model.

## One signed quantity, several outputs

The chart, narration, formula and highlighted table rows share the same analysis. The model keeps values as integer milliseconds and treats the reference car as A. Swapping A and B must negate a signed movement while preserving its magnitude. That property is a [test](../test/analysis.test.mjs).

The editor stores overrides by event, language, window length, end lap, angle and presentation. The illustrated version also includes the ordered paint pairing in the edit key. A saved project contains only the selected crossings, copy, style and source metadata. On import, the app re-derives the selected angle and its numerical fields. A supplied metric cannot replace the calculation. Text is still editorial input. A number appearing in the data does not validate the wording around it.

## A false red flag

A first version searched race-control messages for `RED FLAG` anywhere in a string. The final letters of `CHEQUERED FLAG` also match. A normal finish could therefore remove every eligible window.

The [screening code](../src/quality.mjs) now checks a structured flag or a message prefix with a word boundary. One regression case expects eleven usable crossings after a normal finish. A companion inserts a red flag or virtual safety car late in the window and expects a shorter interval or no recommendation. A separate case covers a multi-car penalty without mistaking a lap number for a car.

## A warning lost between steps

A scan flagged a deleted lap time, but its shortlist initially passed on only the selected pair and analysis. The reporting note lost the warning. A failing synthetic test now injects a stop and deletion, scans the event, saves the project and reopens it. Both the shortened-window and deleted-lap flags must survive. The [browser suite](../tools/browser-check.cjs) also downloads the Markdown file and looks for the warning there.

## A plausible headline from the wrong event

Bay Circuit and Harbor Sprint both contain a 1.188-second gain. A draft of the editor walkthrough used Bay Circuit’s lap 47 in a Harbor Sprint title. The correct lap was 10. A seconds-only check had no reason to object. The [copy checker](../src/desk.mjs) now highlights explicit lap references outside the selected crossings in English and Chinese. “10 laps” is a duration. “Lap 10” is a reference. A [regression case](../test/audience.test.mjs) checks both. A reference inside the window still needs an editor to verify what happened on that lap.

## The first poster was slow without a GPU

Chrome on the CI runner timed out when switching from the lap chart to the illustrated story. On a local CPU renderer, decoding the assets was quick. Compositing the stand lights dominated the first frame. A controlled run with only the blur disabled confirmed the cost. The renderer now draws the 690 lights on a separate canvas and blurs that layer once. The [software Canvas test](../tools/poster-benchmark.cjs) opens the actual Chinese example and samples the displayed poster. The original page timeout stays in place.

In five paired local runs the median time from opening a file to reading the first poster went from **5,938 ms to 208 ms**. The [method, raw timings and reproducible command](evaluation.md#software-canvas) describe this particular machine and build.

## From preview to file

- [Canvas rendering](../src/graphics.mjs) takes a time in seconds. The preview, final PNG and 360 encoded video frames use the same renderer. The [audience script](../src/story.mjs) selects the two readings and the gain for the [illustrated scenes](../src/cinema.mjs). A separate full-size transparent canvas draws the lower third.
- [MP4 writer](../src/mp4.mjs) takes AVC output from WebCodecs and writes a fixed-rate, single-track file. It places the index before the media samples for progressive playback. A test locates the first chunk after the variable-size index. The writer rejects missing codec metadata and reordered frames. The browser determines encoder availability.
- [ZIP writer](../src/archive.mjs) packages already-compressed PNG and MP4 bytes in store mode. It computes a CRC-32 per entry and uses fixed, flat file names.
- [Build](../tools/build.mjs) inlines local modules, styles and an explicit list of fictional fixtures, plus the [original car renders](artwork.md). A checked-in file can be compared byte for byte after a rebuild. Playwright is a development dependency only.

## Review a change

Start with the smallest invented counterexample. Identify which output would mislead an editor, write the failing assertion, change the model, and exercise the rendered file. [AGENTS.md](../AGENTS.md) records these conventions for future Codex sessions. [Verification](evaluation.md) separates model checks, browser checks and independent decoding.
