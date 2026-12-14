# Gapframe releases

[All builds and downloads](https://github.com/yuanzhewang1123-git/gapframe/releases) · [Live studio](https://yuanzhewang1123-git.github.io/gapframe/)

## v2.4.0

Watch the 25-second Suzuka story offline, edit its six captions and reopen the saved story with the same driver, sound and playhead.

## v2.3.1

Review every chapter without losing play or pause. Quick taps no longer trigger false playback errors. Portrait screens show clearer chapter labels and a correctly sized widescreen preview.

## v2.3.0

Cut local race footage from timing, insert slower animations and explore the Japanese GP in a 25-second interactive replay.

## v2.2.0

**Build animations from a completed Grand Prix.** Choose a season and race in [Real races](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=en&open=real), review the evidence and select passes, battles and pit strategies. An optional car HUD follows the focus driver with speed and gear from short OpenF1 windows. Missing readings stay blank. Projects retain selected samples for offline replay. Built-in examples and their exported subtitles carry simulation labels.

## v2.1.2

**Trace an edit back to its release.** The gallery, strategy comparison and both studios show the same version. The footer opens the matching GitHub release. New projects record the editor version, including batch exports. Existing project files still open. The version stays outside the video.

## v2.1.1

**Where did the time go?** A car can change tyres faster and still take longer through the lane. The evidence panel and export notes separate stationary service from transit. The comparison films now give the last frame a full 1/24 second.

## v2.1.0

**Pit strategy and race analysis.** Compare a quick stop with a slow one at the same frame. Inspect each driver's service and lane times. Scan a completed race for strategy windows, sustained changes of order, return passes, close fights and cars on different stop cycles. Ambiguous findings stay available for review.

## v2.0.0

**Gapframe Director.** Turn a short script into editable shots, cut a reel from timing data or export several race projects together. The gallery includes a three-line commentary example and a 38 ms finish.

## v1.2.0

**One Lap and audible gaps.** Listen to a time difference as the cars cross the line. This release added synchronized audio, captions and a bilingual short film in two aspect ratios.

## v1.1.1

**Faster race stories.** Batch the grandstand lighting into a single Canvas pass and compare the rendering cost with a repeatable benchmark.

## v1.1.0

**Race story and lap chart.** Switch between an illustrated explanation and a lap chart. Edit the car colours and prepare horizontal and vertical clips.

## v1.0.0

**Post-race studio.** Inspect synthetic timing rows, review gaps and export a graphic or clip with subtitles. The first complete build includes the timing model, offline editor, command-line screening and browser checks.

## Version policy

The release tag follows `vMAJOR.MINOR.PATCH`. A major version marks a new generation or a breaking change. A minor version adds compatible features. A patch fixes or refines an existing workflow. Each public release points to a tested commit, and fixes get a new tag. The older releases were tagged retrospectively. The tags identify those builds even when their internal package numbers were unchanged.

Run `npm run release:prepare -- patch "Summarize the change for editors."` with both packages installed. Choose `minor` or `major` for larger updates. This updates manifests, locks, the README and this file, then rebuilds the pages. Review the changes, run the checks and publish the matching tag on the tested commit.
