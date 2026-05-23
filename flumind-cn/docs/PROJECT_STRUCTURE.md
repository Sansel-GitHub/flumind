# Flumind 项目结构完整指南

## 📋 项目概述

Flumind 是一个思维导图/白板应用，集成了 AI 功能、用户认证、云端同步和国内支付系统。项目采用前后端分离架构，前端使用原生 JavaScript，后端使用 Node.js + Express。

---

## 🗂️ 顶级目录结构

### 核心业务目录

#### **`frontend/`** - 前端应用
前端是一个单页应用（SPA），使用原生 JavaScript 实现，无框架依赖。

**主要文件：**
- `index.html` - 主入口 HTML 页面
- `app.js` - 核心应用逻辑（白板编辑、卡片管理、AI 功能）
- `api-client.js` - API 客户端，处理所有后端通信
- `style.css` - 全局样式表
- `sw.js` - Service Worker（离线支持）
- `brand-config.js` - 品牌配置（颜色、主题等）

**子目录：**
- `icons/` - PWA 应用图标（192px、512px）
- `images/` - 静态图片资源（推荐海报等）
- `tests/` - 前端测试文件和测试文档

**特殊文件：**
- `admin-ai.html` - AI 提示词管理后台
- `flumind-mgmt-dashboard-x7k9p2w5.html` - 管理员仪表板
- `referral.html` - 推荐系统页面
- `sidebar-preview.html` - 侧边栏预览页面
- `manifest.json` - PWA 清单文件
- `demoBoardTemplate.json` - 演示白板模板

#### **`backend/`** - 后端服务
Node.js + Express 后端，提供 RESTful API。

**主要文件：**
- `package.json` - 项目依赖配置
- `pnpm-lock.yaml` - 依赖锁定文件
- `.env` - 环境变量（敏感信息）
- `.env.example` - 环境变量模板
- `Dockerfile` - Docker 镜像配置
- `DEPLOYMENT-GUIDE.md` - 部署指南

**核心目录 (`src/`)：**

```
backend/src/
├── config/              # 配置模块
│   ├── ai.js           # AI 提供商配置（智谱、DeepSeek、硅基流动、火山引擎）
│   ├── database.js     # 数据库连接配置（PostgreSQL）
│   ├── jwt.js          # JWT 令牌配置
│   ├── payment.js      # 支付配置（微信、支付宝）
│   └── qiniu.js        # 七牛云存储配置
│
├── models/             # 数据模型（Sequelize ORM）
│   ├── User.js         # 用户模型
│   ├── Board.js        # 白板模型
│   ├── Card.js         # 卡片模型
│   ├── Connection.js   # 连线模型
│   ├── Share.js        # 分享链接模型
│   ├── AIPromptConfig.js # AI 提示词配置模型
│   ├── AIGenerationHistory.js # AI 生成历史
│   ├── AIExecutionHistory.js # AI 执行历史
│   ├── AIPromptConfig.js # AI 提示词配置
│   ├── ContextMemory.js # 上下文记忆
│   ├── CreditTransaction.js # 积分交易
│   ├── Feedback.js     # 反馈模型
│   └── Payment.js      # 支付订单模型
│
├── controllers/        # 控制器（业务逻辑）
│   ├── authController.js # 认证（注册、登录）
│   ├── boardController.js # 白板管理
│   ├── cardController.js # 卡片管理
│   ├── shareController.js # 分享功能
│   ├── aiController.js # AI 生成功能
│   ├── aiExpansionController.js # AI 节点扩展
│   ├── paymentController.js # 支付处理
│   ├── adminAIPromptController.js # AI 提示词管理
│   ├── adminAIConfigController.js # AI API 配置管理
│   ├── uploadController.js # 文件上传
│   ├── referralController.js # 推荐系统
│   ├── adminReferralController.js # 管理员推荐系统
│   ├── creditsController.js # 积分管理
│   ├── memberController.js # 会员管理
│   ├── storageController.js # 存储管理
│   ├── workspaceController.js # 工作区管理
│   ├── workspacePanelController.js # 工作区面板
│   └── difyWorkflowController.js # Dify 工作流
│
├── routes/             # 路由定义
│   ├── auth.js         # 认证路由
│   ├── boards.js       # 白板路由
│   ├── cards.js        # 卡片路由
│   ├── share.js        # 分享路由
│   ├── ai.js           # AI 路由
│   ├── aiContext.js    # AI 上下文路由
│   ├── payment.js      # 支付路由
│   ├── admin.js        # 管理员路由
│   ├── upload.js       # 上传路由
│   ├── referral.js     # 推荐系统路由
│   ├── adminReferral.js # 管理员推荐系统路由
│   ├── credits.js      # 积分管理路由
│   ├── member.js       # 会员管理路由
│   ├── storage.js      # 存储管理路由
│   ├── workspace.js    # 工作区路由
│   ├── workspacePanel.js # 工作区面板路由
│   ├── promptAssets.js # 提示词资产路由
│   └── difyWorkflows.js # Dify 工作流路由
│
├── middlewares/        # 中间件
│   ├── auth.js         # JWT 认证中间件
│   ├── errorHandler.js # 错误处理中间件
│   ├── aiErrorHandler.js # AI 错误处理中间件
│   ├── validation.js   # 数据验证中间件
│   ├── logger.js       # 日志中间件
│   ├── admin.js        # 管理员权限中间件
│   ├── aiPermission.js # AI 权限中间件
│   ├── permission.js   # 权限中间件
│   └── credits.js      # 积分中间件
│
├── services/           # 业务服务层
│   ├── aiService.js    # AI 调用服务
│   ├── paymentService.js # 支付服务
│   ├── uploadService.js # 文件上传服务
│   ├── emailService.js # 邮件服务
│   └── fileStorage.js  # 文件存储服务
│
├── utils/              # 工具函数
│   ├── validators.js   # 数据验证工具
│   ├── formatters.js   # 数据格式化工具
│   ├── errors.js       # 自定义错误类
│   └── constants.js    # 常量定义
│
├── migrations/         # 数据库迁移脚本
│   ├── 001-enable-pgvector.js # 启用 pgvector 向量搜索
│   ├── 002-create-ai-execution-history.js # 创建 AI 执行历史表
│   ├── 003-create-context-memory.js # 创建上下文记忆表
│   ├── 004-create-prompt-assets.js # 创建提示词资产表
│   ├── 005-add-card-type-to-prompt-assets.js # 添加卡片类型字段
│   ├── 005-add-demo-board-flag.js # 添加演示白板标志
│   ├── 006-create-workspace-panel.js # 创建工作区面板表
│   ├── add-ai-expansion-logs.js # 添加 AI 扩展日志
│   ├── add-ai-features.js # 添加 AI 功能
│   ├── add-ai-prompt-configs.js # 初始化 AI 提示词
│   ├── add-credits-cost-to-scenarios.js # 添加场景积分成本
│   ├── add-parameters-to-knowledge-framework.js # 添加知识框架参数
│   ├── add-permission-system-optimization.js # 权限系统优化
│   ├── add-referral-fields.js # 添加推荐字段
│   ├── add-referral-system.js # 添加推荐系统
│   ├── add-shanxi-8-steps.js # 添加善犀 8 步法
│   ├── add-user-settings-table.js # 添加用户设置表
│   ├── add-workspace-tables.js # 添加工作区表
│   ├── initialize-existing-users.js # 初始化现有用户
│   ├── migrate-to-markdown.js # 迁移到 Markdown 格式
│   ├── rename-scenarios.js # 重命名场景
│   └── update-knowledge-framework-prompt.js # 更新知识框架提示词
│
├── scripts/            # 工具脚本
│   ├── seed.js         # 数据库种子脚本
│   └── run-property-tests.js # 属性测试脚本
│
├── tests/              # 后端测试
│   └── *.test.js       # 单元测试文件
│
├── app.js              # Express 应用配置
└── server.js           # 服务器启动文件
```

**其他目录：**
- `uploads/` - 用户上传的文件存储
- `node_modules/` - 依赖包（自动生成）
- `.pnpm-store/` - pnpm 包缓存

#### **`database/`** - 数据库脚本
- `init.sql` - 数据库初始化脚本（创建表、索引等）

#### **`nginx/`** - Nginx 配置
- `nginx.conf` - Nginx 主配置文件
- `ssl/` - SSL 证书存储目录

---

## 🛠️ 开发工具目录

#### **`.kiro/`** - Kiro IDE 配置
Kiro 是开发工具，此目录存储项目特定配置。

**子目录：**
- `specs/` - 项目规范和任务文档
  - `admin-ai-integration/` - AI 管理后台集成任务
  - `ai-node-expansion/` - AI 节点扩展功能
  - `ai-board-v2/` - AI 白板 v2 版本
  - `partial-export/` - 部分导出功能
  - `presentation-mode/` - 演示模式功能
  - `qiniu-cloud-storage/` - 七牛云存储集成
  - `referral-system/` - 推荐系统
  - `archived-reports/` - 已归档的任务报告

- `steering/` - 项目指导文档
  - `rules.md` - 项目规则（中文回答、pnpm 使用等）
  - `deployment.md` - 部署配置指南
  - `server-info.md` - 服务器信息

#### **`.github/`** - GitHub 配置
- `workflows/` - CI/CD 工作流配置
- `ISSUE_TEMPLATE/` - Issue 模板
- `PULL_REQUEST_TEMPLATE.md` - PR 模板

#### **`.vscode/`** - VS Code 配置
- `settings.json` - 工作区特定的编辑器设置

---

## 📚 文档文件

### 功能文档
- `README.md` - 项目主文档（快速开始、API 文档等）
- `CONTRIBUTING.md` - 贡献指南
- `CODE_OF_CONDUCT.md` - 行为准则
- `LICENSE` - MIT 许可证
- `SECURITY.md` - 安全政策

### 功能说明
- `AI_FEATURE_OPEN_TO_ALL.md` - AI 功能开放说明
- `ADMIN_FEATURES.md` - 管理员功能说明
- `AI-NODE-EXPANSION-README.md` - AI 节点扩展功能说明
- `AI-NODE-EXPANSION-QUICKSTART.md` - AI 节点扩展快速开始
- `AI-NODE-EXPANSION-DEBUG-GUIDE.md` - AI 节点扩展调试指南
- `AI-CONTEXT-VISUAL-DESIGN.md` - AI 上下文可视化设计

### 快捷键文档
- `KEYBOARD-SHORTCUTS.md` - 完整快捷键列表
- `KEYBOARD-SHORTCUTS-SIMPLE.md` - 简化快捷键列表

### 其他文档
- `TEST-GUIDE.md` - 测试指南
- `PERMISSION-FEATURE-MAPPING.md` - 权限与功能映射
- `PRODUCT-IDEAS.md` - 产品创意记录
- `UX_IMPROVEMENTS.md` - UX 改进建议
- `UX-OPTIMIZATION-BRAINSTORM.md` - UX 优化头脑风暴
- `OPENSOURCE_PREPARATION.md` - 开源准备清单

### 后端文档
- `backend/DEPLOYMENT-GUIDE.md` - 后端部署指南
- `backend/CRON-SETUP.md` - 定时任务配置
- `backend/AI-CREDITS-COST-MANAGEMENT.md` - AI 积分成本管理

---

## 🎨 资源目录

#### **`FluRabbit/`** - 品牌资源
- `index.html` - 品牌页面
- `assets/mascot/` - 吉祥物资源
  - `large/` - 大尺寸吉祥物图片
  - `small/` - 小尺寸吉祥物图片
- `色彩psd.psd` - 品牌色彩设计文件

#### **`用户指引/`** - 用户文档
- `核心养分.md` - 核心功能说明
- `竖着含网址.png` - 用户指引图片
- `flumind-demo-board-*.json` - 演示白板数据

---

## 🚀 部署和启动脚本

- `start-dev.sh` - 开发环境启动脚本
- `deploy.sh` - 生产环境部署脚本
- `deploy-node-expansion-config.sh` - AI 节点扩展配置部署脚本
- `docker-compose.yml` - 生产环境 Docker Compose 配置
- `docker-compose.dev.yml` - 开发环境 Docker Compose 配置

---

## 📦 配置文件

- `.env.production` - 生产环境变量（包含敏感信息）
- `.gitignore` - Git 忽略规则
- `.npmrc` - npm 配置文件

---

## 🔄 数据流向

```
用户浏览器
    ↓
frontend/ (HTML/CSS/JS)
    ↓
api-client.js (HTTP 请求)
    ↓
backend/src/routes/ (路由分发)
    ↓
backend/src/controllers/ (业务逻辑)
    ↓
backend/src/models/ (数据模型)
    ↓
PostgreSQL (数据库)
```

---

## 🎯 主要功能模块

### 1. 用户认证模块
- **文件**: `backend/src/controllers/authController.js`
- **功能**: 注册、登录、JWT 令牌管理
- **路由**: `/api/auth/*`

### 2. 白板管理模块
- **文件**: `backend/src/controllers/boardController.js`
- **功能**: 创建、编辑、删除白板
- **路由**: `/api/boards/*`

### 3. AI 功能模块
- **文件**: `backend/src/controllers/aiController.js`
- **功能**: AI 生成内容、提示词管理
- **路由**: `/api/ai/*`
- **支持的 AI 提供商**: 智谱 AI、DeepSeek

### 4. 支付模块
- **文件**: `backend/src/controllers/paymentController.js`
- **功能**: 微信支付、支付宝支付
- **路由**: `/api/payment/*`

### 5. 分享模块
- **文件**: `backend/src/controllers/shareController.js`
- **功能**: 生成分享链接、只读访问
- **路由**: `/api/share/*`

### 6. 管理员模块
- **文件**: `backend/src/controllers/admin*.js`
- **功能**: AI 提示词管理、API 配置管理
- **路由**: `/api/admin/*`

---

## 💾 数据库表结构

主要表：
- `users` - 用户信息
- `boards` - 白板数据
- `cards` - 卡片数据
- `connections` - 连线数据
- `shares` - 分享链接
- `ai_prompt_configs` - AI 提示词配置
- `ai_generation_histories` - AI 生成历史
- `payments` - 支付订单

---

## 🔐 环境变量配置

### 数据库
- `DATABASE_URL` - 数据库连接字符串
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`

### JWT
- `JWT_SECRET` - JWT 签名密钥
- `JWT_EXPIRY` - 令牌过期时间

### AI 配置
- `AI_PROVIDER` - AI 提供商（zhipu/deepseek）
- `ZHIPU_API_KEY` - 智谱 API 密钥
- `DEEPSEEK_API_KEY` - DeepSeek API 密钥

### 支付配置
- `WECHAT_APP_ID` - 微信应用 ID
- `WECHAT_MCH_ID` - 微信商户 ID
- `ALIPAY_APP_ID` - 支付宝应用 ID

### 其他
- `NODE_ENV` - 运行环境（development/production）
- `PORT` - 后端服务端口
- `CORS_ORIGIN` - CORS 允许的源

---

## 📊 项目统计

- **前端文件**: ~15 个核心文件 + 测试文件
- **后端文件**: ~100+ 个源文件（包括模型、控制器、路由等）
- **数据库表**: 8+ 个主要表
- **API 端点**: 50+ 个
- **文档文件**: 20+ 个

---

## 🎓 快速导航

| 需求 | 查看文件 |
|------|--------|
| 修改 UI 样式 | `frontend/style.css` |
| 添加新 API 端点 | `backend/src/routes/` + `backend/src/controllers/` |
| 修改数据模型 | `backend/src/models/` |
| 配置 AI 提示词 | `backend/src/controllers/adminAIPromptController.js` |
| 部署到服务器 | `.kiro/steering/deployment.md` |
| 查看项目规则 | `.kiro/steering/rules.md` |
| 了解 AI 功能 | `AI_FEATURE_OPEN_TO_ALL.md` |
| 快捷键列表 | `KEYBOARD-SHORTCUTS.md` |

---

## 🔗 相关链接

- 项目主文档: `README.md`
- 部署指南: `.kiro/steering/deployment.md`
- 项目规则: `.kiro/steering/rules.md`
- 贡献指南: `CONTRIBUTING.md`
