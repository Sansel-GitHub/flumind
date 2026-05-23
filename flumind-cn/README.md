# Flumind - 思想永远自由 🧠

Flumind 是一个功能强大的可视化思维导图/白板应用，集成了 AI 智能生成、用户认证、云端同步和国内支付系统。项目从国外版（基于 Supabase）迁移到自建 Node.js 后端，支持微信支付和支付宝支付。

## ✨ 核心特性

- 🎨 **可视化思维导图编辑器** - 拖拽式卡片编辑，支持连线、分组和力导向布局
- 🤖 **AI 智能生成** - 基于 AI 和 Dify，支持工作量、图片、知识框架生成
- 🔐 **用户认证系统** - JWT 令牌认证，支持注册、登录、邮箱验证
- ☁️ **云端数据同步** - 白板数据实时保存到 PostgreSQL + 七牛云存储
- 🔗 **分享功能** - 生成只读分享链接，支持外部协作
- 📷 **图片上传** - 支持在卡片中添加图片，自动压缩上传
- 💰 **国内支付集成** - 微信支付和支付宝支付，支持会员订阅
- 📱 **响应式设计** - 完美支持桌面和移动设备
- 🌐 **PWA 支持** - 离线访问、添加到主屏幕
- 📊 **工作流引擎** - 集成 Dify 工作流，支持复杂 AI 场景

## 🛠️ 技术栈

### 前端
- HTML5 + CSS3 + Vanilla JavaScript（无框架依赖）
- html2canvas（图片导出）
- dagre.js（力导向布局）
- Remix Icon（图标库）
- PWA（离线支持）

### 后端
- Node.js 18+ (ES Modules)
- Express.js 4.x
- PostgreSQL 14+ (支持 pgvector 向量搜索)
- Sequelize ORM
- JWT 认证
- bcrypt 密码加密
- Winston 日志

### AI 集成
- 智谱 AI (GLM-4-Flash)
- DeepSeek
- 硅基流动 (SiliconFlow)
- 火山引擎即梦 AI (Seedream 4.0)
- Dify 工作流引擎

### 支付集成
- 微信支付 API V3
- 支付宝开放平台 SDK

### 部署
- PM2 进程管理
- Nginx 反向代理
- Docker / Docker Compose
- 七牛云对象存储

## 📁 项目结构

```
flumind-cn/
├── frontend/                 # 前端应用
│   ├── index.html           # 主页面 (ES6 模块入口)
│   ├── app.js               # 核心应用逻辑 (SuperBoard 类)
│   ├── api-client.js        # API 客户端
│   ├── style.css            # 样式文件
│   ├── sw.js                # Service Worker
│   ├── brand-config.js      # 品牌配置
│   ├── modules/             # ES6 模块统一入口
│   │   └── index.js         # 导出所有模块
│   ├── utils/               # 工具类模块
│   │   ├── throttle.js      # 节流管理器
│   │   ├── debounce.js      # 防抖管理器
│   │   ├── batch.js         # 批量操作管理器
│   │   ├── element-cache.js # DOM 元素缓存
│   │   ├── permission-checker.js # 权限检查器
│   │   └── card-utils.js    # 卡片工具函数
│   ├── constants/           # 常量模块
│   │   └── card-status.js   # 卡片状态常量
│   ├── ai/                  # AI 功能模块
│   │   ├── context-collector.js  # 上下文收集器
│   │   ├── expansion-dialog.js   # AI 追问对话框
│   │   ├── expansion-renderer.js # AI 追问渲染器
│   │   └── ai-cards.js      # AI 卡片生成
│   ├── animation/           # 动画模块
│   │   └── focus-animation.js # 聚焦动画控制器
│   ├── effects/             # 效果模块
│   │   └── spotlight.js     # 聚光灯效果
│   ├── modes/               # 模式模块
│   │   ├── presentation-mode.js # 演示模式
│   │   └── readonly-mode.js # 只读模式
│   ├── interaction/         # 交互模块
│   │   ├── touch-manager.js # 触摸管理器
│   │   └── snap-system.js   # 卡片吸附系统
│   ├── data/                # 数据模块
│   │   └── data-manager.js  # 数据存储管理
│   ├── groups/              # 分组模块
│   │   └── group-manager.js # 卡片组管理
│   ├── connections/         # 连接模块
│   │   └── connection-manager.js # 连线管理
│   ├── navigation/          # 导航模块
│   │   └── canvas-navigator.js # 画布导航器
│   ├── upload/              # 上传模块
│   │   └── image-uploader.js # 图片上传器
│   ├── mindmap/             # 思维导图模块
│   │   └── mindmap-importer.js # 思维导图导入
│   ├── edit/                # 编辑模块
│   │   └── edit-modal.js    # 编辑弹窗
│   ├── export/              # 导出模块
│   │   └── export-manager.js # 导出管理器
│   ├── layout/              # 布局模块
│   │   └── auto-layout.js   # 自动布局
│   ├── ui/                  # UI 模块
│   │   └── responsive-ui.js # 响应式 UI
│   └── workspace/           # 时间管理工具
├── backend/                 # 后端服务
│   ├── src/
│   │   ├── config/         # 配置模块
│   │   ├── models/         # 数据模型 (Sequelize)
│   │   ├── controllers/    # 控制器
│   │   ├── routes/         # 路由
│   │   ├── middlewares/    # 中间件
│   │   ├── services/       # 业务服务
│   │   └── utils/          # 工具函数
│   ├── uploads/            # 上传文件存储
│   └── package.json        # 依赖配置
├── database/               # 数据库脚本
│   └── init.sql           # 初始化脚本
├── docs/                   # 项目文档
├── dify-workflows/         # Dify 工作流
├── nginx/                  # Nginx 配置
└── .kiro/                  # Kiro IDE 配置
```

## 📦 ES6 模块架构

前端采用 ES6 模块化架构，所有模块通过 `modules/index.js` 统一导出：

```javascript
// 导入示例
import { ThrottleManager, CardUtils, DataManager } from './modules/index.js';

// 模块集成到 SuperBoard
Object.assign(SuperBoard.prototype, DataManager);
Object.assign(SuperBoard.prototype, EditModal);
// ...
```

### 模块分类

| 类别 | 模块 | 说明 |
|------|------|------|
| 工具类 | ThrottleManager, DebounceManager, BatchManager | 性能优化工具 |
| 工具类 | ElementCache, PermissionChecker, CardUtils | DOM 和权限工具 |
| AI | ContextCollector, AIExpansionDialog, AIExpansionRenderer | AI 功能支持 |
| 动画/效果 | FocusAnimationController, SpotlightEffect | 视觉效果 |
| 模式 | PresentationMode, ReadOnlyMode | 特殊模式 |
| 交互 | TouchManager, SnapSystem | 用户交互 |
| 数据 | DataManager | 数据持久化 |
| 功能 | GroupManager, ConnectionManager, CanvasNavigator | 核心功能 |
| 功能 | ImageUploader, MindmapImporter, EditModal | 辅助功能 |
| 导出 | ExportModule, LayoutModule | 导出和布局 |

## 🚀 快速开始

### 环境要求

- Node.js 18.0.0 或更高版本
- PostgreSQL 14 或更高版本（支持 pgvector）
- pnpm（推荐）或 npm

### 本地开发

```bash
# 克隆项目
git clone <repository-url>
cd flumind-cn

# 安装后端依赖并启动
cd backend
pnpm install
cp .env.example .env
pnpm run dev

# 安装前端依赖并启动（在另一个终端）
cd ../frontend
pnpm install
pnpm run dev
```

**服务地址**:
- 前端: http://localhost:5173
- 后端: http://localhost:3000

### Docker 部署

```bash
# 使用 Docker Compose
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

## 📖 API 文档

### 认证 API
- `POST /api/auth/register` - 用户注册
- `POST /api/auth/login` - 用户登录
- `GET /api/auth/me` - 获取当前用户信息
- `POST /api/auth/logout` - 用户登出

### 白板 API
- `POST /api/boards` - 创建新白板
- `GET /api/boards` - 获取用户的所有白板
- `GET /api/boards/:id` - 获取特定白板
- `PUT /api/boards/:id` - 更新白板
- `DELETE /api/boards/:id` - 删除白板

### AI API
- `POST /api/ai/generate` - 生成思维导图
- `POST /api/ai/expand` - AI 节点追问
- `GET /api/ai/history` - 获取生成历史

### 支付 API
- `POST /api/payment/orders` - 创建支付订单
- `GET /api/payment/orders/:orderNo` - 查询订单状态
- `POST /api/payment/wechat/notify` - 微信支付回调
- `POST /api/payment/alipay/notify` - 支付宝回调

### 分享 API
- `POST /api/share/:boardId` - 创建分享链接
- `GET /api/share/:token` - 通过分享令牌获取白板

## 📊 数据库表结构

主要表：
- `users` - 用户信息
- `boards` - 白板数据
- `cards` - 卡片数据
- `connections` - 连线数据
- `shares` - 分享链接
- `payments` - 支付订单
- `ai_execution_history` - AI 执行历史
- `context_memory` - 上下文记忆（支持向量搜索）

## 🔧 配置说明

### 环境变量

```bash
# 服务器配置
PORT=3000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173

# 数据库配置
DB_DIALECT=postgres
DB_HOST=localhost
DB_PORT=5432
DB_NAME=flumind
DB_USER=flumind_user
DB_PASSWORD=your_password

# JWT 配置
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRES_IN=7d

# AI 配置
AI_PROVIDER=zhipu
ZHIPU_API_KEY=your-api-key
DEEPSEEK_API_KEY=your-api-key

# 支付配置
WECHAT_APP_ID=your-app-id
WECHAT_MCH_ID=your-merchant-id
ALIPAY_APP_ID=your-app-id

# 存储配置
QINIU_ACCESS_KEY=your-access-key
QINIU_SECRET_KEY=your-secret-key
QINIU_BUCKET=your-bucket-name
```

## 📝 文档

- [功能文档](docs/features/) - 项目功能说明
- [开发文档](docs/development/) - 开发规范和指南
- [部署文档](docs/deployment/) - 部署配置和脚本
- [项目结构](docs/PROJECT_STRUCTURE.md) - 详细项目结构说明
- [管理员手册](docs/ADMIN_HANDBOOK管理员.md) - 管理员操作指南
- [AI 功能总览](docs/AI功能总览.md) - AI 功能说明

## 🐳 部署到生产环境

### 服务器信息
- **IP**: 8.129.160.42
- **域名**: dev.flumind.cn
- **前端**: Nginx 端口 80
- **后端**: Node.js 端口 3002

### 部署命令

```bash
# 拉取最新代码
git pull origin master

# 安装依赖
cd backend && pnpm install

# 执行数据库迁移
cd backend && pnpm run db:migrate

# 重启服务
pm2 restart flumind-backend

# 查看日志
pm2 logs flumind-backend --lines 50
```

详细部署指南请查看：[backend/DEPLOYMENT-GUIDE.md](backend/DEPLOYMENT-GUIDE.md)

## 🧪 测试

```bash
# 运行所有测试
pnpm test

# 运行测试并监听文件变化
pnpm run test:watch

# 生成测试覆盖率报告
pnpm run test:coverage
```

## 🤝 贡献指南

1. Fork 项目
2. 创建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 打开 Pull Request

## 📄 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情。

## 📞 联系方式

- 项目主页：[flumind.cn](https://flumind.cn)
- 邮箱：sansel@zhiyubrand.com
- 技术支持：[GitHub Issues](https://github.com/flumind/flumind-cn/issues)

## 🎯 版本历史

### v2.1.0 (2026-03-27) - ES6 模块化重构
- 📦 前端全面迁移到 ES6 模块架构
- 🏗️ 创建统一模块入口 `modules/index.js`
- 🔧 模块化拆分：工具类、AI、动画、模式、交互等
- 🐛 修复卡片尺寸持久化 bug
- 🐛 修复只读模式可编辑 bug
- 📝 更新项目文档

### v2.0.0 (2026-01-21) - AI 功能全面开放
- 🤖 AI 功能开放给所有用户
- ✨ 新建 AI 画板功能
- 🎯 善犀 8 步法、知识框架生成
- 👤 历史记录隔离
- 💬 友好错误提示
- 🧹 功能清理（移除未完成功能）
- 📝 提示词管理

### v1.0.0 (2024-01-07)
- 初始版本发布
- 从 Supabase 迁移到 Node.js 后端
- 集成微信支付和支付宝支付
- 实现用户认证和白板管理功能

## 🙏 致谢

- 感谢所有用户的支持和反馈
- 感谢开源社区提供的优秀工具和库

---

**Flumind - 思想永远自由** 🧠✨
