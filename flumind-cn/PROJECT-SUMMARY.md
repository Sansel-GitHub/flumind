# Flumind 项目总结

## 📊 项目概览

**项目名称**: Flumind - 思想永远自由  
**项目类型**: 思维导图/白板应用（SaaS）  
**技术栈**: Node.js + Express + PostgreSQL + React/Vue (前端原生 JS)  
**部署环境**: Ubuntu 20.04 LTS (8.129.160.42)  
**域名**: dev.flumind.cn  

---

## 🎯 核心功能

### 1. 可视化白板编辑器
- 拖拽式卡片编辑
- 连线和分组功能
- 力导向布局和网格对齐
- 暗色模式支持
- PNG 导出功能
- 演示模式

### 2. AI 智能生成
- **智谱 AI**: GLM-4-Flash 模型
- **DeepSeek**: 代码和文本生成
- **硅基流动**: Qwen2.5-VL-32B-Vision
- **即梦 AI**: Seedream 4.0 图片生成/编辑
- **Dify**: 工作流AI卡片生成/卡片内容编辑
- **知识框架**: 学习内容结构化

### 3. 用户系统
- JWT 认证
- 邮箱注册/登录
- 会员订阅系统
- 积分管理（AI 功能配额）
- 存储空间管理

### 4. 支付系统
- 微信支付 API V3
- 支付宝开放平台
- 订单管理
- 回调通知处理

### 5. 数据存储
- PostgreSQL + pgvector（向量搜索）
- 七牛云对象存储
- 本地文件系统（上传文件）
- 数据库迁移系统

### 6. 分享协作
- 生成只读分享链接
- 分享令牌管理
- 过期时间设置

### 7. 管理后台
- AI 提示词管理
- AI API 配置管理
- 用户数据统计
- 工作流管理

---

## 📁 项目统计

### 代码文件
- **前端核心文件**: 15+ 个
- **后端源文件**: 100+ 个
- **API 端点**: 50+ 个
- **数据库表**: 15+ 个
- **文档文件**: 30+ 个

### 技术栈
- **前端**: HTML5, CSS3, Vanilla JS, html2canvas, dagre.js
- **后端**: Node.js 18+, Express.js 4.x, Sequelize ORM
- **数据库**: PostgreSQL 14+, pgvector
- **AI**: 智谱 AI, DeepSeek, 硅基流动, 即梦 AI, Dify
- **支付**: 微信支付, 支付宝
- **存储**: 七牛云 OSS
- **部署**: PM2, Nginx, Docker

---

## 🏗️ 架构设计

### 前端架构
```
单页应用 (SPA)
├── HTML/CSS/JS (无框架)
├── API 客户端 (fetch)
├── 白板引擎 (原生 Canvas)
├── AI 集成 (调用后端 API)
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

### 数据流向
```
用户浏览器
    ↓
前端 (index.html)
    ↓
API 客户端 (api-client.js)
    ↓
后端路由 (routes/)
    ↓
控制器 (controllers/)
    ↓
服务 (services/)
    ↓
模型 (models/)
    ↓
PostgreSQL + pgvector
```

---

## 🔐 安全特性

- JWT 令牌认证
- 密码 bcrypt 加密
- CORS 配置
- 请求频率限制
- SQL 注入防护 (Sequelize ORM)
- XSS 防护 (helmet.js)
- 文件上传验证
- 七牛云 CDN 加速

---

## 📈 业务指标

### 用户系统
- 用户注册/登录
- 会员订阅
- 积分管理
- 存储配额

### AI 功能
- 智能生成
- 节点追问
- 工作流执行
- 历史记录

### 支付系统
- 微信支付
- 支付宝支付
- 订单管理
- 回调处理

---

## 🚀 部署架构

### 生产环境
```
用户
    ↓
Nginx (端口 80)
    ↓
Node.js (端口 3002)
    ↓
PostgreSQL + pgvector
    ↓
七牛云 OSS
```

### 服务器配置
- **操作系统**: Ubuntu 20.04 LTS
- **CPU**: 2 核
- **内存**: 4GB
- **存储**: 50GB SSD
- **域名**: flumind.cn
- **SSL**: Let's Encrypt

### 部署工具
- PM2 (进程管理)
- Nginx (反向代理)
- Docker (容器化)
- Git (版本控制)

---

## 📝 开发规范

### 代码规范
- JavaScript ES6+ 语法
- 模块化开发
- 中文注释
- 英文变量名
- 统一错误处理

### 数据库规范
- Sequelize ORM
- 数据库迁移
- 索引优化
- pgvector 向量搜索

### API 规范
- RESTful 设计
- 统一响应格式
- JWT 认证
- 错误码规范

---

## 🎨 UI/UX 特性

- 响应式设计
- 暗色模式
- 拖拽交互
- 实时预览
- 快捷键支持
- Toast 提示
- 加载状态

---

## 🔧 技术亮点

### 1. 原生 JavaScript 前端
- 无框架依赖
- 轻量级
- 高性能
- 易于维护

### 2. PostgreSQL + pgvector
- 支持向量搜索
- 语义相似度匹配
- 高性能查询

### 3. 多 AI 提供商
- 智谱 AI
- DeepSeek
- 硅基流动
- 即梦 AI
- Dify 工作流

### 4. 七牛云存储
- CDN 加速
- 文件管理
- 存储配额

### 5. Docker 容器化
- 环境一致性
- 快速部署
- 易于扩展

---

## 📚 文档

### 项目文档
- README.md - 项目主文档
- PROJECT-SUMMARY.md - 项目总结
- PROJECT_STRUCTURE.md - 项目结构说明
- DEPLOYMENT-GUIDE.md - 部署指南
- DATABASE_MIGRATION_GUIDE.md - 数据库迁移指南

### 功能文档
- AI_FEATURE_OPEN_TO_ALL.md - AI 功能开放说明
- ADMIN_HANDBOOK管理员.md - 管理员手册
- AI功能总览.md - AI 功能说明
- KEYBOARD-SHORTCUTS.md - 快捷键列表

### 开发文档
- docs/README.md - 文档目录
- docs/features/ - 功能文档
- docs/development/ - 开发文档
- docs/deployment/ - 部署文档

---

## 🎯 未来规划

### 短期计划
- 优化 AI 生成速度
- 增加更多模板
- 改进 UI/UX
- 增加导出格式

### 中期计划
- 移动端优化
- 团队协作
- 更多 AI 模型
- 国际化支持

### 长期计划
- 开源社区
- 插件系统
- API 开放平台
- 企业版

---

## 💰 商业模式

### 收入来源
- 会员订阅
- 积分充值
- 定制开发
- 企业服务

### 成本结构
- 服务器成本
- AI API 调用
- 存储成本
- 运维成本

---

## 🏆 项目优势

1. **技术先进**: Node.js + PostgreSQL + pgvector
2. **功能强大**: AI 生成、白板编辑、支付系统
3. **易于部署**: Docker 容器化
4. **文档完善**: 详细的开发和部署文档
5. **可扩展**: 模块化设计
6. **安全可靠**: JWT 认证、数据加密

---

## 📞 联系方式

- **开发者**: sansel@zhiyubrand.com
- **项目主页**: dev.flumind.cn
- **技术支持**: GitHub Issues

---

**总结时间**: 2026-03-22  
**项目状态**: 运行中  
**版本**: v2.0.0
