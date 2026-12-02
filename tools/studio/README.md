# 写制作日志

双击仓库根目录的 **编辑我的个人网站.cmd**，在浏览器选 **写制作日志**。

1. 在 GitHub 仓库打开 **Commits**，点进这一次提交，复制完整网页地址。地址末尾应是 40 位 SHA。
2. 粘贴地址，点 **从本机核对**。编辑器只读网站所在工作区中、origin 与该地址相符的 Git 仓库。若没有本机副本，可点 **从 GitHub 读取公开提交**，匿名查看该公开版本。
3. 进入相应目录，选一份源码、测试或说明文件。作者和北京时间取自 Git 提交的作者记录；文件列表来自该提交，工作区中的未提交修改不会进入列表。
4. 填写中英文标题与短文。切换预览语言检查文字，点 **保存到本机**。数据在 `data/logbook.json`，页面在 `log/index.html` 和 `log/en/index.html`。向公众发布时再使用 GitHub Desktop 提交、推送。

要改旧日志，直接在 **要编辑的记录** 里选它。旧条目的提交、日期、作者和依据路径会保留。遇到另一窗口先保存，比较区会显示磁盘上的文字，输入框保留本稿。选 **保留草稿，按最新版本预览** 后，仍须自己点击保存。

本机核对不查询仓库当前是否公开；Git 作者名是提交对象中记录的署名。联网入口只接受 `github.com/TTKK-TK/仓库/commit/完整SHA`，由本机 Node 访问固定的 GitHub REST 公开读取接口，不使用令牌、账号登录或邮箱。编辑页和保存接口只在启动器的随机回环端口上提供。

验证命令：

```sh
node --test tests/studio.test.mjs tests/studio-log.test.mjs
node tests/studio-log-browser.mjs
```

浏览器验收需要 Playwright Chromium，可通过 `STUDIO_ENGINE`、`PLAYWRIGHT_MODULE`、`BROWSER_BIN` 使用已有安装。测试会在系统临时目录新建 Git 仓库，结束时清理。正式的 `data/` 和公开页面不会用于测试写入。
