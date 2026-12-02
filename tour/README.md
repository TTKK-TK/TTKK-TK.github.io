# 录制方法

[在线观看](https://ttkk-tk.github.io/tour/)。三个页面用公开示例和真实浏览器操作录制。录像尺寸 1120 × 720，216 帧，8 fps，无音轨。字幕样式由播放器控制。

| 视频时段 | 操作 |
| --- | --- |
| 0–9.5 秒 | SlotMosaic 计算取舍方案，选择 4 场 / 9 分 |
| 9.5–18 秒 | ToneWeft 切换原始和处理后频谱及试听来源 |
| 18–27 秒 | BasinSketch 降低东侧山口，切换三种地形视图 |

## 重新录制

两部影片也提供 H.264 MP4。工具实操保留 216 帧、27 秒，网站走读保留 200 帧、20 秒。两个版本都复用原分镜时间和双语字幕。页面中的“用 MP4 格式播放”可以让播放器直接选择这个版本。

准备 Node.js 22+、含 libvpx-vp9 的 FFmpeg 以及 Chromium。在仓库根目录运行：

```sh
npm install --no-save --package-lock=false playwright@1.62.1
npx --no-install playwright install chromium
node tour/record.mjs tour-take
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,avg_frame_rate tour-take/three-tools.webm
```

输出目录必须尚未创建。脚本从三个公开页面捕获浏览器画面，检查屏幕上的结果，编码 WebM，再从第一帧导出海报。需要自定义浏览器、FFmpeg 或站点时，可设置 BROWSER_BIN、FFMPEG_BIN 或 TOUR_BASE_URL。

## 个人网站走读

[20 秒中文版](https://ttkk-tk.github.io/tour/site/)和[英文版](https://ttkk-tk.github.io/tour/en/site/)共用一段原始屏幕录像。第 0–5 秒点击首页的旋转按钮，第 5–13 秒点击西坡第 14 列、第 38 行并重放水路，第 13–20 秒对照光学校准室的两张课表。镜头之间直接切换，播放器默认停在封面。

录制程序逐帧截取 1120 × 720 的真实 Chromium 页面，并检查点击之后的网页读数。影片使用 VP9，每秒 10 帧，共 200 帧，无音轨。海报是第二个镜头的真实画面。按上面的依赖说明准备好环境后，在仓库根目录运行：

```sh
node tour/record-site.mjs site-walk-take
ffprobe -v error -count_frames -show_entries format=duration,size:stream=codec_name,width,height,nb_read_frames site-walk-take/walk.webm
node tour/tests/browser.mjs
```

指定 `TOUR_BASE_URL` 可以从本地开发服务器录制。浏览器测试默认自启临时端口，也接受一个已运行的站点 URL。它检查四个页面、两种字幕、分段起止、键盘播放，以及关闭 JavaScript 后的手机文字稿和原生 WebM 播放。

## 字幕与文件

| 影片 | 中文页 | 英文页 | 字幕 |
| --- | --- | --- | --- |
| 三个工具 | [中文](https://ttkk-tk.github.io/tour/) | [English](https://ttkk-tk.github.io/tour/en/) | [中文](captions.vtt) · [English](captions.en.vtt) |
| 个人网站走读 | [中文](https://ttkk-tk.github.io/tour/site/) | [English](https://ttkk-tk.github.io/tour/en/site/) | [中文](site/captions.vtt) · [English](site/captions.en.vtt) |

27 秒片中的 30.00 dB 是 ToneWeft 界面当时显示的左声道探针差。声音手记的 29.84 dB 取自 3.25–3.45 秒的 PCM 样本，测量窗口不同。每个镜头链接到相应工具和手记，文字稿时间也可直接回放。
