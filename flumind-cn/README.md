# Flumind - 思想永远自由

Flumind 是一个可视化思维导图/白板应用，支持拖拽式卡片编辑、连线、分组和力导向布局。

## 稳定版

线上稳定版请访问 **[flumind.cn](https://flumind.cn)**，功能完整、体验流畅。

本仓库为匆忙开源的社区版，代码质量不佳，欢迎大家优化、解耦、提交 PR。

## 坦诚说

这个项目是我们第一次开发，代码结构混乱，属于典型的"屎山"。匆忙开源是为了让更多人能用到基础白板功能，也希望借助社区力量逐步改善代码质量。如果你被代码恶心到了，我们深表歉意——欢迎提交 PR 让它变得更好。

## 数据存储

所有数据存储在本地：

| 数据类型 | 存储位置 | 说明 |
|---------|---------|------|
| 白板数据 | `backend/data/flumind.db` | SQLite，自动创建 |
| 上传图片 | `backend/uploads/` | 本地文件系统 |

## 快速开始

Node.js 18+

```bash
cd flumind-cn

# 后端
cd backend && npm install && cp .env.example .env
# 编辑 .env，将 JWT_SECRET 改为任意字符串
node src/server.js   # 端口 5555

# 前端（另开终端）
cd ../frontend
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
