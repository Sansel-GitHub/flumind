# 健康检查脚本说明

本目录包含用于验证 PostgreSQL 迁移和系统健康的检查脚本。

## 脚本列表

### 1. migration-health-check.js
**全面的数据库健康检查脚本**

检查内容：
- 数据库连接和配置
- 表结构和索引
- 数据完整性和一致性
- 数据类型正确性
- 业务逻辑功能
- 查询性能
- 环境配置

运行方式：
```bash
node src/scripts/migration-health-check.js
```

### 2. api-health-check.js
**API 端点功能测试脚本**

检查内容：
- 基础健康检查端点
- 用户认证功能（注册、登录）
- 画板 CRUD 操作
- 时间管理功能（任务、时间块、设置）
- AI 功能端点
- 积分和反馈功能
- 多用户数据隔离

运行方式：
```bash
# 本地测试
node src/scripts/api-health-check.js

# 测试服务器
API_BASE_URL=http://flumind.cn node src/scripts/api-health-check.js
```

## 便捷运行脚本

### run-health-check.sh
**交互式健康检查脚本**

提供菜单选择：
1. 仅数据库检查
2. 仅 API 测试
3. 完整检查（数据库 + API）

运行方式：
```bash
cd backend
./run-health-check.sh
```

### quick-check.sh
**快速健康检查脚本**

适合在服务器上快速验证系统状态，包括：
- 环境配置检查
- 数据库连接
- 表和数据统计
- 服务运行状态
- API 可用性

运行方式：
```bash
cd backend
./quick-check.sh
```

## 使用场景

### 场景 1：迁移后首次验证
```bash
# 1. 先运行快速检查
./quick-check.sh

# 2. 如果快速检查通过，运行完整检查
./run-health-check.sh
# 选择选项 3（完整检查）
```

### 场景 2：定期健康检查
```bash
# 每周运行一次数据库检查
node src/scripts/migration-health-check.js
```

### 场景 3：发现问题时
```bash
# 1. 快速定位问题范围
./quick-check.sh

# 2. 根据问题运行详细检查
./run-health-check.sh
```

### 场景 4：部署后验证
```bash
# 在服务器上运行
ssh root@8.129.160.42 "cd /opt/flumind-cn/backend && ./quick-check.sh"
```

## 服务器部署

### 1. 上传脚本
```bash
git add .
git commit -m "添加健康检查脚本"
git push origin master

ssh root@8.129.160.42 "cd /opt/flumind-cn && git pull origin master"
```

### 2. 在服务器运行
```bash
# 快速检查
ssh root@8.129.160.42 "cd /opt/flumind-cn/backend && ./quick-check.sh"

# 完整数据库检查
ssh root@8.129.160.42 "cd /opt/flumind-cn/backend && node src/scripts/migration-health-check.js"

# API 测试
ssh root@8.129.160.42 "cd /opt/flumind-cn/backend && API_BASE_URL=http://flumind.cn node src/scripts/api-health-check.js"
```

## 输出解读

### 成功标志
- ✅ 绿色勾号：测试通过
- 所有测试通过时会显示：🎉 所有检查通过！

### 警告标志
- ⚠️ 黄色警告：非致命问题，但需要注意
- 例如：缺少推荐索引、查询较慢等

### 错误标志
- ❌ 红色叉号：严重问题，需要立即修复
- 例如：数据丢失、外键约束错误、API 失败等

## 常见问题

### Q1: 数据库连接失败
**检查**：
- `.env` 文件配置
- PostgreSQL 服务状态
- 网络连接

### Q2: 表缺失
**解决**：
```bash
# 运行相应的迁移脚本
node src/migrations/add-workspace-tables.js
node src/migrations/add-user-settings-table.js
```

### Q3: API 测试失败
**检查**：
- 后端服务是否运行：`pm2 status`
- 查看日志：`pm2 logs flumind-backend`
- 数据库连接是否正常

### Q4: 性能警告
**优化**：
- 添加缺失的索引
- 优化查询语句
- 增加连接池大小

## 自动化建议

### 添加到 package.json
```json
{
  "scripts": {
    "health:db": "node src/scripts/migration-health-check.js",
    "health:api": "node src/scripts/api-health-check.js",
    "health:quick": "./quick-check.sh",
    "health:all": "./run-health-check.sh"
  }
}
```

### 设置定时任务
```bash
# 每天凌晨 2 点运行
0 2 * * * cd /opt/flumind-cn/backend && node src/scripts/migration-health-check.js >> /var/log/flumind-health.log 2>&1
```

## 更多信息

详细文档请参考：`backend/MIGRATION-HEALTH-CHECK.md`
