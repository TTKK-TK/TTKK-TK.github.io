# 录制方法

[在线观看](https://ttkk-tk.github.io/tour/)。三个页面用公开示例和真实浏览器操作录制。录像尺寸 1120 × 720，216 帧，8 fps，无音轨。字幕样式由播放器控制。

| 视频时段 | 操作 |
| --- | --- |
| 0–9.5 秒 | SlotMosaic 计算取舍方案，选择 4 场 / 9 分 |
| 9.5–18 秒 | ToneWeft 切换原始和处理后频谱及试听来源 |
| 18–27 秒 | BasinSketch 降低东侧山口，切换三种地形视图 |

## 重新录制

准备 Node.js 22+、含 libvpx-vp9 的 FFmpeg 以及 Chromium。在仓库根目录运行：

```sh
npm install --no-save --package-lock=false playwright@1.62.1
npx --no-install playwright install chromium
node tour/record.mjs tour-take
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,avg_frame_rate tour-take/three-tools.webm
```

输出目录必须尚未创建。脚本从三个公开页面捕获浏览器画面，检查屏幕上的结果，编码 WebM，再从第一帧导出海报。需要自定义浏览器、FFmpeg 或站点时，可设置 BROWSER_BIN、FFMPEG_BIN 或 TOUR_BASE_URL。
