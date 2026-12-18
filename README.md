# Flumind · 给思考者的私人白板

Flumind 是一款思维导图和自由白板工具。**Mac 版完全在本地运行**，无需注册，断网也能用。白板、文字和图片都保存在你的 Mac 上，Flumind 不会把它们上传到云端。

有些想法还说不清楚，也暂时不想给别人看。双击空白处，写下半句话，挑一种喜欢的颜色。等第二个念头出现，再把它们连起来。

[![下载 Mac 版 DMG](docs/demo/download-mac.svg)](https://github.com/Sansel-GitHub/flumind/releases/latest/download/Flumind.dmg)

macOS 13 或更新版本 · Apple 芯片与 Intel 通用 · [版本记录与 SHA-256 校验](https://github.com/Sansel-GitHub/flumind/releases/latest)

**[下载 41 秒操作录像 · 1080p](https://github.com/Sansel-GitHub/flumind/raw/refs/heads/main/docs/demo/market.mp4)**　·　[看完整截图与导入示例](docs/demo/)　·　[Mac 试用说明](macos/试用说明.txt)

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

复制照片或截图，回到白板按 **⌘V**。画布上会出现一张图片卡。把它连到「光线」和「声音」两张文字卡，写下下次拍摄想试的角度、想留下的声音。

![Flumind Mac 版实际白板。中间是粘贴进来的手冲咖啡照片，左侧连着短片选题，右侧连着两张拍摄笔记。](docs/demo/story.png)

<sub>画面中的[手冲咖啡照片](https://images.unsplash.com/photo-1442512595331-e89e73853f31?w=1200&q=90)来自 Unsplash，由剪贴板粘贴到白板。</sub>

## 从备稿到录屏

**备稿时**，按住 Shift 多选「光线」和「声音」，按 ⌘G 编组，给这组卡片取名「拍摄笔记」。右键分组可以改标签、颜色和边框。按 ⌘⇧G 可解组。

**录屏时**，打开你常用的录屏工具，再点 Flumind 的「演示」。工具栏和小地图会收起。讲到哪张卡片，就双击它，让画面平滑放大、居中。双击空白处不会误建卡片，按 Esc 回到编辑视图。

[查看演示模式截图](docs/demo/focus.png) · [查看深色白板](docs/demo/dark.png) · [把市集示例导入自己的白板](docs/demo/README.md#试着做一遍)

## 卡片多了，有两种整理方式

打开「辅助整理」，按眼下想做的事选一种。

| 想做什么 | 选择 | 效果 |
| --- | --- | --- |
| 看清哪些想法彼此相关 | 自动聚合 | 根据连线调整卡片位置，让相连的卡片靠拢。 |
| 逐条对照素材、检查遗漏 | 网格对齐 | 把散落的卡片排成整齐的行列，也可以按 ⌘⇧L。 |

从卡片边缘的圆点拖出连线，拖动四角调整大小。点「适应视图」，整张导图就回到眼前。

![拖动标题卡右侧连接点添加新分支，再回到全图](docs/demo/connecting.gif)

## 你的想法存在哪里？

Mac 版自动保存到本机，按 ⌘S 也能手动保存。它没有账号和云同步，换电脑时需要自己带走数据。

- **给朋友看**　点「导出」生成 PNG，分享一张图片。
- **给自己备份**　先退出 Flumind。在访达按 ⌘⇧G，输入 `~/Library/Application Support/Flumind/`，复制整个文件夹。保留其中的 `Boards.sqlite` 和 `Images`，才能恢复可编辑的白板和图片。

Mac 试用包采用本地临时签名，未经 Apple 公证。首次打开前请核对下载来源和校验值，详见[安装与备份说明](macos/试用说明.txt)。

---

## 开发与自托管

[Mac 构建、测试与录制说明](macos/README.md) · [网页版](https://flumind.cn) · [反馈问题](https://github.com/Sansel-GitHub/flumind/issues)

本仓库基于 Flumind 社区版开发。Mac 版与网页版使用独立的数据目录，网页白板不会自动导入 Mac 版。上文关于完全本地运行的说明仅适用于 Mac 版。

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
