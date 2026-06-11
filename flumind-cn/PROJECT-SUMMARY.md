# Flumind 项目总结

## 项目概览

**项目名称**: Flumind - 思想永远自由
**项目类型**: 思维导图/白板应用
**技术栈**: Node.js + Express + SQLite/PostgreSQL + Vanilla JS

## 核心功能

### 1. 可视化白板编辑器
- 拖拽式卡片编辑
- 连线和分组功能
- 力导向布局和网格对齐
- 暗色模式支持
- PNG 导出功能
- 演示模式

### 2. AI 智能生成
- 智谱 AI: GLM-4-Flash 模型
- DeepSeek: 代码和文本生成
- 硅基流动: Qwen2.5-VL-32B-Vision
- 即梦 AI: Seedream 4.0 图片生成/编辑
- 知识框架: 学习内容结构化

### 3. 数据存储
- SQLite（默认）/ PostgreSQL
- 七牛云对象存储（可选）
- 本地文件系统
- 数据库迁移系统

### 4. 分享协作
- 生成只读分享链接
- 过期时间设置

## 架构设计

### 前端架构
```
单页应用 (SPA)
├── HTML/CSS/JS (ES6 模块化)
├── API 客户端
├── 白板引擎 (原生 Canvas)
├── AI 集成
└── PWA (Service Worker)
```

### 后端架构
```
Express.js 应用
├── 路由层 (routes/)
├── 控制器层 (controllers/)
├── 服务层 (services/)
├── 模型层 (models/ - Sequelize)
├── 中间件层 (middlewares/)
└── 工具层 (utils/)
```

## 多 AI 提供商

- 智谱 AI (GLM-4-Flash)
- DeepSeek
- 硅基流动 (SiliconFlow / Qwen)
- 火山引擎即梦 AI (Seedream 4.0)

## 许可证

MIT License - 查看 [LICENSE](LICENSE) 文件
