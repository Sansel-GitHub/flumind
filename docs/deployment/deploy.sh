#!/bin/bash
# Flumind 快速部署脚本
# 在服务器上运行此脚本

set -e

echo "🚀 Flumind 部署脚本"
echo "===================="

# 检查 Docker
if ! command -v docker &> /dev/null; then
    echo "❌ Docker 未安装，正在安装..."
    curl -fsSL https://get.docker.com | sh
    systemctl start docker
    systemctl enable docker
fi

# 检查 Docker Compose
if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose 未安装，正在安装..."
    curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
    chmod +x /usr/local/bin/docker-compose
fi

echo "✅ Docker 和 Docker Compose 已就绪"

# 检查 .env 文件
if [ ! -f .env ]; then
    echo "⚠️  未找到 .env 文件，正在从模板创建..."
    cp .env.production .env
    
    # 生成随机 JWT 密钥
    JWT_SECRET=$(openssl rand -base64 32)
    sed -i "s/your-super-secret-jwt-key-change-this-in-production/$JWT_SECRET/" .env
    
    echo "📝 请编辑 .env 文件配置你的域名和其他设置"
    echo "   nano .env"
    exit 1
fi

echo "✅ 配置文件已就绪"

# 构建并启动
echo "🔨 正在构建和启动服务..."
docker-compose down 2>/dev/null || true
docker-compose up -d --build

# 等待服务启动
echo "⏳ 等待服务启动..."
sleep 10

# 检查服务状态
echo ""
echo "📊 服务状态:"
docker-compose ps

# 健康检查
echo ""
echo "🏥 健康检查:"
if curl -s http://localhost:3000/health | grep -q "ok"; then
    echo "✅ 后端服务正常"
else
    echo "❌ 后端服务异常，请检查日志: docker-compose logs backend"
fi

if curl -s http://localhost | grep -q "Flumind"; then
    echo "✅ 前端服务正常"
else
    echo "❌ 前端服务异常，请检查日志: docker-compose logs frontend"
fi

echo ""
echo "🎉 部署完成！"
echo ""
echo "访问地址:"
echo "  - 本地: http://localhost"
echo "  - 外网: http://你的服务器IP"
echo ""
echo "常用命令:"
echo "  - 查看日志: docker-compose logs -f"
echo "  - 重启服务: docker-compose restart"
echo "  - 停止服务: docker-compose down"
