# Gapframe 赛后复盘工作台

[**先看 15 秒《一圈之差》**](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=zh) · [打开中文版](https://yuanzhewang1123-git.github.io/gapframe/?lang=zh&sound=on) · [看编辑器直接导出的短片](https://yuanzhewang1123-git.github.io/gapframe/docs/watch.html?lang=zh) · [看一分钟操作演示](https://yuanzhewang1123-git.github.io/gapframe/docs/walkthrough-zh.mp4) · [项目首页](../README.md)

[![一圈之差。红车从落后 0.376 秒变为领先 0.812 秒。](one-lap-cover-zh.webp)](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=zh)

Gapframe 供视频创作者和记者使用。你可以从一份圈末计时里选题、写稿、做画面、导出字幕，再把两行原始读数交给编辑复核。公开示例中的赛事、车手和数据全部虚构。应用没有接入直播或付费数据源。完整下载仓库并解压后，用浏览器打开 `docs/one-lap.html`。从那里进入编辑器，顶部的短片按钮可以离线返回本地影片。单独下载的 `index.html` 仍指向在线观影页。

## 第 47 圈，红车到底快了多少？

先点[第 46 圈](https://yuanzhewang1123-git.github.io/gapframe/?lang=zh&replay=46)里的「试听」，再切到[第 47 圈](https://yuanzhewang1123-git.github.io/gapframe/?lang=zh&replay=47)。每辆车过线时响一声。低音代表红车，高音代表银车。第 46 圈先听到高音，第 47 圈先听到低音。

| 海湾夜赛 | 谁先过线 | 以红车为参照 |
| --- | --- | ---: |
| 第 46 圈末 | 银车 RIV | −0.376 秒 |
| 第 47 圈末 | 红车 SOL | +0.812 秒 |

**红车这一圈快了 1.188 秒，过线时领先 0.812 秒。** 红车先追回落后的 0.376 秒，再建立起 0.812 秒的优势。用整数毫秒计算就是 `812 − (−376) = 1,188`。两次过线的先后无法证明超车发生在哪个弯道，也无法说明变化是由进站、轮胎还是其他因素造成的。

## 选哪种画面

- [**3D 有声短片**](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=zh)用了独立的 Blender 机位、运动模糊和原创合成音效。横屏和[竖屏](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=zh&view=portrait)分别取景。这个特制样片用来演示同一组数字怎样讲清一个故事。[制作代码与镜头说明](../film/README.md)随项目公开。
- [**观众版**](https://yuanzhewang1123-git.github.io/gapframe/?lang=zh&sound=on)可以自己改计时、标题、画幅和涂装。前五秒看谁先过线，中间五秒解释速度差或最接近的时刻，最后五秒看新的过线顺序和封面。所有画面和声音都在浏览器里生成。这里有实际导出的[横屏](https://yuanzhewang1123-git.github.io/gapframe/docs/watch.html?lang=zh&view=landscape)和[竖屏](https://yuanzhewang1123-git.github.io/gapframe/docs/watch.html?lang=zh&view=portrait)。
- [**数据图表**](https://yuanzhewang1123-git.github.io/gapframe/?lang=zh&style=chart)方便记者核对逐圈差值和领先方。两种工作台画面使用同一份计时，文稿分开保存。切换观众版配色后，也可以切回原配色找回刚才的修改。

## 用自己的素材做一条

1. 打开网页版，或下载 [index.html](https://github.com/yuanzhewang1123-git/gapframe/blob/main/index.html)，用桌面版 Chrome 离线打开。先用「查找选题」试一场四车模拟赛。选中最上面的线索后，示例是港湾冲刺赛，关键圈是第 10 圈。
2. 选择车手、比较圈数和结束圈。在「数据图表」上点按一个圈末，展开「数字核对」，看两行原始读数和计算式。
3. 点「编辑」改标题、三句口播稿和新闻导语。每句口播占五秒。系统会提示复核没在选中区间及指标中出现的秒数，以及超出区间的明确圈号。人物、圈号和事件是否对应，仍需编辑判断。
4. 在「画面设计」中可选法拉利 SF-26、迈凯伦 MCL40、梅赛德斯 W17 的[发布版涂装示意](artwork.md)，也可以选择四套没有车队标识的配色。三套真实涂装均在同一台原创车模上简化重绘。车速和间距只供示意。画面与赛事、车队无隶属或背书关系。
5. 切换横竖屏、改署名、上传本地标识、选择是否把字幕压入画面。点播放键旁的扬声器，试听音乐、引擎和过线声。想自己配音时可以关闭声音。工作台只提供文字口播稿。
6. 点击「保存项目」留住当前区间、选题、文稿和设计。用「导入 → 项目」续改，重新选择本地标识图片。刷新网页会清除未保存的修改。

## 下载什么

| 需求 | 操作 |
| --- | --- |
| 发给观众 | 点 MP4 导出 15 秒、每秒 24 帧的横屏或竖屏短片。开启声音时会检查 AAC 编码的同步情况，无法确认时改用带原始音轨的 MOV。 |
| 交给剪辑师 | 「素材包」含海报或图表、透明信息条、三条 SRT 字幕和 Markdown 核对稿。勾选视频可加入无声 MP4 或有声 MOV。开启声音还会附带 WAV 混音，有过线提示音时另附伴奏和独立提示音。 |
| 只看一个圈末 | 「听秒差」可在区间内选圈，生成单圈有声 MOV 和 48 kHz WAV。两音之间保留实际读数的间隔，平手时同时响起。极短的间隔听起来可能像一声。 |
| 核对出处 | 展开「数字核对」查看原始读数，下载核对稿。开启声音后，核对稿还会列出每个音在视频里的起始时刻。 |

有声短片的两个过线镜头各能容纳最长 2.5 秒的提示音间隔。遇到更长的差距，保留数值并省略该镜头的两声提示音。单独使用「听秒差」支持最长 60 秒的过线差。浏览器需要 H.264 编码能力才能导出视频，其余素材仍可单独导出。

## 导入与核对

- **圈末 CSV** 用[示例表](../samples/bay.csv)的 `lap,gap_s` 两列，填写连续 3 到 201 个圈末读数，单位为秒，最多三位小数。B 的过线用时减 A 的过线用时，正值代表 A 领先。十圈变化需要十一次过线。
- **赛事 JSON** 可包含赛果、圈速、进站和赛会消息。参照[四车模拟赛](../samples/race.json)。程序检查相邻完赛车手，尝试 10、5、3 圈的末段窗口，从赛果反推差距。赛果可能含罚时，发布前需对照终点和更早的过线记录。
- **本地处理** 在标签页内完成。下载的项目和核对稿包含所选区间的数值、署名和出处信息。分享前请检查链接和授权范围。

## 开发与验证

使用 Node.js 24 在仓库根目录执行以下命令。核心测试和构建无需安装依赖。

```sh
node --test
node tools/build.mjs
node tools/scan.mjs samples/race.json
node tools/measure.mjs samples/race.json
```

装有桌面版 Chrome 时，运行 `npm ci --ignore-scripts` 和 `npm run test:browser` 可以复现浏览器检查。另见[计算方法](method.md)、[工程记录](engineering.md)和[媒体验证步骤](evaluation.md)。
