# Flumind · 思想永远自由

在一张白板上记下想法，拖动卡片整理关系，双击聚焦讲给别人听。Flumind 支持卡片连线、分组、自动布局和 PNG 导出。

[![下载 Mac 版 DMG](docs/demo/download-mac.svg)](https://github.com/Sansel-GitHub/flumind/releases/latest/download/Flumind.dmg)

macOS 13 或更新版本 · Apple 芯片与 Intel 通用 · [版本记录与 SHA-256 校验](https://github.com/Sansel-GitHub/flumind/releases/latest)

**[下载 41 秒操作录像 · 1080p](https://github.com/Sansel-GitHub/flumind/raw/refs/heads/main/docs/demo/market.mp4)**　·　[看完整截图与导入示例](docs/demo/)　·　[Mac 试用说明](macos/试用说明.txt)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/demo/dark.png">
  <img src="docs/demo/map.png" alt="虚构的山野咖啡周末市集白板，12 张卡片分为限定菜单、开摊准备、来客互动和收摊复盘四组">
</picture>

## 从一张卡片到一张活动计划图

假设你在筹备「山野咖啡」的周末市集。菜单和排班都定好了，收摊后怎么把顾客的反馈用到下周的菜单里？

双击空白处新建任务，写下「挑 3 条建议改下周菜单」。从「收摊复盘」右侧的圆点拖到新卡片，再点「适应视图」，就能看到它在整份计划里的位置。

![从标题卡拖线到新任务，再回到整张白板](docs/demo/connecting.gif)

## Mac 本地试用版 0.1.1

支持 macOS 13 及以上版本、Apple 芯片和 Intel 处理器。安装后可离线使用，无需账号或服务器。试用包采用本地临时签名，未经 Apple 公证。

- 已拿到 DMG 或 ZIP 的试用者可查看[安装和备份说明](macos/试用说明.txt)。
- 从源码构建请查看 [Mac 构建及验证步骤](macos/README.md)。生成的安装包在项目根目录的 `dist/` 下。
- 本机白板位于 `~/Library/Application Support/Flumind/`，与网页版数据分开保存。

## 网页版

线上稳定版请访问 **[flumind.cn](https://flumind.cn)**，功能完整、体验流畅。

本仓库为匆忙开源的社区版，代码质量不佳，欢迎大家优化、解耦、提交 PR。

## 坦诚说

这个项目是我们第一次开发，代码结构混乱，属于典型的"屎山"。匆忙开源是为了让更多人能用到基础白板功能，也希望借助社区力量逐步改善代码质量。如果你被代码恶心到了，我们深表歉意——欢迎提交 PR 让它变得更好。

### 网页版数据存储

所有数据存储在本地：

| 数据类型 | 存储位置 | 说明 |
|---------|---------|------|
| 白板数据 | `backend/data/flumind.db` | SQLite，自动创建 |
| 上传图片 | `backend/uploads/` | 本地文件系统 |

### 启动网页版

Node.js 18+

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

## 修改说明

基于 Flumind 商业版精简：

- 移除注册/登录、AI、支付、会员、积分、推广、资产库、管理后台
- 七牛云 → 本地存储，PostgreSQL → SQLite
- 清理硬编码配置

## 贡献

欢迎提交 PR：优化代码结构、解耦模块、修复 bug、添加测试。

## 许可证

MIT License
