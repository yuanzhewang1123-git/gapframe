# Reading a timing gap

For two cars on the same lap, define the gap as the elapsed time for B minus the elapsed time for A. The reference is always A. A positive value favors A and a negative value favors B. All arithmetic uses integer milliseconds. Conversion to seconds happens at the boundaries.

## Editorial rules

1. An order change requires directly consecutive crossings with opposite nonzero signs. If several qualify, the latest one is selected. A tie is shown as a tie. An exchange between two crossings can be missed.
2. The window change is the signed gap at the end minus the signed gap at the start. A ten-lap window uses eleven crossings. Crossing zero does not erase the initial deficit.
3. Without a strict order change, the largest absolute one-lap movement becomes a separate angle. The closest margin is the minimum absolute observed gap. Equal magnitudes favor the later crossing.

The chart highlights the car ahead at each crossing. The large number shows a change in time or a closest margin, as indicated by its caption. Lines between crossings are visual guides. There is no attempt to interpolate an overtake location.

## Working backwards from a verified finish

When consecutive lap durations are available, the previous crossing follows from

```text
gap[n-1] = gap[n] - (lap_time_B[n] - lap_time_A[n])
```

An independently known finish margin is essential. A classified margin can include penalties, even when both drivers complete the same number of laps. Do not assume a race result preserves the on-track time gap. Verify the finish and at least one earlier timing line independently.

The optional converter uses two local JSON arrays. Each lap row includes numeric `driver_number`, `session_key`, `lap_number` and `lap_duration` in seconds, plus `is_pit_out_lap`. Each result has the driver and session IDs, `number_of_laps`, numeric `gap_to_leader` in seconds, and the flags `dns`, `dnf` and `dsq`.

For cars 3 and 17 over five laps with a measured 1.250-second lead for car 3, run the following from the repository root.

```sh
node tools/window.mjs samples/laps.json samples/results.json 3 17 5 1.250
```

The converter prints a CSV. It rejects a finish margin inconsistent with the classification, unequal lap counts, duplicate or missing observations, invalid lap times and out-laps. It does not fetch or evaluate steward decisions. The CSV importer validates structure and precision only. It cannot check the underlying sporting context.

## Optional event screens

The independent `auditPair` helper in [quality.mjs](../src/quality.mjs) accepts parsed lap, classification, pit and race-control records. It proposes an unverified window from the classification, preferring ten laps and trying five or three if necessary. It rejects affected pairs for recognized penalty or post-race inquiry messages. It excludes late stops, safety cars and red flags, and warns about deleted lap times. A deleted time can still count toward elapsed race time. The pattern checks are conservative and depend on the supplied English message format. They do not cover every decision.

Use this helper for triage only. A reporter should confirm the margin, the latest classification and the publication terms of the underlying feed.

## Finding stories before choosing a pair

The [event scanner](../tools/scan.mjs) applies the optional checks to neighbouring finishers on the lead lap. It considers the first two places, the most recent change of order in a different pair, then the smallest observed gaps among the remaining adjacent pairs. It returns at most three different combinations. When a second closest-margin pitch would repeat the same lap, it shows the window trend for that pair. The input must include complete `results`, `laps`, `control` and `pit` arrays for a single race. The [synthetic event](../samples/race.json) shows the schema. A decision absent from the input cannot be detected.

```sh
node tools/scan.mjs samples/race.json
node tools/scan.mjs samples/race.json 1 > selected.csv
```

Import the resulting CSV into the studio and enter the two codes in the order listed by the scanner. Check all reconstructed gaps before reporting them. The classification is a provisional anchor in this mode.

## Studio import contract

The in-browser race scanner uses the same shortlist. It accepts one UTF-8 JSON object up to 8 MiB. All records must share a positive integer `session_key`. The `results`, `laps`, `pit` and `control` arrays are required. Empty pit arrays represent races with no recorded stops. The optional `codes` object maps driver numbers to unique 2–4 character alphanumeric codes. Optional `title`, `source` and HTTPS `url` fields provide labels and a citation.

Results require a unique driver number and a consistent classification. A qualifying driver has a numeric gap in seconds to the winner and the same lap count. A finish message must contain `CHEQUERED FLAG` or `SESSION FINISHED`. Each pit stop and safety intervention needs a lap number. The English-language screening rules cannot establish whether a missing message was omitted by the source. Deleted-lap and shortened-window notices follow the chosen pair into the project and reporting note.

CSV rows are direct observations. Their seconds use an optional sign, a decimal point and at most three decimal places. Change the end lap beside **Story angles** to focus on earlier crossings. The studio shows at most ten intervals at a time, and can use a shorter window when fewer readings exist.

## Edited text and exports

The optional copy check compares unsigned seconds in the edited headline, news lead and cues with the absolute crossing gaps and selected statistic. It recognizes seconds written with `s`, `sec`, `seconds` or `秒`. It checks neither the driver associated with a number nor the direction of change. Preserve the source note and verify every statement.

A project keeps the currently selected readings, angle, language, source and design. Calculations are recomputed on import. Project files are editable, so their provenance labels are descriptive rather than cryptographic proof. Logo pixels are drawn into graphics and video but stay out of project JSON. The kit includes selected readings in the note, with no full race feed.
