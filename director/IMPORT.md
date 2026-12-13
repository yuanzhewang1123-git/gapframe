# Import a historical Grand Prix

## Choose a race on GitHub Pages

[Open Real races](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=real). Selecting a season asks [OpenF1](https://openf1.org/docs/) for its calendar. The picker excludes cancelled races, sprints, future sessions and races within 30 minutes of their scheduled end. The historical archive starts in 2023. Some meetings have incomplete timing.

**Find moments** requests results, drivers, laps, pit visits, race control, tyre stints and swaps for one session. Browse the evidence, tick clips in different categories, then choose **Build selection**. The editor requests no car samples while browsing. Use **Save timing** for the normalized race or **Save sequence** for the selected shots with any loaded car samples. Both are local downloads. Opening a file or a shared editor link does not trigger archive queries.

### What the browser can infer

- **Clock alignment.** The recorded first lap can include a different start reference. For full-distance classified finishers, subtract laps two through the finish from the classified duration in integer milliseconds. Check this against the first recorded duration within 1.5 s and the exact gap to the winner. Require a majority of at least two lap-two clock anchors to agree within one second of their median. Lapped, retired, disqualified or unaligned cars are excluded from green comparisons. Any approximate rows retained for traffic context can affect displayed order. Positions on the chart describe crossing order.
- **Passes and battles.** [OpenF1 swap messages](https://openf1.org/docs/#overtakes) can include pits and rulings. A sustained pass candidate needs a matching direction, a reversal between common laps, equal stop counts and two further comparable crossings in front. A prompt reply can form a separate exchange. Same-lap replies need a timing sector between signals at least five seconds apart. Review unresolved order changes separately. Three consecutive adjacent crossings within one second on equal stop counts qualify as a battle. None of these signals establishes the precise racing line.
- **Pit strategy.** Both cars must start the same stop cycle within four seconds and pit 1–6 laps apart. Compare after the second car completes its out-lap. Until then, the apparent gap includes an unmatched pit visit. Where possible, check again at the next comparable crossing. Timing near pit exit cannot isolate the contribution of tyres, traffic or a pass. A pit timestamp alone does not establish an exact exit time. [Lane duration](https://openf1.org/docs/#pit) includes service. Missing or inconsistent stationary times remain unknown. A pit visit without service timing needs evidence of a new stint for a strategy claim.
- **Interruptions.** Safety cars, virtual safety cars, red flags, broad cautions and detected penalty windows interrupt comparisons. Local yellows carry a warning. Missing race control blocks green comparisons. Missing pit visits or unmatched out-laps leave later stop counts uncertain. Check steward decisions and footage before publication.

### What the car HUD shows

[Car data](https://openf1.org/docs/#car-data) is queried by session, driver number and a short UTC range, at most 90 seconds per request. The pass marker follows the swap in the attacker's direction. Each battle beat uses that lap's crossing. A pit shot follows the first stopper, the second stopper during service and rejoin, then the result car at the comparison line. A unique cluster of near-zero samples helps place the stationary animation. Its duration is never used to fill a missing pit clock.

The displayed speed and gear use the nearest sample within 450 ms, without interpolation. Gaps show a dash. N means neutral or no gear engaged. The small UTC time identifies the sample. Playback compresses the time between cuts. The animation is a timing reconstruction with illustrative camera movement, spacing and liveries. Simulated examples use marked illustrative instruments. Renaming a driver or editing timing detaches the archived telemetry.

### Requests and usage

The static editor uses anonymous HTTPS GET requests directly to `api.openf1.org`. Requests are serialized and paced below the [published free limits](https://openf1.org/). Each tab holds a bounded memory cache. Cancelling a load stops its requests. For HTTP 429, wait for the indicated cooldown and retry. A timeout, network error or blocked cross-origin request leaves the file picker available. You can skip unavailable telemetry and still export animation and captions.

OpenF1 describes its intended uses as education, personal learning, research and non-commercial fan projects. [Contact the provider](https://openf1.org/) for other uses. Review rights before sharing saved data or clips. The repository includes synthetic fixtures only.

## Local importer

Run the importer from `director/` with Node.js 22 or newer. This alternative cross-checks a second timing source.
The CLI reads public race data, writes one local `gapframe-race-v1` JSON file and prints any warnings.
Keep downloaded responses and race files outside the checkout.

### First import

Choose a completed Grand Prix from 2023 onward. Supply the [season and round](https://api.jolpi.ca/ergast/f1/2024/races.json). The importer checks the race date against the [OpenF1 Race sessions](https://api.openf1.org/v1/sessions?year=2024&session_name=Race) for that season. It needs a single matching race. You can supply `--session` with the OpenF1 race `session_key` to choose the session explicitly.
The [historical data window](https://openf1.org/) opens 30 minutes after the scheduled end.

```sh
data="$HOME/Gapframe-races"
node scripts/import-race.mjs --year 2024 --round 1 \
  --cache "$data/cache" --out "$data/bahrain-2024.race.json" \
  --studio "$data/bahrain-2024.private.html"
```

Open the generated HTML in Chrome. **Race analysis** starts with the data already loaded. Choose a moment to review the crossings or **Stops** for the full pit table. The HTML contains a copy of the timing file. Keep both outputs private. Omit `--studio` if you only want JSON. You can load it with **Import race** in the [editor](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=analysis).

The CLI creates missing directories. Use absolute paths for `--out` and `--studio` and choose new filenames on each run.
The optional `--cache` directory must also be absolute. Cached timing is grouped by year, round and session. Automatic session lookup is cached in `lookup/` by year and round.
Rerunning the command with a new destination reuses saved responses and fetches missing pages.
Use a fresh cache directory to pick up revised results.

For a local replay, add `--offline`. Use the same lookup mode as the first run. Missing or damaged pages halt the import.

```sh
node scripts/import-race.mjs --year 2024 --round 1 \
  --cache "$data/cache" --offline --out "$data/bahrain-replay.race.json"
```

To try a race with published stationary times, use the 2025 Japanese Grand Prix.

```sh
node scripts/import-race.mjs --year 2025 --round 3 --session 10006 \
  --cache "$data/cache" --out "$data/japan-2025.race.json"
```

The importer makes serial HTTPS GET requests. It needs no API key. Allow for the providers' shared
[OpenF1 limits](https://openf1.org/) and [Jolpica limits](https://github.com/jolpica/jolpica-f1/blob/main/docs/rate_limits.md).
If throttled, wait for the indicated retry interval and resume with the same cache.
Review the source terms before sharing any derived material.

## Supply independently measured stationary times

[OpenF1 pit records](https://openf1.org/docs/#pit) include stationary time from the 2024 US Grand Prix onward
when available. For a missing value, add `--stops "$data/stops.csv"` to the import command.
Use a UTF-8 CSV for the same race with this exact header and simple unquoted fields.
These fictional examples show the units.

```csv
car,lap,stop_ms,source
ICE,14,2415,Team
ASH,16,3900,Team
```

- Match the three-letter driver code and **pit-entry lap** in the imported data. A partial list is fine.
- Enter a positive whole number of milliseconds from an independent measurement. Each value must fit
  within the recorded total lane time. Never substitute lane time or estimated pit loss for stationary time.
- Use a short source name of up to 32 characters, starting with a letter or digit. Letters, digits,
  spaces, dots, underscores and hyphens are accepted. Keep the supporting source separately.
- Duplicate driver-lap pairs, conflicts with existing times and entries without a matching lane duration
  stop the import. An identical time already in OpenF1 keeps its original attribution.
  CSV values are applied locally each run and are never sent to the APIs.

## Reading the evidence

All numeric times are **integer milliseconds**. The document contains the race identifiers and title,
date, completed lap count, drivers, crossing rows, raw position exchanges and warnings.

| Field | Meaning |
| --- | --- |
| `rows[].car`, `lap`, `elapsed` | Driver code, completed lap and cumulative time from the race start. Each driver ends at their own last completed lap. |
| `position` | [Jolpica lap position](https://github.com/jolpica/jolpica-f1/blob/main/docs/endpoints/laps.md) or null. Equal elapsed times remain tied for gap comparisons. |
| `s1`, `s2` | Optional cumulative time at sector one and sector two. From lap two onward, all three sector times must be positive. Their sum and the OpenF1 lap time must each match the Jolpica lap within 2 ms. |
| `pit`, `tyre` | A true value marks the **in-lap**. The next crossing includes the out-lap. The tyre compound comes from a unique matching stint when available. |
| `pitMs` | Full lane duration from [Jolpica pit stops](https://github.com/jolpica/jolpica-f1/blob/main/docs/endpoints/pitstops.md), falling back to OpenF1. It can include red-flag time. Pit loss requires a separate comparison with the racing line. |
| `stopMs`, `stopSource` | Optional stationary time and source. An absent value means no verified stationary reading. |
| `atIn`, `atOut` | Estimated pit entry and exit times on the race clock. Missing when alignment checks fail. |
| `flag`, `localYellow` | Whole-lap review status and an optional local sector caution. A local caution indicates a time overlap, with no claim about the driver's precise location. |
| `exchanges[].a`, `b`, `at`, `position` | OpenF1 reports A moving ahead of B at this estimated time and position. Pit stops and rulings can change the order. The feed can miss passes. |

### What the importer checks

1. The importer checks the season, round, date, session IDs and driver identities. It paginates by
   individual timings, so a boundary can split a lap. Duplicate or missing crossings fail the import.
   It sums Jolpica durations starting at lap one. A deleted fastest-lap time still counts toward elapsed time.
   Drivers without a completed lap are listed in warnings and omitted from the timing field. A reported
   position outside that field becomes null, with no renumbering of other cars.
2. The importer estimates the UTC origin by subtracting each driver's first lap from their approximate
   [OpenF1 lap-two start](https://openf1.org/docs/#laps). It takes the median of anchors within one second
   of the first median, requiring at least two and a majority. Warnings report the spread. This measures
   agreement between anchors and cannot guarantee absolute accuracy. Only exchanges within both
   drivers' recorded time windows are included.
3. OpenF1 documents a pit timestamp without specifying entry or exit. To estimate a window, the importer
   treats it as exit and subtracts lane duration. The result must agree within two seconds with the
   Jolpica local entry clock, and the interval must contain the in-lap crossing. When both lane durations
   are known, they must agree within 250 ms. The importer omits doubtful windows.
   Lane durations over the editor's 30-minute limit are omitted with a warning. An out-lap without
   a preceding pit record puts both laps under review.
4. Whole-track cautions apply to every overlapping driver lap. `Y`, `VSC`, `SC` and `RED` remain active
   until a corresponding clear, restart or intervening neutralization. An ending announcement alone
   does not release a safety car. `G` indicates no known whole-track restriction. `UNK` calls for review.
5. Explicit penalty notices mark the affected driver's notice lap and possible next service window
   for review with `PEN`. A stronger track restriction takes precedence. Crossings are checked against
   result times, positions, completed laps and leader gaps. Classification differences generate warnings.
   Neither penalties nor post-race rulings are added to the measured crossings. Consult the final
   classification and footage before describing a pass, a strategy outcome or a finishing margin.

Run `node --test scripts/import-race.test.mjs` for synthetic regressions. No race download is required.
