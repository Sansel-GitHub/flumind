# 构建 Flumind Windows x64

Windows 版通过 WebView2 加载同一套桌面前端，使用 Windows 自带的 SQLite。应用在进程内解析虚拟地址 https://flumind.invalid，不开启 HTTP 服务。Images 目录单独存放图片。WebView2 的用户配置位于同一数据目录下的 WebView2 子目录。

## 本地构建

在干净的 Windows x64 工作目录中准备 PowerShell 7、.NET SDK 8 或更新版本、.NET Framework 4.8 开发包、WebView2 Runtime、Node.js 22.12+、pnpm 10 和 NSIS 3。构建脚本找不到 NSIS 时会尝试使用 Chocolatey 安装。首次构建需要联网获取依赖。

从仓库根目录执行以下命令。

```powershell
pnpm --dir frontend install --frozen-lockfile
./windows/build.ps1
./windows/test.ps1
```

构建脚本从 `windows/Flumind.csproj` 读取版本号供安装程序使用，在 dist 中生成 Flumind-Setup-x64.exe、Flumind-Windows-x64.zip 和 Windows-SHA256SUMS.txt。重复构建前须将旧的 build/win-app 目录和旧 ZIP 移出，避免带入上次构建的文件。测试使用独立的临时白板和调试版客户端。正式程序不包含测试脚本和测试入口。

## 自动验证

在 Actions 中手动运行 Windows desktop 或推送到 `codex/build-windows-v*` 分支可以生成短期构建产物。自动化在 Windows Server 2025 托管环境验证建卡、连线、四角缩放、分组跟随、复制保护、演示聚焦、图像、PNG 导出、切换白板、重启恢复、静默安装、版本号、文件一致性、启动与卸载。卸载验证仅在干净的托管环境执行。发布前还应在目标用户设备核对首次启动提示、输入法、系统剪贴板和高 DPI 显示。

Mac 和 Windows 的图片地址格式不同，暂不支持直接跨系统搬移数据库。请在原系统上恢复备份。
