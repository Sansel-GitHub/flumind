#!/bin/bash

# PostgreSQL 迁移健康检查运行脚本

echo "=================================="
echo "PostgreSQL 迁移健康检查"
echo "=================================="
echo ""

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 检查是否在正确的目录
if [ ! -f "package.json" ]; then
    echo -e "${RED}错误: 请在 backend 目录下运行此脚本${NC}"
    exit 1
fi

# 检查 .env 文件
if [ ! -f ".env" ]; then
    echo -e "${YELLOW}警告: 未找到 .env 文件${NC}"
    echo "请确保已配置数据库连接信息"
    exit 1
fi

# 显示菜单
echo "请选择要运行的检查:"
echo "1) 数据库健康检查 (推荐先运行)"
echo "2) API 端点测试"
echo "3) 完整检查 (数据库 + API)"
echo "4) 退出"
echo ""
read -p "请输入选项 (1-4): " choice

case $choice in
    1)
        echo ""
        echo -e "${GREEN}开始数据库健康检查...${NC}"
        echo ""
        node src/scripts/migration-health-check.js
        ;;
    2)
        echo ""
        read -p "请输入 API 地址 (默认: http://localhost:3002): " api_url
        api_url=${api_url:-http://localhost:3002}
        echo ""
        echo -e "${GREEN}开始 API 端点测试...${NC}"
        echo ""
        API_BASE_URL=$api_url node src/scripts/api-health-check.js
        ;;
    3)
        echo ""
        echo -e "${GREEN}开始完整健康检查...${NC}"
        echo ""
        
        # 先运行数据库检查
        echo "第一步: 数据库健康检查"
        echo "----------------------------------------"
        node src/scripts/migration-health-check.js
        db_result=$?
        
        echo ""
        echo ""
        
        # 再运行 API 检查
        read -p "请输入 API 地址 (默认: http://localhost:3002): " api_url
        api_url=${api_url:-http://localhost:3002}
        echo ""
        echo "第二步: API 端点测试"
        echo "----------------------------------------"
        API_BASE_URL=$api_url node src/scripts/api-health-check.js
        api_result=$?
        
        echo ""
        echo "========================================"
        echo "完整检查结果汇总"
        echo "========================================"
        
        if [ $db_result -eq 0 ]; then
            echo -e "${GREEN}✅ 数据库检查: 通过${NC}"
        else
            echo -e "${RED}❌ 数据库检查: 失败${NC}"
        fi
        
        if [ $api_result -eq 0 ]; then
            echo -e "${GREEN}✅ API 检查: 通过${NC}"
        else
            echo -e "${RED}❌ API 检查: 失败${NC}"
        fi
        
        echo ""
        
        if [ $db_result -eq 0 ] && [ $api_result -eq 0 ]; then
            echo -e "${GREEN}🎉 所有检查通过！迁移成功！${NC}"
            exit 0
        else
            echo -e "${RED}❌ 发现问题，请查看上面的详细信息${NC}"
            exit 1
        fi
        ;;
    4)
        echo "退出"
        exit 0
        ;;
    *)
        echo -e "${RED}无效的选项${NC}"
        exit 1
        ;;
esac
