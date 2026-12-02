# TTKK-TK · 个人网站

**[打开中文作品集](https://ttkk-tk.github.io/)**　·　[English portfolio](https://ttkk-tk.github.io/en/)　·　[GitHub 个人主页](https://github.com/TTKK-TK)

首页的合成地形可以用鼠标拖动，也可以用左右方向键旋转。关闭脚本时会显示同一座山的静态图。三张精选作品配图分别取自流域地形台、声音频谱编辑台和课表修复台的运行画面。

[完整中文作品目录](https://ttkk-tk.github.io/work/) 和 [English directory](https://ttkk-tk.github.io/en/work/) 保留了八个演示、源码和复核方法。目录可以按用途筛选或搜索，也能拖动分隔线比较同一块地形的原始高程与洼地填深。

**[下载 Windows x64 离线版（14.52 MB）](https://github.com/TTKK-TK/TTKK-TK.github.io/releases/download/offline-v1.1.0/TTKK-Portfolio-windows-x64.zip)** · [Linux、Apple 芯片 Mac 和校验清单](https://github.com/TTKK-TK/TTKK-TK.github.io/releases/tag/offline-v1.1.0)。解压后打开 `Portfolio.exe`，八个工具及 Word 比较所需的运行包都从本机读取。[构建与断网验收](offline/README.md)

## 本地预览

```sh
node tools/serve.mjs
node --test
node tools/build.mjs --check
```

打开 <http://127.0.0.1:4179>。两种语言的 HTML 已生成，浏览作品和查看验证入口无需 JavaScript。筛选、搜索和交互地图使用原生浏览器接口。

首页中英文文案位于 [tools/personal.mjs](tools/personal.mjs)，目录数据位于 [data/projects.mjs](data/projects.mjs)。修改后运行 `node tools/build.mjs` 更新页面。[截图说明](docs/SCREENS.md)列出原目录截图的来源。首页的 Bricolage Grotesque 字体随站点提供，[使用许可见此](assets/personal/bricolage-LICENSE.txt)。
