# Flumind 0.1.2 · Windows x64 本地试用版

支持 Windows 10 22H2、Windows 11 的 x64 电脑。安装版和 ZIP 版使用同一份本机白板。无需账号、Node.js 或后台服务器。

- 安装版运行 Flumind-Setup-x64.exe，安装在当前用户目录，从开始菜单启动。
- ZIP 版先完整解压到一个新文件夹，再启动 Flumind.exe。不要单独移动 EXE。
- 使用系统的 .NET Framework 4.8 和 Microsoft Edge WebView2 Runtime。若缺少后者，请安装[微软 WebView2 Evergreen x64](https://developer.microsoft.com/microsoft-edge/webview2/)，再重新打开应用。
- 试用包没有付费代码签名，系统可能显示未知发布者提示。请从[项目发布页](https://github.com/Sansel-GitHub/flumind/releases)获取，核对 Windows-SHA256SUMS.txt 和下载文件的 SHA-256。来源不明或校验不符请停止安装，保留系统保护设置。

## 0.1.2 更新

- 鼠标移到卡片四角会显示方向箭头，拖动时保持缩放方向。
- 调整卡片大小时，所有包含这张卡片的分组边界都会跟着变化。
- 拖动或缩放时避免误复制覆盖剪贴板，松手后仍可立即按 Ctrl+C 复制。

## 使用与备份

双击空白处或按 N 新建卡片。双击卡片编辑，按 Esc 完成。拖动边缘圆点连线，Ctrl+V 粘贴图片，Shift 多选后按 Ctrl+G 编组。演示时双击卡片聚焦，按 Esc 退出。自动保存，也可按 Ctrl+S 手动保存。导出 PNG 适合查看，不能恢复成可编辑白板。

退出程序后，在资源管理器地址栏输入 `%LOCALAPPDATA%\Flumind`。一起备份 Boards.sqlite 和 Images 文件夹。卸载或删除应用会保留白板。更新时先退出所有窗口，避免同时打开多个版本。不同电脑和 Mac 版各自保存数据，不自动同步。
