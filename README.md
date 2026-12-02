# TTKK-TK · 个人网站

[打开个人主页](https://ttkk-tk.github.io/) · [English site](https://ttkk-tk.github.io/en/) · [English README](README.en.md)

[![TTKK-TK 的个人主页，右侧是一块由等高线切片组成的山体](assets/personal/share-zh.jpg)](https://ttkk-tk.github.io/)

从同一块 57 × 57 的山地可以追一滴水、印一张版画，也能写出四小节旋律。站里的工具都配有能动手改的样例。比如在默认网络图上断开 D–E，从 A 到 G 就有两条同为 12 毫秒的最短路。[实验室](https://ttkk-tk.github.io/lab/) · [动手复算](https://ttkk-tk.github.io/bench/)

## 展示作品

- **发给别人**　从[展示清单](https://ttkk-tk.github.io/show/)挑几件作品，排好顺序后分享。也可以下载[中英文一页纸](https://ttkk-tk.github.io/brief/)，PDF 里保留了项目链接。
- **看一个真实改动**　[八篇项目手记](https://ttkk-tk.github.io/notes/)分别对应八个工具。可以打开[完整目录](https://ttkk-tk.github.io/work/)试用，也可以从[制作日志](https://ttkk-tk.github.io/log/)直接回到当时的文件与提交。
- **看工程细节**　[首页地形实测](https://ttkk-tk.github.io/log/terrain/)保留了改动前后的 94 个计时读数，可以在自己的浏览器重建同一座山。要找底层实现，可以打开[只看 WebAssembly 的作品目录](https://ttkk-tk.github.io/work/?q=WebAssembly#projects)。
- **断网演示**　[Windows x64 整站 ZIP（26.84 MB）](https://github.com/TTKK-TK/TTKK-TK.github.io/releases/download/personal-v1.2.0/TTKK-Site-Demo-windows-x64.zip) 完整解压后双击 `Portfolio.exe`。1.2 收录六个互动实验、两部带字幕的录像、八篇手记和八个工具，可导出现场复算记录、作品海报和离线展示册。[Linux、Apple 芯片 Mac 与校验值](https://github.com/TTKK-TK/TTKK-TK.github.io/releases/tag/personal-v1.2.0) · [三平台原生运行记录](https://github.com/TTKK-TK/TTKK-TK.github.io/actions/runs/46962073507)

## 更新自己的网站

1. **在电脑上编辑。** 安装 Node.js 22 或更新版本，在仓库文件夹双击 **编辑我的个人网站.cmd**。其他系统运行 `npm run studio`。
2. **挑首页作品。** 改介绍、加自己的项目或写制作日志，再从「首页精选」挑 1 至 3 件。看一眼中英文预览，点 **保存到本机**。
3. **发布。** 在 GitHub Desktop 选中 `TTKK-TK.github.io`，看左边列出的修改。在 **Summary** 写下这次改了什么，点 **Commit to main**，再点 **Push origin**。等 GitHub 的 Pages 构建完成，打开个人主页看结果。

[编辑器操作图文说明](tools/studio/README.md) · [个人介绍和精选配置](data/profile.json) · [个人项目清单](data/owner-projects.json)

## 本地运行和核对

```sh
npm start
```

打开 <http://127.0.0.1:4179>。浏览器测试使用仓库锁定的 Playwright 版本。

```sh
npm ci
npx playwright install chromium
npm run check
npm test
npm run test:browser
```

网站使用 AI 辅助开发。截图取自运行中的工具，算法和音频读数各有对应样例。[无障碍验收方法](docs/ACCESSIBILITY.md) · [离线版构建](portable/README.md) · [字体许可](assets/personal/bricolage-LICENSE.txt)
