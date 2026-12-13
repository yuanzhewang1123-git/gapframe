# Gapframe Director

[**剪比赛录像**](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=video) · [**日本站 25 秒互动复盘**](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=japan)

## 从录像剪出攻防，再插入动画

没带录像也可以试剪。打开「剪比赛录像」，点「试剪模拟录像」，勾选来回超车和早停，再点「生成剪辑」。结果下方的色块可以直接跳回原片或动画。这个练习用的是自制的 96 秒模拟赛，单文件离线版会在本机绘制这条录像，第一次准备需要一些时间。

[![模拟赛原画面切到超车和回击动画，再接回原片](../media/previews/Footage-Edit.webp)](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=video)

1. 导入有权剪辑的录像，选择真实年份和分站，或导入对应计时文件。也可从「真实比赛」勾选后点「导入录像剪辑」。推荐桌面 Chrome 和 H.264 MP4。
2. 先看发车时间。软件会尝试读取录像日期，或在开头 45 秒寻找五灯熄灭。日期可能是转码时间。手动查找从播放头开始检查两分钟。找不到时可把播放头停在起步点，点「当前帧是发车」。中途才开始的录像可用负时间或已知车手的过线时刻校准。遇到广告剪切，在下一个已知点选择「仅从这里向后校准」。
3. 选择超车、来回、缠斗或早停。计时只能定位事件，导播当时可能在拍别的车。点击车手核对画面，调整入点和出点，或跳过单个标记。进站会分开找两辆车的停站和双方停完后的过线结果。打开车顶数据时，实测停车点还可以修正未手调的停站镜头。
4. 在「剪辑设置」选择横竖屏、插入位置、原声或配音。新动画默认为舒缓的 0.8 倍速，也可改成 0.67 倍速慢讲或 1 倍原速。录像和人声始终按原速播放。最多 24 个事件、180 秒。可保存 MP4、SRT 和 JSON 剪辑清单。设备缺少 AAC 编码器时使用 MOV 和 PCM 音频。清单不包含录像，关闭或刷新标签页前请先导出。

## 早进站、换胎也更快，为什么没反超？

点「载入日本站计时」才向 OpenF1 匿名读取 2025 日本站。按播放，或直接点「进站前」「两次进站」「双方停完」。切换 PIA 和 NOR 会保留当前帧。再点「两次进站」可跳到所选车手的停站镜头。进站画面的大数字属于正在换胎的车，右侧或下方的对比数字跟随你选的车手。

过站总计已经包含静止换胎。两车进站不同步时的暂时差距不能用来判断结果。比较双方停完后的同圈过线差，再看还差多少时间。画面为真实计时重建，配色和线路为示意。缺少可核对的记录时会提示重试。

[**看 17 秒解说成片**](https://yuanzhewang1123-git.github.io/gapframe/?lang=zh) · [自己改写解说](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=script) · [一场比赛自动选片](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=scan) · [两场一起剪](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=batch)

[![模拟赛中 FOX 先超车，SKY 下一圈反击，车顶速度和挡位随进攻方切换](../media/previews/Car-HUD.webp)](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=real)

*模拟预览。FOX 在第 4 圈超过 SKY，SKY 在第 5 圈反超，车顶速度和挡位随进攻方切换。*

## 从真实分站生成动画

1. 打开[真实比赛](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=real)，选择年份和分站，点「识别比赛片段」。选择年份时只请求赛历，开始识别才读取这一站的历史计时。
2. 从「早停」「超车候选」「缠斗」里挑片段。先看逐圈依据和换胎时间，再勾选需要的镜头。切换分类、车手和片长会保留勾选。可以从 2024 巴林的第二轮停站或 2025 日本的第一轮停站试起。
3. 勾选「车顶速度与挡位」后点「生成已选分镜」。编辑器按镜头从 [OpenF1](https://openf1.org/docs/) 读取短时间窗，使用同一车手最接近画面时间的样本。超过 0.45 秒没有可用样本会显示「—」。N 代表空挡或未挂挡。车距、线路和机位为示意。
4. 选择横屏或竖屏，导出动画及 SRT。工程会保存已取到的车载样本，重新打开时可以离线重放。仅保存比赛计时不会附带车载数据。配音文件需要另行选择。

正赛结束至少 30 分钟后才会列入历史赛历，最早可选 2023 年。部分场次缺少进站记录、停车时长或车载数据。静止作业包含在过站总计中，只计算一次。先停车手原本落后、两车完成同轮进站且在后停车手出站圈末仍有换位，才会显示「早停后领先」。计时本身不能证明车队意图、确切的超车地点或轮胎单独带来的收益。

出现限流时请按提示重试，也可以改用本机导入。联网模式用于学习、研究和非商业用途，商用前请与数据方核实[使用范围](https://openf1.org/)。

## 换胎慢一秒，会丢掉一个位置吗？

[![同一进站策略的两种结果，红车换胎分别用时 2.30 秒和 3.30 秒](../media/previews/Pit-duel.gif)](https://yuanzhewang1123-git.github.io/gapframe/strategy.html?lang=zh)

红车落后银车 1.200 秒，提前一圈换胎，在赛道上追回 1.800 秒。两车在维修区内行驶都花了 22 秒，银车换胎花了 2.30 秒。打开[早停对比](https://yuanzhewang1123-git.github.io/gapframe/strategy.html?lang=zh)，停在第 4 秒附近切换两段动画。

| 红车换胎 | 红车过站总用时 | 银车过站总用时 | 两车停完后 |
| ---: | ---: | ---: | --- |
| 2.30 秒 | 24.300 秒 | 24.300 秒 | 红车领先 0.600 秒 |
| 3.30 秒 | 25.300 秒 | 24.300 秒 | 红车落后 0.400 秒 |

过站是从驶入维修区到驶出的总用时，已包含静止作业。静止期间可能还进行了维修。进站损失则要与继续跑在赛道上的用时比较。[修改计时](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=pit&outcome=loss&clocks=1)时，改变换胎时长会同步改变过站总计，其他通行时间保持不变。

## 从整场比赛挑镜头

进入[赛况识别](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=analysis)，载入[模拟比赛包](../media/examples/Dusk.race.json)或按[历史赛事导入说明](../director/IMPORT.md)在本机生成自己的文件。点击「停车表」可看全场所有停站，再按车手筛选或按换胎、过站用时排序。点击「查逐圈依据」查看原始累计计时和停站标记。

- **进站攻防**会在后停车完成出站圈后比较。提前停站可能领先、持平或仍落后。窗口净收益扣除过站差值后的部分还可能受交通和失误影响。
- **持续换位**要求过线顺序与换位信号一致，后续两个可比圈仍保持位置。CSV 已核实的超车可单独标记。
- **来回交锋**把同一对车手两圈内的回击合成一段。同圈的两条反向信号还需要中间计时点支持。
- **缠斗**根据相邻车手连续三圈以上的过线差判断，要求停站次数相同且每圈差距不超过一秒。
- **停站错位**比较上次对齐、错位和再次对齐的次序。有人在赛道上超回了对手，一轮停站下来却可能只是回到原位。
- **待核实**保留队友换位、信号冲突、异常慢停等线索。多个类别可能描述同一件事，数量不能相加当作超车总数。

## 从解说生成分镜

输入「最后一个弯，红车紧咬银车。红车从右侧超车。红车以 38 毫秒的优势冲线。」编辑器会给出三段可修改的镜头。最后 38 毫秒在 24 帧视频里还不到一帧，换成俯视慢放后，两车过线相隔约 0.61 秒。屏幕上的计时仍是 0.038 秒。

| 你手里有 | 怎么做 |
| --- | --- |
| 带进站用时的解说 | [试改中文示例](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=script&input=clocks)，给每台车分别标明换胎时间和过站总用时。 |
| 一段文字或 SRT | [生成分镜](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=script)，核对车辆、方向和结果，必要时替换镜头。 |
| 一个早停或晚停的例子 | [打开早停示例](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&example=Undercut)，改一下进站前的落后时间和追回的时间，观察谁先回到赛道。 |
| 一场比赛的计时表 | [载入示例](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=scan)，查看四个入选片段。第 39 圈只有名次变化，缺少原因，留给编辑复核。 |
| 多场比赛 | [试剪两场](https://yuanzhewang1123-git.github.io/gapframe/director/?lang=zh&open=batch)，给每场分配独立时长，批量导出可编辑工程、字幕、说明和视频。 |

可以直接[下载示例计时表](../media/examples/harbor.csv)。[字段说明和计算方法](../director/README.md)列出了输入格式和限制。编辑器支持横竖屏、720p 或 1080p、单帧 PNG、字幕和导入个人配音。建议使用桌面版 Chrome。浏览器需要支持 H.264 编码才能导出视频，无法开启 WebGL 2 时会切换到战术俯视图。

内置比赛和演示数据均为虚构，车辆路线、距离和涂装为示意。解说分镜按中英文规则匹配，进站换位属于有待核实的策略推测。「真实比赛」只读取历史记录。导入文件只在浏览器里处理。首页 17 秒演示及早停对比使用单独合成的普通话旁白。编辑器支持导入你自己的配音。

---

## 旧版工作台与《一圈之差》

[**先看 15 秒《一圈之差》**](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=zh) · [打开中文版](https://yuanzhewang1123-git.github.io/gapframe/studio.html?lang=zh&sound=on) · [看编辑器直接导出的短片](https://yuanzhewang1123-git.github.io/gapframe/docs/watch.html?lang=zh) · [看一分钟操作演示](https://yuanzhewang1123-git.github.io/gapframe/docs/walkthrough-zh.mp4) · [项目首页](../README.md)

[![一圈之差。红车从落后 0.376 秒变为领先 0.812 秒。](one-lap-cover-zh.webp)](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=zh)

Gapframe 供视频创作者和记者使用。你可以从一份圈末计时里选题、写稿、做画面、导出字幕，再把两行原始读数交给编辑复核。公开示例中的赛事、车手和数据全部虚构。应用没有接入直播或付费数据源。完整下载仓库并解压后，用浏览器打开 `docs/one-lap.html`。从那里进入编辑器，顶部的短片按钮可以离线返回本地影片。单独下载的 `studio.html` 仍指向在线观影页。

## 第 47 圈，红车到底快了多少？

先点[第 46 圈](https://yuanzhewang1123-git.github.io/gapframe/studio.html?lang=zh&replay=46)里的「试听」，再切到[第 47 圈](https://yuanzhewang1123-git.github.io/gapframe/studio.html?lang=zh&replay=47)。每辆车过线时响一声。低音代表红车，高音代表银车。第 46 圈先听到高音，第 47 圈先听到低音。

| 海湾夜赛 | 谁先过线 | 以红车为参照 |
| --- | --- | ---: |
| 第 46 圈末 | 银车 RIV | −0.376 秒 |
| 第 47 圈末 | 红车 SOL | +0.812 秒 |

**红车这一圈快了 1.188 秒，过线时领先 0.812 秒。** 红车先追回落后的 0.376 秒，再建立起 0.812 秒的优势。用整数毫秒计算就是 `812 − (−376) = 1,188`。两次过线的先后无法证明超车发生在哪个弯道，也无法说明变化是由进站、轮胎还是其他因素造成的。

## 选哪种画面

- [**3D 有声短片**](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=zh)用了独立的 Blender 机位、运动模糊和原创合成音效。横屏和[竖屏](https://yuanzhewang1123-git.github.io/gapframe/docs/one-lap.html?lang=zh&view=portrait)分别取景。这个特制样片用来演示同一组数字怎样讲清一个故事。[制作代码与镜头说明](../film/README.md)随项目公开。
- [**观众版**](https://yuanzhewang1123-git.github.io/gapframe/studio.html?lang=zh&sound=on)可以自己改计时、标题、画幅和涂装。前五秒看谁先过线，中间五秒解释速度差或最接近的时刻，最后五秒看新的过线顺序和封面。所有画面和声音都在浏览器里生成。这里有实际导出的[横屏](https://yuanzhewang1123-git.github.io/gapframe/docs/watch.html?lang=zh&view=landscape)和[竖屏](https://yuanzhewang1123-git.github.io/gapframe/docs/watch.html?lang=zh&view=portrait)。
- [**数据图表**](https://yuanzhewang1123-git.github.io/gapframe/studio.html?lang=zh&style=chart)方便记者核对逐圈差值和领先方。两种工作台画面使用同一份计时，文稿分开保存。切换观众版配色后，也可以切回原配色找回刚才的修改。

## 用自己的素材做一条

1. 打开网页版，或下载 [studio.html](https://github.com/yuanzhewang1123-git/gapframe/blob/main/studio.html)，用桌面版 Chrome 离线打开。先用「查找选题」试一场四车模拟赛。选中最上面的线索后，示例是港湾冲刺赛，关键圈是第 10 圈。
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
