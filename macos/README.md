# Flumind Mac 本地试用版

试用者拿到 dist 里的 DMG 或 ZIP 和试用说明即可。发布前将 SHA256SUMS.txt 通过可信渠道发给对方。无需服务器或付费开发者账号。此构建使用本地临时签名，未经 Apple 公证，受管理设备可能禁止运行。

## 构建与验证

在 Mac 上安装命令行开发工具、与 Vite 8 兼容的 Node 22.12+ 及 pnpm。此版在 macOS 26.2、Swift 6.3.2、Node 25.2.1 下构建。项目根目录执行以下命令。

```sh
(cd frontend && pnpm install --frozen-lockfile)
(cd frontend && npm run test:run -- --maxWorkers=3)
macos/tests/compile.sh
macos/tests/run.sh
macos/build.sh
macos/tests/verify.sh
```

- 测试版在独立 WebKit 会话和 build/qa.* 的临时数据库内运行。首次进程编辑，第二个进程重读并导出。测试模拟前端事件，自动提供重命名文本和 PNG 输出位置。截图和 PNG 留在同目录内供复核。
- run.sh 也会执行 interactions.sh，在独立的 build/interaction.* 目录验证标题卡连接点、四角光标、共享分组实时缩放、拖动和缩放期间的复制保护、错位分支曲线、小地图及演示模式双击。复制测试直接调用页面接口并模拟快捷键，不写入系统剪贴板。Window-interactions.png 可用于复核连线效果。
- 构建脚本从 macos/Info.plist 读取版本号，重建同名 DMG 和 ZIP。要发布新版本，更新短版本号、构建号和试用说明。保留 bundle ID 和数据目录名。
- 验证脚本检查校验和、双架构、签名、两份包的内容和前端构建一致性。它会只读挂载并自动推出 DMG。临时产物在 build，最终包在 dist。图标处理、窗口测试和挂载磁盘映像需要普通 Mac 图形桌面权限。
- 首次在其他设备上试用时，特别检查系统下载隔离提示、⌘C / ⌘V、中文输入法、菜单保存、系统文件选择框和 ⌘Q。Intel 和旧系统需要独立实机验证。

## 维护者一键更新 GitHub

在访达双击项目根目录的 `一键更新GitHub.command`。它会提交当前项目中未忽略的新增、修改和删除，并把本地提交推送到 `Sansel-GitHub/flumind` 的 `main`。请先移走不打算公开的文件。有未合入的远端提交、部分暂存的文件或疑似凭据时，脚本会停止。

- 已有同版本标签时只更新源码，保留原下载。新版本请先完成上面的构建，可把更新说明放在 `macos/releases/版本号.md`。
- 脚本复用并校验 `dist` 中的 DMG 和 ZIP，不重装应用。安装包通过单独的 `codex/publish-mac-v版本号` 分支交给 [GitHub Actions](https://github.com/Sansel-GitHub/flumind/actions/workflows/publish-mac.yml)。发布任务沿用上次的 Windows 文件，核对所有下载文件后才公开新版。
- 终端显示「源码已同步」后请等到「已发布」。如网络中断，先查看上面的任务记录。上传中断可在 Actions 重跑同一任务，继续补齐草稿。

在项目根目录也可按需运行以下命令。

```sh
./一键更新GitHub.command --dry-run    # 只读预览，需联网
./一键更新GitHub.command --code-only  # 只提交并推送源码
```

## 代码入口与数据

- frontend/vite.desktop.config.js 将网页的网络入口替换成 frontend/desktop/entry.js。桌面版保留原白板交互和样式，不启用 WebSocket、Service Worker、Express 或登录。标准 web 构建仍走原后端。
- frontend/desktop/local-boards.js 负责读取、切换、复制、删除、自动保存、关闭前提交草稿。正文保存在 SQLite，localStorage 只记上次打开的白板 ID 和主题。写入按快照排队，版本冲突会拒绝覆盖。避免同时打开多个副本。
- macos/main.swift 管理原生窗口、菜单和退出前确认。WebBridge.swift 只向应用的本地主页面提供存储操作。网页使用 flumind 自定义协议读取打包资源和图片，不监听 HTTP 端口。主动打开网页链接会交给系统浏览器。
- macos/Store.swift 使用系统 SQLite 和独立图片目录。位置为 ~/Library/Application Support/Flumind/。退出后完整备份整个目录。各白板副本可能共享图片，不会自动清理孤立图片。这里的数据格式和原 backend/data/flumind.db 不同，不能直接互换。
- 应用保留社区版功能范围，不包含在线 AI、云分享、自动更新或旧数据迁移。AI 服务与 AI 卡片模块缺失时，对应单测按可选功能跳过。Mac 验证不覆盖原 Express 服务或商业版功能。

## 录制示例白板

安装上文的构建依赖，另备含 libx264 的 FFmpeg 和 ffprobe。在 Mac 图形桌面从项目根目录执行下面的命令。录制时保持演示窗口可见，避免操作它。

```sh
macos/demo/compile.sh
macos/demo/record.sh
# 用上一条命令打印的目录替换下方路径
macos/demo/encode.sh build/demo.XXXXXX
```

脚本使用独立的测试应用和临时 SQLite 库，模拟鼠标和键盘操作，只采集演示窗口的 WebKit 内容。可用 `macos/demo/record.sh --preview` 先生成初始白板截图。完整录制需要约 45 秒。编码会更新 `docs/demo/` 内的四张截图、MP4 和 GIF。剪辑时间以本机录制为准，在其他设备重新生成后请复核动图片段。演示脚本和临时数据不会打进试用包。
