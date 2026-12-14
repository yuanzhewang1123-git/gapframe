# Suzuka · 25 seconds

Open the root `index.html` in Chrome. The Japan card plays the reconstruction muted, opens the same six-caption edit, or checks the online archive. On the archive screen, the offline button also works while a request is pending or after a failure.

从作品首页点「看 25 秒案例」，播放中点「打开这段编辑工程」会停在当前画面。也可以从首页直接开始编辑。选字幕段落，改一句，切换焦点车手或声音，再保存工程。用同语言案例里的「重开工程」恢复。导出范围始终是完整的 25 秒，静音时没有音轨。

The case editor keeps timing and aspect ratio fixed. Its local `.story.json` contains six captions, language, focus, frame and mute state. Reopen it through **Edit this story → Load story** in the same language. The regular sequence editor uses a separate `.gfd.json` format. The online replay still requests and validates full timing independently.

## Evidence

[OpenF1](https://openf1.org/docs/) Japanese GP 2025, session 10006. Offline inputs are the comparisons checked for v2.3.1 in the local verification record and six-cue reconstruction. No API responses, footage or telemetry are bundled with the case.

| Driver | Pit lap | Stopped | Entire lane visit |
| --- | --- | --- | --- |
| PIA #81 | 20 | 2.1 s | 23.037 s |
| NOR #4 | 21 | 2.3 s | 23.222 s |

PIA trailed NOR by 2.520 s at the lap 19 line and 1.808 s at the lap 22 line. The 0.712 s reduction includes the 0.185 s lane advantage. Service is already included in each lane total. Intermediate gaps are left blank. The clocks alone cannot isolate tyre or traffic effects. Gapframe renders illustrative paths, colours and compressed time. Captions are editable commentary.

## Local validation

Run from the repository root after installing the locked dependencies. The browser checks require desktop Chrome.

```sh
(cd director && node build.mjs)
node tools/build.mjs
node --test
node director/scripts/check-suzuka-case.cjs --film
PROOF=director/tmp/online-story node director/scripts/check-story.cjs
GF_GALLERY=. node director/scripts/check-gallery.cjs
```

The case check blocks network requests and writes screenshots, test edits, subtitles and the decoded film test input under `director/tmp/suzuka-case/`. The film test changes the second caption and switches to NOR. These local artifacts stay outside Git.
