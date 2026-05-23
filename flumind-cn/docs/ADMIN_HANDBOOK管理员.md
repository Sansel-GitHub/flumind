# Flumind 管理员运维手册

> 本文档包含所有管理员需要掌握的关键信息、账号密码、操作流程和常见问题解决方案。

## 📋 目录

- [关键信息速查](#关键信息速查)
- [账号与密码](#账号与密码)
- [常用操作流程](#常用操作流程)
- [配置文件位置](#配置文件位置)
- [故障排查](#故障排查)
- [安全注意事项](#安全注意事项)

---

## 🔑 关键信息速查

### 网站访问地址

| 项目 | 地址 | 说明 |
|------|------|------|
| **前端网站** | https://flumind.cn | 用户访问的主站 |
| **管理后台** | https://flumind.cn/flumind-mgmt-dashboard-x7k9p2w5.html | 管理员后台密码（flumind-admin-2026） |
| **健康检查** | https://flumind.cn/health | 服务状态检查 |

### 服务器信息

| 项目 | 信息 |
|------|------|
| **IP 地址** | 8.129.160.42 |
| **SSH 用户** | root |
| **SSH 密钥** | ~/.ssh/id_ed25519 |
| **系统** | Ubuntu 20.04 LTS |
| **域名** | flumind.cn |
| **管理员邮箱** | sansel@zhiyubrand.com |
| 服务器密码 |找健麟有备份

### 项目路径

```bash
# 服务器项目根目录
/opt/flumind-cn

# 前端静态文件
/opt/flumind-cn/frontend

# 后端服务
/opt/flumind-cn/backend

# Nginx 配置
/etc/nginx/sites-enabled/flumind.cn.conf

# 后端环境变量
/opt/flumind-cn/backend/.env
```

---

## 🔐 账号与密码


### 服务器 SSH 访问

```bash
# 连接命令
ssh root@8.129.160.42

# 使用的密钥
~/.ssh/id_ed25519
```

### 数据库访问

- **类型**: SQLite
- **本地开发**: `./data/flumind.sqlite`
- **生产环境**: `/opt/flumind-cn/backend/database.sqlite`
- **备份位置**: `/opt/flumind-cn/backend/backups/`

### JWT 配置

```bash
# 本地开发
JWT_SECRET=local-test-secret-key-12345
JWT_EXPIRES_IN=7d

# 生产环境需要设置更强的密钥
```

### 七牛云存储配置

```bash
QINIU_ACCESS_KEY=fjs6sGd6iMEiMEvo970PChNZHKsfCSUNszCe2eBY
QINIU_SECRET_KEY=9ylhEtVc7SD3M9_7gIaIasi7WJKulnK69EbEpgVo
QINIU_BUCKET=flumind
QINIU_CDN_DOMAIN=http://t8wtkx00e.hn-bkt.clouddn.com
QINIU_ZONE=z2

# 存储配额
STORAGE_QUOTA_FREE=52428800        # 免费用户 50MB
STORAGE_QUOTA_PREMIUM=5368709120   # 付费用户 5GB
```

### AI API 密钥

```bash
# 当前使用智谱 AI
AI_PROVIDER=zhipu
ZHIPU_API_KEY=244adac056844b09a97e7f658a12d219.0jdzW7tT0YAimAc1
ZHIPU_ENDPOINT=https://open.bigmodel.cn/api/coding/paas/v4/chat/completions
ZHIPU_MODEL=glm-4.6
AI_MAX_TOKENS=32000
AI_TEMPERATURE=0.7
AI_TIMEOUT=90000

# AI 管理员邮箱
AI_ADMIN_EMAILS=sansel@zhiyubrand.com
```

---

## 📝 常用操作流程

### 1. 更改新用户引导画板

新用户首次访问或注册时，会自动加载一个演示画板作为引导。这个画板是管理员预先制作好并导出的 JSON 文件。


**步骤 1: 在前端制作演示画板**

1. 访问 https://flumind.cn
2. 登录管理员账号
3. 创建一个新画板，添加引导内容（如：欢迎卡片、功能介绍、使用提示等）
4. 点击"导出"按钮，下载 JSON 文件

**步骤 2: 管理后台替换模板文件**



### 2. 更改分享海报

分享海报用于用户分享思维导图时生成的图片。
**步骤 1: 管理后台替换模板文件**

**说明**:
- 推广海报显示在 "参与推广" 弹窗的左侧
- 用户可以下载海报用于推广
- 海报上应包含邀请码或二维码等推广信息

### 3. 更改全局 AI API 配置

AI API 配置控制后端调用哪个 AI 服务商以及使用的模型。

#### 当前配置

```bash
# 当前使用智谱 AI
AI_PROVIDER=zhipu
ZHIPU_API_KEY=244adac056844b09a97e7f658a12d219.0jdzW7tT0YAimAc1
ZHIPU_ENDPOINT=https://open.bigmodel.cn/api/coding/paas/v4/chat/completions
ZHIPU_MODEL=glm-4.6
AI_MAX_TOKENS=32000
AI_TEMPERATURE=0.7
AI_TIMEOUT=90000
AI_ADMIN_EMAILS=sansel@zhiyubrand.com
```

#### 配置文件位置

```bash
/opt/flumind-cn/backend/.env
```

#### 更新流程

**方法 1: 通过管理后台更新（推荐）**

1. 访问管理后台: https://flumind.cn/flumind-mgmt-dashboard-x7k9p2w5.html
2. 登录后点击 "AI 提示词" 标签页
3. 点击右上角 "🔧 API 配置" 按钮
4. 修改以下配置项:
   - AI 提供商 (zhipu 或 deepseek)
   - API Key
   - 模型名称
   - 最大 Token 数
   - 温度参数
   - 超时时间
5. 点击 "测试连接" 验证配置
6. 点击 "保存配置"
7. **重要**: 重启后端服务使配置生效

```bash
ssh root@8.129.160.42 "pm2 restart flumind-backend"
```

**方法 2: 直接修改 .env 文件**

```bash
# 1. 连接服务器
ssh root@8.129.160.42

# 2. 编辑配置文件
cd /opt/flumind-cn/backend
nano .env

# 3. 修改相关配置项
AI_PROVIDER=zhipu              # 或 deepseek
ZHIPU_API_KEY=sk-your-key
ZHIPU_MODEL=glm-4-plus
AI_MAX_TOKENS=4000
AI_TEMPERATURE=0.7
AI_TIMEOUT=120000

# 4. 保存并退出 (Ctrl+X, Y, Enter)

# 5. 重启后端服务
pm2 restart flumind-backend

# 6. 验证服务状态
pm2 logs flumind-backend --lines 20
```

#### 配置项说明

| 配置项 | 当前值 | 说明 |
|--------|--------|------|
| `AI_PROVIDER` | `zhipu` | AI 服务提供商 (zhipu 或 deepseek) |
| `ZHIPU_API_KEY` | `244adac056844b09a97e7f658a12d219.0jdzW7tT0YAimAc1` | 智谱 AI 的 API 密钥 |
| `ZHIPU_MODEL` | `glm-4.6` | 智谱 AI 模型 |
| `ZHIPU_ENDPOINT` | `https://open.bigmodel.cn/api/coding/paas/v4/chat/completions` | 智谱 API 端点 |
| `AI_MAX_TOKENS` | `32000` | 最大生成 Token 数 |
| `AI_TEMPERATURE` | `0.7` | 生成温度（创造性，0.0-1.0） |
| `AI_TIMEOUT` | `90000` | API 超时时间（毫秒） |
| `AI_ADMIN_EMAILS` | `sansel@zhiyubrand.com` | AI 管理员邮箱 |

### 4. 更改 AI 提示词配置

AI 提示词配置控制不同场景下 AI 的行为和输出格式。

#### 管理方式

**通过管理后台管理（推荐）**:

1. 访问管理后台: https://flumind.cn/flumind-mgmt-dashboard-x7k9p2w5.html
2. 登录后点击 "AI 提示词" 标签页
3. 查看所有场景配置列表
4. 点击 "编辑" 按钮修改某个场景
5. 修改以下内容:
   - 场景名称
   - 场景描述
   - 系统提示词
   - 用户提示词模板
   - 参数配置
6. 点击 "测试" 按钮验证效果
7. 点击 "保存" 保存配置
8. 配置立即生效，无需重启

#### 数据库位置

```bash
# 配置存储在数据库中
/opt/flumind-cn/backend/database.sqlite

# 表名
ai_prompt_configs
```

#### 添加新场景

**方法 1: 通过管理后台**

1. 在 "AI 提示词" 标签页点击 "添加场景"
2. 填写场景信息
3. 保存

**方法 2: 通过数据库脚本**

```bash
# 1. 创建迁移脚本
cd /opt/flumind-cn/backend
nano src/migrations/add-new-scenario.js

# 2. 编写脚本内容
const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./database.sqlite');

db.run(`
  INSERT INTO ai_prompt_configs (scenario, name, description, system_prompt, user_prompt_template, parameters)
  VALUES (?, ?, ?, ?, ?, ?)
`, [
  'newScenario',
  '新场景名称',
  '场景描述',
  '系统提示词',
  '用户提示词模板',
  JSON.stringify({ param1: 'value1' })
]);

# 3. 运行脚本
node src/migrations/add-new-scenario.js
```

### 5. 部署代码更新

#### 仅更新前端

```bash
# 1. 提交代码
git add .
git commit -m "更新前端"
git push origin master

# 2. 服务器拉取（自动生效，无需重启）
ssh root@8.129.160.42 "cd /opt/flumind-cn && git pull origin master"
```

#### 更新后端

```bash
# 1. 提交代码
git add .
git commit -m "更新后端"
git push origin master

# 2. 服务器拉取并重启
ssh root@8.129.160.42 "cd /opt/flumind-cn && git pull origin master && cd backend && pnpm install && pm2 restart flumind-backend"
```

#### 完整部署

```bash
# 一键部署脚本
git add .
git commit -m "完整更新"
git push origin master

ssh root@8.129.160.42 << 'EOF'
cd /opt/flumind-cn
git pull origin master
cd backend && pnpm install
pm2 restart flumind-backend
systemctl reload nginx
EOF
```

### 6. 数据库备份与恢复

#### 手动备份

```bash
# 连接服务器并备份
ssh root@8.129.160.42 "cd /opt/flumind-cn/backend && cp database.sqlite backups/database-$(date +%Y%m%d-%H%M%S).sqlite"
```

#### 下载备份到本地

```bash
# 下载最新备份
scp root@8.129.160.42:/opt/flumind-cn/backend/database.sqlite ./database-backup-$(date +%Y%m%d).sqlite
```

#### 恢复备份

```bash
# 1. 停止后端服务
ssh root@8.129.160.42 "pm2 stop flumind-backend"

# 2. 恢复数据库
ssh root@8.129.160.42 "cd /opt/flumind-cn/backend && cp backups/database-20240101-120000.sqlite database.sqlite"

# 3. 重启服务
ssh root@8.129.160.42 "pm2 start flumind-backend"
```

### 7. 查看日志

#### 后端日志

```bash
# 实时查看日志
ssh root@8.129.160.42 "pm2 logs flumind-backend"

# 查看最近 100 行
ssh root@8.129.160.42 "pm2 logs flumind-backend --lines 100"

# 查看错误日志
ssh root@8.129.160.42 "pm2 logs flumind-backend --err"

# 查看 AI 相关日志
ssh root@8.129.160.42 "pm2 logs flumind-backend --lines 100 | grep -i 'ai\|zhipu\|deepseek'"
```

#### Nginx 日志

```bash
# 访问日志
ssh root@8.129.160.42 "tail -f /var/log/nginx/access.log"

# 错误日志
ssh root@8.129.160.42 "tail -f /var/log/nginx/error.log"
```

### 8. 修改管理员密码

#### 当前状态

生产环境的管理员密码需要在服务器的 `.env` 文件中设置 `ADMIN_PASSWORD` 字段。

#### 修改步骤

```bash
# 1. 连接服务器
ssh root@8.129.160.42

# 2. 编辑 .env 文件
cd /opt/flumind-cn/backend
nano .env

# 3. 添加或修改 ADMIN_PASSWORD 行
ADMIN_PASSWORD=your-new-strong-password

# 4. 保存并退出（Ctrl+X, Y, Enter）

# 5. 重启后端服务
pm2 restart flumind-backend
```

#### 密码要求

- 至少 12 位字符
- 包含大小写字母、数字、特殊字符
- 不要使用常见密码或个人信息

### 8. 修改管理员密码

#### 当前状态

生产环境的管理员密码需要在服务器的 `.env` 文件中设置 `ADMIN_PASSWORD` 字段。

#### 修改步骤

```bash
# 1. 连接服务器
ssh root@8.129.160.42

# 2. 编辑 .env 文件
cd /opt/flumind-cn/backend
nano .env

# 3. 添加或修改 ADMIN_PASSWORD 行
ADMIN_PASSWORD=your-new-strong-password

# 4. 保存并退出（Ctrl+X, Y, Enter）

# 5. 重启后端服务
pm2 restart flumind-backend
```

#### 密码要求

- 至少 12 位字符
- 包含大小写字母、数字、特殊字符
- 不要使用常见密码或个人信息

### 9. 导出数据（CSV）

#### 权限说明

**重要**: CSV 导出功能（用户数据、白板数据、推荐记录）仅限管理员账号 `sansel@zhiyubrand.com` 使用。

- 其他账号即使知道管理后台密码，也无法使用导出功能
- 这是为了保护用户隐私和数据安全
- 导出功能会验证当前登录的管理员邮箱

#### 使用步骤

1. 访问管理后台: https://flumind.cn/flumind-mgmt-dashboard-x7k9p2w5.html
2. 使用管理员密码登录
3. 系统会自动识别管理员账号（sansel@zhiyubrand.com）
4. 在对应的标签页点击 "📥 导出数据" 按钮
5. 数据会以 CSV 格式下载到本地

#### 可导出的数据

- **用户数据**: 包含用户邮箱、会员状态、存储用量、白板数量等
- **白板数据**: 包含白板标题、所属用户、创建时间、更新时间等
- **推荐记录**: 包含邀请人、被邀请人、奖励天数、注册时间等

#### 技术实现

后端会验证以下两项：
1. 管理员密码（Bearer Token）
2. 管理员邮箱（必须是 sansel@zhiyubrand.com）

如果需要修改管理员邮箱，需要在服务器的 `.env` 文件中修改 `ADMIN_EMAIL` 配置：

```bash
# 编辑配置文件
ssh root@8.129.160.42 "cd /opt/flumind-cn/backend && nano .env"

# 修改或添加
ADMIN_EMAIL=new-admin@example.com

# 重启服务
ssh root@8.129.160.42 "pm2 restart flumind-backend"
```

### 10. 查看智谱 AI 用量

#### 登录智谱 AI 平台

- **平台地址**: https://open.bigmodel.cn
- **当前 API Key**: `244adac056844b09a97e7f658a12d219.0jdzW7tT0YAimAc1`
- **使用账号**: 需要使用注册该 API Key 的账号登录

#### 查看步骤

1. 访问 https://open.bigmodel.cn
2. 登录账号
3. 进入控制台
4. 查看 API 调用统计和余额
5. 如需充值，在平台上进行充值操作

---

## 📁 配置文件位置

### 前端配置

| 文件 | 路径 | 说明 |
|------|------|------|
| 用户指引 | `frontend/public/config/user-guide.json` | 首页引导配置 |
| 分享海报模板 | `frontend/public/assets/share-poster-template.png` | 分享图片模板 |
| 环境变量 | `frontend/.env.production` | 前端环境配置 |
| Nginx 配置 | `/etc/nginx/sites-enabled/flumind.cn.conf` | Web 服务器配置 |

### 后端配置

| 文件 | 路径 | 说明 |
|------|------|------|
| 环境变量 | `backend/.env` | 后端核心配置 |
| 数据库 | `backend/database.sqlite` | SQLite 数据库 |
| PM2 配置 | `backend/ecosystem.config.js` | 进程管理配置 |

### 关键环境变量

```bash
# backend/.env 完整配置

# 服务器配置
NODE_ENV=production
PORT=3002

# 数据库配置
DB_DIALECT=sqlite
DB_STORAGE=./database.sqlite

# JWT 配置
JWT_SECRET=local-test-secret-key-12345
JWT_EXPIRES_IN=7d

# 管理员密码（生产环境需要设置）
ADMIN_PASSWORD=（需要在生产环境设置强密码）

# 文件上传配置
UPLOAD_DIR=./uploads
MAX_FILE_SIZE=5242880

# 七牛云存储配置
QINIU_ACCESS_KEY=fjs6sGd6iMEiMEvo970PChNZHKsfCSUNszCe2eBY
QINIU_SECRET_KEY=9ylhEtVc7SD3M9_7gIaIasi7WJKulnK69EbEpgVo
QINIU_BUCKET=flumind
QINIU_CDN_DOMAIN=http://t8wtkx00e.hn-bkt.clouddn.com
QINIU_ZONE=z2
STORAGE_QUOTA_FREE=52428800
STORAGE_QUOTA_PREMIUM=5368709120

# CORS 配置
CORS_ORIGIN=https://flumind.cn

# AI 配置
AI_FEATURE_ENABLED=true
AI_PROVIDER=zhipu
AI_ADMIN_EMAILS=sansel@zhiyubrand.com
ZHIPU_API_KEY=244adac056844b09a97e7f658a12d219.0jdzW7tT0YAimAc1
ZHIPU_ENDPOINT=https://open.bigmodel.cn/api/coding/paas/v4/chat/completions
ZHIPU_MODEL=glm-4.6
AI_MAX_TOKENS=32000
AI_TEMPERATURE=0.7
AI_TIMEOUT=90000

# 日志配置
LOG_LEVEL=info
```

---

## 🔧 故障排查

### 问题 1: 网站无法访问

**症状**: 访问 flumind.cn 返回 502 或超时

**排查步骤**:

```bash
# 1. 检查 Nginx 状态
ssh root@8.129.160.42 "systemctl status nginx"

# 2. 检查后端服务状态
ssh root@8.129.160.42 "pm2 status"

# 3. 查看后端日志
ssh root@8.129.160.42 "pm2 logs flumind-backend --lines 50"

# 4. 重启服务
ssh root@8.129.160.42 "pm2 restart flumind-backend && systemctl restart nginx"
```

### 问题 2: AI 生成功能不工作

**症状**: 用户点击 AI 生成按钮后无响应或报错

**排查步骤**:

```bash
# 1. 检查 AI API 配置
ssh root@8.129.160.42 "cat /opt/flumind-cn/backend/.env | grep AI"

# 2. 测试 API 连接
# 通过管理后台 -> AI 提示词 -> API 配置 -> 测试连接

# 3. 查看相关日志
ssh root@8.129.160.42 "pm2 logs flumind-backend --lines 100 | grep -i 'ai\|error'"

# 4. 检查 API Key 余额
# 登录对应的 AI 服务商平台查看
```

### 问题 3: 管理后台无法登录

**症状**: 输入密码后提示错误

**解决方案**:

```bash
# 1. 确认密码
ssh root@8.129.160.42 "cat /opt/flumind-cn/backend/.env | grep ADMIN_PASSWORD"

# 2. 重置密码
ssh root@8.129.160.42 "cd /opt/flumind-cn/backend && nano .env"
# 修改 ADMIN_PASSWORD 后保存

# 3. 重启后端
ssh root@8.129.160.42 "pm2 restart flumind-backend"
```

### 问题 4: 数据库损坏

**症状**: 后端日志显示数据库错误

**解决方案**:

```bash
# 1. 停止服务
ssh root@8.129.160.42 "pm2 stop flumind-backend"

# 2. 备份当前数据库
ssh root@8.129.160.42 "cd /opt/flumind-cn/backend && cp database.sqlite database-broken-$(date +%Y%m%d).sqlite"

# 3. 恢复最近的备份
ssh root@8.129.160.42 "cd /opt/flumind-cn/backend && cp backups/database-latest.sqlite database.sqlite"

# 4. 重启服务
ssh root@8.129.160.42 "pm2 start flumind-backend"
```

### 问题 5: 服务器磁盘空间不足

**排查步骤**:

```bash
# 1. 检查磁盘使用情况
ssh root@8.129.160.42 "df -h"

# 2. 查找大文件
ssh root@8.129.160.42 "du -sh /opt/flumind-cn/* | sort -h"

# 3. 清理日志文件
ssh root@8.129.160.42 "pm2 flush"
ssh root@8.129.160.42 "find /var/log/nginx -name '*.log' -mtime +30 -delete"

# 4. 清理旧备份
ssh root@8.129.160.42 "cd /opt/flumind-cn/backend/backups && ls -lt | tail -n +10 | awk '{print $9}' | xargs rm"
```

---

## 🛡️ 安全注意事项

### 1. 密码管理

- 定期更换管理员密码（建议每 3 个月）
- 使用强密码（至少 12 位，包含大小写字母、数字、特殊字符）
- 本文档包含敏感信息，请妥善保管

### 2. API Key 保护

- **智谱 AI Key**: `244adac056844b09a97e7f658a12d219.0jdzW7tT0YAimAc1`
- 定期检查 API Key 使用量和余额
- 发现异常调用立即更换 API Key
- `.env` 文件已在 `.gitignore` 中排除，不会提交到 Git

### 3. 管理后台访问

- **管理后台 URL**: https://flumind.cn/flumind-mgmt-dashboard-x7k9p2w5.html
- URL 包含随机字符串 `x7k9p2w5`，不要公开分享
- 定期检查访问日志

```bash
# 查看管理后台访问记录
ssh root@8.129.160.42 "grep 'flumind-mgmt-dashboard' /var/log/nginx/access.log | tail -20"
```

### 4. 七牛云存储

- **Access Key**: `fjs6sGd6iMEiMEvo970PChNZHKsfCSUNszCe2eBY`
- **Secret Key**: `9ylhEtVc7SD3M9_7gIaIasi7WJKulnK69EbEpgVo`
- **Bucket**: `flumind`
- **CDN 域名**: `http://t8wtkx00e.hn-bkt.clouddn.com`
- 定期检查存储用量和流量
- 登录七牛云控制台: https://portal.qiniu.com

### 4. 服务器安全

- 只使用 SSH 密钥登录（`~/.ssh/id_ed25519`）
- 定期更新系统和软件包
- 配置防火墙规则
- 定期备份数据

```bash
# 更新系统
ssh root@8.129.160.42 "apt update && apt upgrade -y"

# 检查防火墙状态
ssh root@8.129.160.42 "ufw status"
```

### 5. 数据备份

- 每天自动备份数据库
- 定期下载备份到本地
- 测试备份恢复流程
- 保留至少 30 天的备份

```bash
# 设置自动备份（添加到 crontab）
ssh root@8.129.160.42 "crontab -e"

# 添加以下行（每天凌晨 2 点备份）
0 2 * * * cd /opt/flumind-cn/backend && cp database.sqlite backups/database-$(date +\%Y\%m\%d).sqlite
```

---

## 📞 服务商联系方式

### 阿里云（服务器）

- **控制台**: https://www.aliyun.com
- **服务器 IP**: 8.129.160.42
- **区域**: 华北2（北京）

### 智谱 AI

- **控制台**: https://open.bigmodel.cn
- **API Key**: `244adac056844b09a97e7f658a12d219.0jdzW7tT0YAimAc1`
- **当前模型**: glm-4.6
- **文档**: https://open.bigmodel.cn/dev/api

### 七牛云（对象存储）

- **控制台**: https://portal.qiniu.com
- **Access Key**: `fjs6sGd6iMEiMEvo970PChNZHKsfCSUNszCe2eBY`
- **Secret Key**: `9ylhEtVc7SD3M9_7gIaIasi7WJKulnK69EbEpgVo`
- **Bucket**: flumind
- **CDN**: http://t8wtkx00e.hn-bkt.clouddn.com

### 常用命令速查

```bash
# 快速重启所有服务
ssh root@8.129.160.42 "pm2 restart flumind-backend && systemctl restart nginx"

# 查看服务状态
ssh root@8.129.160.42 "pm2 status && systemctl status nginx"

# 查看最近错误
ssh root@8.129.160.42 "pm2 logs flumind-backend --err --lines 50"

# 紧急备份
ssh root@8.129.160.42 "cd /opt/flumind-cn/backend && cp database.sqlite backups/emergency-$(date +%Y%m%d-%H%M%S).sqlite"
```

---

## 📚 相关文档

- [部署文档](../.kiro/steering/deployment.md) - 详细的部署流程
- [服务器信息](../.kiro/steering/server-info.md) - 服务器配置详情
- [开发规范](../.kiro/steering/rules.md) - 代码开发规范

---

**最后更新**: 2024-02-09  
**文档版本**: 1.0.0  
**维护人员**: 管理员

> ⚠️ **重要提示**: 本文档包含所有生产环境的密码、密钥和敏感配置信息，请务必妥善保管，不要公开分享或提交到公共代码仓库。
