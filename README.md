# Flumind · 给思考者的私人白板

Flumind 是一款思维导图和自由白板工具。**Windows 和 Mac 版都在本地运行**，无需注册，断网也能用。白板、文字和图片都保存在你的电脑上，Flumind 不会把它们上传到云端。

有些想法还说不清楚，也暂时不想给别人看。双击空白处，写下半句话，挑一种喜欢的颜色。等第二个念头出现，再把它们连起来。

[![下载 Windows 版 EXE](docs/demo/download-windows.svg)](https://github.com/Sansel-GitHub/flumind/releases/latest/download/Flumind-Setup-x64.exe)　[![下载 Mac 版 DMG](docs/demo/download-mac.svg)](https://github.com/Sansel-GitHub/flumind/releases/latest/download/Flumind.dmg)

- **Windows 10 22H2 / 11 x64**　可选 [免安装 ZIP](https://github.com/Sansel-GitHub/flumind/releases/latest/download/Flumind-Windows-x64.zip)。需要 WebView2 运行时，详见 [Windows 说明](windows/README.md)。
- **macOS 13 及以上**　支持 Apple 芯片和 Intel 处理器。查看 [Mac 说明](macos/试用说明.txt)。

**[下载 41 秒操作录像 · 1080p](https://github.com/Sansel-GitHub/flumind/raw/refs/heads/main/docs/demo/market.mp4)**　·　[看完整截图与导入示例](docs/demo/)　·　[发布记录和文件校验](https://github.com/Sansel-GitHub/flumind/releases/latest)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/demo/dark.png">
  <img src="docs/demo/map.png" alt="虚构的山野咖啡周末市集白板，12 张卡片分为限定菜单、开摊准备、来客互动和收摊复盘四组">
</picture>

## 先把想法放下来

一张卡片可以只有一个问号，也可以放进一张图和几段文字。拖动卡片，曲线跟着舒展开。晚上点一下「关灯」，换成深色画布，接着想。

- **用颜色分清思路。** 双击卡片，在编辑面板里挑颜色。比如用薄荷绿记灵感，浅蓝放资料，珊瑚粉留给还想再推敲的句子。
- **右键加一个 Emoji。** 💡 标出突然想到的点子，❓ 留住没想通的问题，✅ 记下已经做完的事。下次打开白板，一眼就能找到上次停下的地方。

## 把喜欢的照片贴进导图

看到一张光线很美的手冲咖啡照片，想记住的也许是水滴透光的那一瞬。

复制照片或截图，回到白板按 **Ctrl+V**（Mac 用 **⌘V**）。画布上会出现一张图片卡。把它连到「光线」和「声音」两张文字卡，写下下次拍摄想试的角度、想留下的声音。

![Flumind Mac 版实际白板。中间是粘贴进来的手冲咖啡照片，左侧连着短片选题，右侧连着两张拍摄笔记。](docs/demo/story.png)

<sub>画面中的[手冲咖啡照片](https://images.unsplash.com/photo-1442512595331-e89e73853f31?w=1200&q=90)来自 Unsplash，由剪贴板粘贴到白板。</sub>

## 从备稿到录屏

**备稿时**，按住 Shift 多选「光线」和「声音」，按 Ctrl+G（Mac 用 ⌘G）编组，给这组卡片取名「拍摄笔记」。右键分组可以改标签、颜色和边框。按 Ctrl+Shift+G（Mac 用 ⌘⇧G）可解组。

**录屏时**，打开你常用的录屏工具，再点 Flumind 的「演示」。工具栏和小地图会收起。讲到哪张卡片，就双击它，让画面平滑放大、居中。双击空白处不会误建卡片，按 Esc 回到编辑视图。

[查看演示模式截图](docs/demo/focus.png) · [查看深色白板](docs/demo/dark.png) · [把市集示例导入自己的白板](docs/demo/README.md#试着做一遍)

## 卡片多了，有两种整理方式

打开「辅助整理」，按眼下想做的事选一种。

| 想做什么 | 选择 | 效果 |
| --- | --- | --- |
| 看清哪些想法彼此相关 | 自动聚合 | 根据连线调整卡片位置，让相连的卡片靠拢。 |
| 逐条对照素材、检查遗漏 | 网格对齐 | 把散落的卡片排成整齐的行列，快捷键为 Ctrl+Shift+L（Mac 用 ⌘⇧L）。 |

从卡片边缘的圆点拖出连线，拖动四角调整大小。点「适应视图」，整张导图就回到眼前。

![拖动标题卡右侧连接点添加新分支，再回到全图](docs/demo/connecting.gif)

## 让 AI 帮你画第一稿

把一篇文章、一次访谈或一份会议记录交给支持 MCP 的本机 Agent，它就能在 Flumind 里新建白板，排好卡片、图片和连线。你可以接着拖动、补充、编组，再切到演示模式讲给别人听。

[可选的 Flumind MCP 接入说明](mcp-server/README.md) · 每个 Agent 默认只能通过工具访问自己创建的白板。MCP 在本地运行，使用云端 AI 时，客户端可能把你授权读取的内容发给模型服务商。

## 你的想法存在哪里？

桌面版自动保存到本机，也可按 Ctrl+S（Mac 用 ⌘S）手动保存。不同设备之间不会自动同步。

- **给朋友看**　点「导出」生成 PNG，分享一张图片。
- **给自己备份**　先退出 Flumind，从下表的目录一起复制 `Boards.sqlite` 和 `Images` 文件夹，才能恢复可编辑的白板和图片。

| 系统 | 如何打开数据目录 |
| --- | --- |
| Windows | 在文件资源管理器地址栏输入 `%LOCALAPPDATA%\Flumind` |
| Mac | 在访达按 ⌘⇧G，输入 `~/Library/Application Support/Flumind/` |

Windows 试用包未签名，Mac 试用包采用本地临时签名，未经 Apple 公证。首次打开前请在[发布页](https://github.com/Sansel-GitHub/flumind/releases/latest)核对来源和 SHA-256。

---

## 开发与自托管

[Windows 构建与测试](windows/BUILD.md) · [Mac 构建、测试与录制说明](macos/README.md) · [网页版](https://flumind.cn) · [反馈问题](https://github.com/Sansel-GitHub/flumind/issues)

本仓库基于 Flumind 社区版开发。桌面版与网页版使用独立的数据目录，网页白板不会自动导入桌面版。上文关于本地运行的说明适用于 Windows 和 Mac 桌面版。

<details>
<summary>在自己的服务器或电脑上运行网页版</summary>

### 网页版数据存储

自托管网页版将数据保存在运行后端的机器上。

| 数据类型 | 存储位置 | 说明 |
|---------|---------|------|
| 白板数据 | `backend/data/flumind.db` | SQLite，自动创建 |
| 上传图片 | `backend/uploads/` | 本地文件系统 |

### 启动网页版

前端建议使用 Node.js 22.12+ 和 pnpm。

```bash
cd flumind

# 后端
cd backend && npm install && cp .env.example .env
# 编辑 .env，将 JWT_SECRET 改为任意字符串
node src/server.js   # 端口 5555

# 前端（另开终端，从仓库根目录执行）
cd frontend
npm install -g pnpm && pnpm install
npx vite --port 5666
```

打开 `http://localhost:5666/`

</details>

欢迎提交问题和改进建议。反馈时请注明系统版本和复现步骤，附图前请遮住私人内容。

[MIT License](LICENSE)
