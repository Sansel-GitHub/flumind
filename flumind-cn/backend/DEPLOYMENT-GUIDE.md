# 部署指南

## 服务器环境概览

### 域名配置
- **生产环境**: `flumind.cn`（已备案）- 无AI功能
- **开发环境**: `dev.flumind.cn`（已备案）- 包含AI功能

### 后端服务
服务器上运行两个后端服务，分别对应两个域名：

| 服务名 | 路径 | 端口 | 对应域名 | 说明 |
|--------|------|------|----------|------|
| flumind-backend | /opt/flumind-cn/backend | 3002 | flumind.cn | 生产环境后端（无AI功能） |
| flumind-backend-dev | /opt/flumind-dev/backend | 3005 | dev.flumind.cn | 开发环境后端（含AI功能） |

## 部署前准备

### 1. 备份数据库
```bash
# 连接到服务器
ssh root@8.129.160.42

# 备份生产环境数据库
cd /opt/flumind-cn/backend
pg_dump -U flumind_user -d flumind > flumind_backup_$(date +%Y%m%d_%H%M%S).sql

# 备份开发环境数据库
cd /opt/flumind-dev/backend
pg_dump -U flumind_user -d flumind_dev > flumind_dev_backup_$(date +%Y%m%d_%H%M%S).sql

# 验证备份
ls -lh *.sql
```

### 2. 检查当前状态
```bash
# 检查所有后端服务状态
pm2 status

# 查看生产环境日志
pm2 logs flumind-backend --lines 50

# 查看开发环境日志
pm2 logs flumind-backend-dev --lines 50
```

## 部署步骤

### 步骤 1: 拉取最新代码

```bash
# 连接到服务器
ssh root@8.129.160.42

# 部署生产环境（无AI功能）
cd /opt/flumind-cn
git pull origin master
git log -5 --oneline

# 部署开发环境（含AI功能）
cd /opt/flumind-dev
git pull origin master
git log -5 --oneline
```

### 步骤 2: 安装依赖

```bash
# 安装生产环境依赖
cd /opt/flumind-cn/backend
pnpm install

# 安装开发环境依赖
cd /opt/flumind-dev/backend
pnpm install
```

### 步骤 3: 执行数据库迁移

```bash
# 执行生产环境迁移
cd /opt/flumind-cn/backend
node src/migrations/add-permission-system-optimization.js

# 执行开发环境迁移
cd /opt/flumind-dev/backend
node src/migrations/add-permission-system-optimization.js

# 预期输出：
# ✅ 权限系统优化迁移完成！
```

### 步骤 4: 验证迁移结果

```bash
# 检查生产环境数据库表结构
psql -U flumind_user -d flumind -c "\d users" | grep -E "(referral_code|base_storage_quota|bonus_storage|is_member|daily_credits)"
psql -U flumind_user -d flumind -c "\dt" | grep -E "(referrals|invitation_codes|credit_transactions)"

# 检查开发环境数据库表结构
psql -U flumind_user -d flumind_dev -c "\d users" | grep -E "(referral_code|base_storage_quota|bonus_storage|is_member|daily_credits)"
psql -U flumind_user -d flumind_dev -c "\dt" | grep -E "(referrals|invitation_codes|credit_transactions)"
```

### 步骤 5: 重启后端服务

```bash
# 重启生产环境服务
pm2 restart flumind-backend
pm2 logs flumind-backend --lines 30

# 重启开发环境服务
pm2 restart flumind-backend-dev
pm2 logs flumind-backend-dev --lines 30

# 确认所有服务正常运行
pm2 status
```

### 步骤 6: 健康检查

```bash
# 检查生产环境健康端点
curl http://flumind.cn/health

# 检查开发环境健康端点
curl http://dev.flumind.cn/health

# 测试生产环境 API 端点
# 1. 测试邀请 API（需要登录）
curl -X POST http://flumind.cn/api/referral/generate \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json"

# 2. 测试积分 API
curl http://flumind.cn/api/credits/current \
  -H "Authorization: Bearer YOUR_TOKEN"

# 3. 测试存储 API
curl http://flumind.cn/api/storage/quota \
  -H "Authorization: Bearer YOUR_TOKEN"

# 4. 测试会员邀请码验证（无需登录）
curl http://flumind.cn/api/member/validate/TEST-CODE

# 测试开发环境 API 端点（包含AI功能）
# 1. 测试AI生成 API（需要登录）
curl -X POST http://dev.flumind.cn/api/ai/generate \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"prompt": "测试AI生成", "format": "mindmap"}'
```

## 验证清单

### 数据库验证
- [ ] users 表新增 9 个字段
- [ ] referrals 表已创建
- [ ] invitation_codes 表已创建
- [ ] invitation_code_usage 表已创建
- [ ] credit_transactions 表已创建
- [ ] 所有索引已创建

### 服务验证
- [ ] 后端服务正常启动
- [ ] 健康检查端点返回 200
- [ ] 无错误日志
- [ ] 内存使用正常

### API 验证
- [ ] 邀请相关 API 正常
- [ ] 积分相关 API 正常
- [ ] 存储相关 API 正常
- [ ] 会员相关 API 正常

### 功能验证
- [ ] 用户可以生成邀请链接
- [ ] 用户可以查看积分信息
- [ ] 用户可以查看存储配额
- [ ] 邀请码验证功能正常

## 回滚方案

如果部署出现问题，按以下步骤回滚：

### 生产环境回滚

```bash
# 1. 停止服务
pm2 stop flumind-backend

# 2. 恢复数据库
cd /opt/flumind-cn/backend
psql -U flumind_user -d flumind < flumind_backup_YYYYMMDD_HHMMSS.sql

# 3. 回滚代码
cd /opt/flumind-cn
git log --oneline -10  # 查看提交历史
git reset --hard COMMIT_HASH  # 回滚到指定提交

# 4. 重启服务
pm2 restart flumind-backend
pm2 logs flumind-backend --lines 50
```

### 开发环境回滚

```bash
# 1. 停止服务
pm2 stop flumind-backend-dev

# 2. 恢复数据库
cd /opt/flumind-dev/backend
psql -U flumind_user -d flumind_dev < flumind_dev_backup_YYYYMMDD_HHMMSS.sql

# 3. 回滚代码
cd /opt/flumind-dev
git log --oneline -10  # 查看提交历史
git reset --hard COMMIT_HASH  # 回滚到指定提交

# 4. 重启服务
pm2 restart flumind-backend-dev
pm2 logs flumind-backend-dev --lines 50
```

## 监控和日志

### 实时监控
```bash
# 查看生产环境实时日志
pm2 logs flumind-backend

# 查看开发环境实时日志
pm2 logs flumind-backend-dev

# 查看所有服务状态
pm2 monit

# 查看生产环境详细信息
pm2 show flumind-backend

# 查看开发环境详细信息
pm2 show flumind-backend-dev
```

### 错误排查
```bash
# 查看生产环境错误日志
pm2 logs flumind-backend --err --lines 100

# 查看开发环境错误日志
pm2 logs flumind-backend-dev --err --lines 100

# 查看生产环境数据库日志
tail -f /opt/flumind-cn/backend/logs/database.log

# 查看开发环境数据库日志
tail -f /opt/flumind-dev/backend/logs/database.log

# 检查系统资源
htop
df -h
```

## 常见问题

### 问题 1: 迁移脚本执行失败

**症状**: 迁移脚本报错

**解决方案**:
```bash
# 检查生产环境数据库连接
psql -U flumind_user -d flumind -c "\l"

# 检查开发环境数据库连接
psql -U flumind_user -d flumind_dev -c "\l"

# 如果被锁定，停止服务后重试
# 生产环境
pm2 stop flumind-backend
cd /opt/flumind-cn/backend
node src/migrations/add-permission-system-optimization.js
pm2 restart flumind-backend

# 开发环境
pm2 stop flumind-backend-dev
cd /opt/flumind-dev/backend
node src/migrations/add-permission-system-optimization.js
pm2 restart flumind-backend-dev
```

### 问题 2: API 返回 500 错误

**症状**: 新 API 端点返回 500 错误

**解决方案**:
```bash
# 查看生产环境详细错误日志
pm2 logs flumind-backend --err --lines 50

# 查看开发环境详细错误日志
pm2 logs flumind-backend-dev --err --lines 50

# 检查生产环境数据库表结构
psql -U flumind_user -d flumind -c "\d users"

# 检查开发环境数据库表结构
psql -U flumind_user -d flumind_dev -c "\d users"

# 重新执行迁移
# 生产环境
cd /opt/flumind-cn/backend
node src/migrations/add-permission-system-optimization.js
pm2 restart flumind-backend

# 开发环境
cd /opt/flumind-dev/backend
node src/migrations/add-permission-system-optimization.js
pm2 restart flumind-backend-dev
```

### 问题 3: 用户数据异常

**症状**: 现有用户无法登录或数据丢失

**解决方案**:
```bash
# 立即回滚数据库
# 生产环境
cd /opt/flumind-cn/backend
psql -U flumind_user -d flumind < flumind_backup_YYYYMMDD_HHMMSS.sql

# 开发环境
cd /opt/flumind-dev/backend
psql -U flumind_user -d flumind_dev < flumind_dev_backup_YYYYMMDD_HHMMSS.sql

# 重启服务
pm2 restart flumind-backend flumind-backend-dev

# 联系开发团队分析问题
```

### 问题 4: 性能下降

**症状**: 响应时间变慢

**解决方案**:
```bash
# 检查数据库索引
# 生产环境
psql -U flumind_user -d flumind -c "\di"

# 开发环境
psql -U flumind_user -d flumind_dev -c "\di"

# 分析慢查询
# 在代码中启用 SQL 日志

# 优化数据库
# 生产环境
psql -U flumind_user -d flumind -c "VACUUM; ANALYZE;"

# 开发环境
psql -U flumind_user -d flumind_dev -c "VACUUM; ANALYZE;"
```

## 性能优化建议

### 1. 数据库优化
```bash
# 定期清理和优化数据库
# 生产环境
psql -U flumind_user -d flumind -c "VACUUM; ANALYZE;"

# 开发环境
psql -U flumind_user -d flumind_dev -c "VACUUM; ANALYZE;"

# 设置定时任务（每周执行）
crontab -e
# 添加生产环境优化：0 3 * * 0 psql -U flumind_user -d flumind -c "VACUUM; ANALYZE;"
# 添加开发环境优化：0 4 * * 0 psql -U flumind_user -d flumind_dev -c "VACUUM; ANALYZE;"
```

### 2. 日志管理
```bash
# 配置 PM2 日志轮转
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
```

### 3. 监控告警
```bash
# 设置 PM2 监控
pm2 install pm2-server-monit

# 配置告警（可选）
# 使用 PM2 Plus 或其他监控服务
```

## 后续工作

### 1. 数据迁移（现有用户）
```bash
# 为现有用户初始化新字段
# 执行数据迁移脚本（待开发）
node src/migrations/initialize-existing-users.js
```

### 2. 定时任务设置
```bash
# 设置每日积分重置任务
# 在 crontab 中添加：
# 0 0 * * * cd /opt/flumind-cn/backend && node src/scripts/reset-daily-credits.js
```

### 3. 前端部署
- 更新前端代码
- 集成新 API
- 测试用户流程

## 联系方式

如遇到问题，请联系：
- 开发团队：sansel@zhiyubrand.com
- 紧急联系：[电话号码]

## 部署检查表

部署前：
- [ ] 已备份数据库
- [ ] 已通知相关人员
- [ ] 已准备回滚方案
- [ ] 已在测试环境验证

部署中：
- [ ] 代码已拉取
- [ ] 依赖已安装
- [ ] 迁移已执行
- [ ] 服务已重启

部署后：
- [ ] 健康检查通过
- [ ] API 测试通过
- [ ] 日志无错误
- [ ] 性能正常
- [ ] 用户功能正常

---

**文档版本**: 2.0  
**最后更新**: 2026-03-26  
**维护者**: Kiro AI Assistant
