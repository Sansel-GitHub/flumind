#!/bin/bash

# 快速健康检查脚本 - 适合在服务器上运行

set -e

echo "╔════════════════════════════════════════════════════════════╗"
echo "║     Flumind PostgreSQL 快速健康检查                        ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

# 检查是否在 backend 目录
if [ ! -f "package.json" ]; then
    echo -e "${RED}错误: 请在 backend 目录下运行此脚本${NC}"
    exit 1
fi

# 1. 检查环境
echo -e "${CYAN}[1/6] 检查运行环境...${NC}"
if [ ! -f ".env" ]; then
    echo -e "${RED}✗ 未找到 .env 文件${NC}"
    exit 1
fi
echo -e "${GREEN}✓ 环境配置正常${NC}"
echo ""

# 2. 检查数据库连接
echo -e "${CYAN}[2/6] 检查数据库连接...${NC}"
if node -e "
const { sequelize } = require('./src/config/database');
sequelize.authenticate()
  .then(() => { console.log('✓ 数据库连接成功'); process.exit(0); })
  .catch(err => { console.error('✗ 数据库连接失败:', err.message); process.exit(1); });
" 2>/dev/null; then
    echo -e "${GREEN}✓ PostgreSQL 连接正常${NC}"
else
    echo -e "${RED}✗ 数据库连接失败${NC}"
    exit 1
fi
echo ""

# 3. 检查表结构
echo -e "${CYAN}[3/6] 检查数据库表...${NC}"
TABLE_COUNT=$(node -e "
const { sequelize } = require('./src/config/database');
sequelize.query(\"SELECT COUNT(*) as count FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'\")
  .then(([results]) => { console.log(results[0].count); process.exit(0); })
  .catch(err => { console.error('0'); process.exit(1); });
" 2>/dev/null)

if [ "$TABLE_COUNT" -ge 15 ]; then
    echo -e "${GREEN}✓ 找到 $TABLE_COUNT 个表${NC}"
else
    echo -e "${YELLOW}⚠ 只找到 $TABLE_COUNT 个表，可能缺少某些表${NC}"
fi
echo ""

# 4. 检查数据
echo -e "${CYAN}[4/6] 检查数据完整性...${NC}"
USER_COUNT=$(node -e "
const { User } = require('./src/models');
User.count()
  .then(count => { console.log(count); process.exit(0); })
  .catch(err => { console.error('0'); process.exit(1); });
" 2>/dev/null)

BOARD_COUNT=$(node -e "
const { Board } = require('./src/models');
Board.count()
  .then(count => { console.log(count); process.exit(0); })
  .catch(err => { console.error('0'); process.exit(1); });
" 2>/dev/null)

echo -e "${GREEN}✓ 用户数: $USER_COUNT${NC}"
echo -e "${GREEN}✓ 画板数: $BOARD_COUNT${NC}"
echo ""

# 5. 检查后端服务
echo -e "${CYAN}[5/6] 检查后端服务...${NC}"
if command -v pm2 &> /dev/null; then
    if pm2 list | grep -q "flumind-backend.*online"; then
        echo -e "${GREEN}✓ 后端服务运行中${NC}"
    else
        echo -e "${YELLOW}⚠ 后端服务未运行${NC}"
    fi
else
    echo -e "${YELLOW}⚠ 未安装 pm2，跳过服务检查${NC}"
fi
echo ""

# 6. 检查 API 健康
echo -e "${CYAN}[6/6] 检查 API 端点...${NC}"
if command -v curl &> /dev/null; then
    # 尝试本地端口
    if curl -s http://localhost:3002/health > /dev/null 2>&1; then
        echo -e "${GREEN}✓ API 健康检查通过 (localhost:3002)${NC}"
    # 尝试域名
    elif curl -s http://flumind.cn/health > /dev/null 2>&1; then
        echo -e "${GREEN}✓ API 健康检查通过 (flumind.cn)${NC}"
    else
        echo -e "${YELLOW}⚠ API 端点无响应${NC}"
    fi
else
    echo -e "${YELLOW}⚠ 未安装 curl，跳过 API 检查${NC}"
fi
echo ""

# 总结
echo "════════════════════════════════════════════════════════════"
echo -e "${GREEN}快速检查完成！${NC}"
echo ""
echo "如需详细检查，请运行："
echo "  ./run-health-check.sh"
echo ""
echo "或手动运行："
echo "  node src/scripts/migration-health-check.js"
echo "  node src/scripts/api-health-check.js"
echo "════════════════════════════════════════════════════════════"
