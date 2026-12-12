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

## When a codec adds 44 milliseconds

The [isolated crossing](../src/replay.mjs) puts both tones into one 48 kHz PCM buffer. Every millisecond is 48 samples. The preview follows the audio element’s clock. A slow animation callback can drop a picture without moving the second tone. The MOV writer uses [QuickTime audio sample descriptions](https://developer.apple.com/documentation/quicktime-file-format/sound_sample_descriptions) and retains the signed little-endian samples. A browser with only a 24 fps AVC profile initially added an extra 1,000 samples to the silent tail of some MOVs. Rounding the tail to the common 24 fps frame grid made the WAV and both MOV profiles agree.

For a shared MP4 the browser can encode a different audio format. In one local run with the macOS AAC-LC encoder, the first packet had a timestamp of zero. The waveform began 2,112 samples later than expected. That is **44 ms**, enough to detach the bell from the line by over one frame of the 24 fps story. Hard-coding 2,112 would bake this machine’s behavior into other devices.

The [AAC path](../src/aac.mjs) encodes the actual story mix, decodes the packets and compares three short sections with the original waveform. First differences emphasize the transients. The three estimates must agree within two samples. The [MP4 writer](../src/mp4.mjs) represents the measured delay with an edit list and marks the packet dependency with a roll group. It keeps movie time and audio time in their own units. The [WebCodecs AAC registration](https://www.w3.org/TR/webcodecs-aac-codec-registration/) and Apple’s [worked example of encoder delay](https://developer.apple.com/documentation/quicktime-file-format/example_representing_encoder_delay_explicitly) describe the underlying formats.

If AAC is unavailable, the browser rejects the configuration, or the offset is uncertain, the editor downloads the full PCM MOV. The [release check](../tools/sound-check.cjs) exercises both an unavailable encoder and one that promises support then throws. In a separate check, FFmpeg decoded the shared Chinese landscape and English portrait MP4s. Both measured a residual offset of zero samples at the test windows. This is a synchronization result on the tested system. AAC remains a lossy format.

## A time gap can be longer than the shot

A fixed 15-second cut has limited room for a long duel. The [story clock](../src/soundtrack.mjs) reads the two actual overhead shots. This matters when the highlighted story is the nearest approach and the middle graphic shows a third lap. Both timing tones in a shot must fit, with room left for the viewer to read the result. Above 2.5 seconds, the shot keeps its numeric label, the cue sheet records the omission and neither tone plays. The interval is never accelerated. The independent insert offers up to 60 seconds of uncompressed time.

The [3D production](../film/README.md) uses a separate shot list, stereo stems and a higher frame rate. It loads the saved Bay Circuit project. The [fixture test](../test/film.test.mjs) links it to the same CSV and signed readings as the web editor.

## From preview to file

- [Canvas rendering](../src/graphics.mjs) takes a time in seconds. The preview, final PNG and 360 encoded video frames use the same renderer. The [audience script](../src/story.mjs) selects the two readings and the gain for the [illustrated scenes](../src/cinema.mjs). A separate full-size transparent canvas draws the lower third.
- [Container writer](../src/mp4.mjs) packages fixed-rate H.264, optionally paired with AAC in MP4 or PCM in MOV. It places the index before the media samples for progressive playback. A test locates the first chunk after the variable-size index. The writer rejects missing codec metadata and reordered frames. The browser determines encoder availability.
- [ZIP writer](../src/archive.mjs) packages graphics, media, text and audio bytes in store mode. It computes a CRC-32 per entry and uses fixed, flat file names.
- [Build](../tools/build.mjs) inlines local modules, styles and an explicit list of fictional fixtures, plus the [original car renders](artwork.md). A checked-in file can be compared byte for byte after a rebuild. Playwright is a development dependency only.

## Review a change

Start with the smallest invented counterexample. Identify which output would mislead an editor, write the failing assertion, change the model, and exercise the rendered file. [AGENTS.md](../AGENTS.md) records these conventions for future Codex sessions. [Verification](evaluation.md) separates model checks, browser checks and independent decoding.
