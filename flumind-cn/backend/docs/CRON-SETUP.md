# 定时任务配置指南

本文档说明如何在服务器上配置定时任务，用于自动执行每日积分重置和邀请码过期检查。

## 定时任务列表

### 1. 每日积分重置
- **脚本**: `backend/src/scripts/reset-daily-credits.js`
- **执行时间**: 每天 UTC 00:00（北京时间 08:00）
- **功能**: 重置所有用户的每日积分

### 2. 邀请码过期检查
- **脚本**: `backend/src/scripts/check-expired-codes.js`
- **执行时间**: 每小时执行一次
- **功能**: 检查并更新过期的会员邀请码状态

## 配置方法

### 方法 1: 使用 crontab（推荐）

```bash
# 1. 连接到服务器
ssh root@8.129.160.42

# 2. 编辑 crontab
crontab -e

# 3. 添加以下定时任务
# 每天 UTC 00:00 重置积分
0 0 * * * cd /opt/flumind-cn/backend && node src/scripts/reset-daily-credits.js >> /var/log/flumind-credits-reset.log 2>&1

# 每小时检查过期邀请码
0 * * * * cd /opt/flumind-cn/backend && node src/scripts/check-expired-codes.js >> /var/log/flumind-codes-check.log 2>&1

# 4. 保存并退出（Ctrl+X, Y, Enter）

# 5. 验证 crontab 配置
crontab -l
```

### 方法 2: 使用 PM2（可选）

如果希望使用 PM2 管理定时任务，可以创建一个调度脚本：

```bash
# 1. 创建调度脚本
cat > /opt/flumind-cn/backend/src/scripts/scheduler.js << 'EOF'
const cron = require('node-cron');
const { resetAllUsersCredits } = require('./reset-daily-credits');
const { checkExpiredCodes } = require('./check-expired-codes');

console.log('定时任务调度器已启动');

// 每天 UTC 00:00 重置积分
cron.schedule('0 0 * * *', async () => {
  console.log('开始执行每日积分重置任务');
  try {
    await resetAllUsersCredits();
  } catch (error) {
    console.error('积分重置任务失败:', error);
  }
});

// 每小时检查过期邀请码
cron.schedule('0 * * * *', async () => {
  console.log('开始执行邀请码过期检查任务');
  try {
    await checkExpiredCodes();
  } catch (error) {
    console.error('邀请码检查任务失败:', error);
  }
});
EOF

# 2. 安装 node-cron
cd /opt/flumind-cn/backend
pnpm add node-cron

# 3. 使用 PM2 启动调度器
pm2 start src/scripts/scheduler.js --name flumind-scheduler

# 4. 保存 PM2 配置
pm2 save
```

## 日志管理

### 查看日志

```bash
# 查看积分重置日志
tail -f /var/log/flumind-credits-reset.log

# 查看邀请码检查日志
tail -f /var/log/flumind-codes-check.log

# 如果使用 PM2
pm2 logs flumind-scheduler
```

### 日志轮转

为避免日志文件过大，建议配置日志轮转：

```bash
# 创建 logrotate 配置
cat > /etc/logrotate.d/flumind << 'EOF'
/var/log/flumind-*.log {
    daily
    rotate 7
    compress
    delaycompress
    missingok
    notifempty
    create 0644 root root
}
EOF

# 测试配置
logrotate -d /etc/logrotate.d/flumind
```

## 手动执行

如果需要手动执行定时任务：

```bash
# 连接到服务器
ssh root@8.129.160.42

# 进入项目目录
cd /opt/flumind-cn/backend

# 手动重置积分
node src/scripts/reset-daily-credits.js

# 手动检查过期邀请码
node src/scripts/check-expired-codes.js

# 查看邀请码统计
node src/scripts/check-expired-codes.js stats
```

## 监控和告警

### 检查任务执行状态

```bash
# 查看最近的 cron 执行日志
grep CRON /var/log/syslog | tail -20

# 查看任务输出
tail -50 /var/log/flumind-credits-reset.log
tail -50 /var/log/flumind-codes-check.log
```

### 设置告警（可选）

可以配置邮件告警，当任务失败时发送通知：

```bash
# 安装 mailutils
apt-get install mailutils

# 修改 crontab，添加邮件通知
MAILTO=admin@example.com
0 0 * * * cd /opt/flumind-cn/backend && node src/scripts/reset-daily-credits.js || echo "积分重置失败" | mail -s "Flumind 任务失败" admin@example.com
```

## 故障排查

### 问题 1: 任务没有执行

**检查步骤**:
```bash
# 1. 确认 crontab 配置
crontab -l

# 2. 检查 cron 服务状态
systemctl status cron

# 3. 查看 cron 日志
grep CRON /var/log/syslog | tail -20

# 4. 检查脚本权限
ls -l /opt/flumind-cn/backend/src/scripts/*.js
```

### 问题 2: 任务执行失败

**检查步骤**:
```bash
# 1. 查看错误日志
tail -100 /var/log/flumind-credits-reset.log

# 2. 手动执行测试
cd /opt/flumind-cn/backend
node src/scripts/reset-daily-credits.js

# 3. 检查数据库连接
sqlite3 data/flumind.sqlite "SELECT COUNT(*) FROM users;"

# 4. 检查 Node.js 版本
node --version
```

### 问题 3: 日志文件过大

**解决方案**:
```bash
# 1. 清理旧日志
> /var/log/flumind-credits-reset.log
> /var/log/flumind-codes-check.log

# 2. 配置日志轮转（见上文）

# 3. 或者修改 crontab，限制日志大小
0 0 * * * cd /opt/flumind-cn/backend && node src/scripts/reset-daily-credits.js 2>&1 | tail -1000 > /var/log/flumind-credits-reset.log
```

## 时区说明

服务器使用 UTC 时区，定时任务也按 UTC 时间执行：
- UTC 00:00 = 北京时间 08:00
- UTC 12:00 = 北京时间 20:00

如果需要调整执行时间，请相应修改 crontab 配置。

## 测试验证

### 验证积分重置

```bash
# 1. 查看用户当前积分
sqlite3 /opt/flumind-cn/backend/data/flumind.sqlite "SELECT id, email, daily_credits, credits_last_reset_date FROM users LIMIT 5;"

# 2. 手动执行重置
cd /opt/flumind-cn/backend
node src/scripts/reset-daily-credits.js

# 3. 再次查看积分
sqlite3 /opt/flumind-cn/backend/data/flumind.sqlite "SELECT id, email, daily_credits, credits_last_reset_date FROM users LIMIT 5;"

# 4. 查看积分交易记录
sqlite3 /opt/flumind-cn/backend/data/flumind.sqlite "SELECT * FROM credit_transactions ORDER BY created_at DESC LIMIT 10;"
```

### 验证邀请码检查

```bash
# 1. 查看邀请码统计
cd /opt/flumind-cn/backend
node src/scripts/check-expired-codes.js stats

# 2. 创建一个已过期的测试邀请码
sqlite3 /opt/flumind-cn/backend/data/flumind.sqlite "INSERT INTO invitation_codes (code, created_by, max_uses, used_count, expires_at, status, created_at) VALUES ('TEST-EXPIRED', 'admin', 10, 0, '2020-01-01', 'active', datetime('now'));"

# 3. 执行过期检查
node src/scripts/check-expired-codes.js

# 4. 验证状态已更新
sqlite3 /opt/flumind-cn/backend/data/flumind.sqlite "SELECT code, status, expires_at FROM invitation_codes WHERE code = 'TEST-EXPIRED';"
```

## 部署清单

部署定时任务时，请确认：

- [ ] crontab 配置已添加
- [ ] 日志目录有写入权限
- [ ] 脚本路径正确
- [ ] 数据库路径正确
- [ ] 时区设置正确
- [ ] 手动测试通过
- [ ] 日志轮转已配置
- [ ] 监控告警已设置（可选）

---

**文档版本**: 1.0  
**最后更新**: 2026-01-29  
**维护者**: Kiro AI Assistant
