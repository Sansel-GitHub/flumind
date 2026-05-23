#!/usr/bin/env python3
import subprocess
import sys

print("=" * 60)
print("🚀 Flumind 部署到开发服务器")
print("=" * 60)

deploy_script = """
set -e

PROJECT_DIR=/opt/flumind-dev

echo "=========================================="
echo "  第 1 步：拉取最新代码"
echo "=========================================="
cd $PROJECT_DIR
git checkout -- .
git pull origin sansel2

echo ""
echo "=========================================="
echo "  第 2 步：前端 - 安装依赖"
echo "=========================================="
cd $PROJECT_DIR/frontend
pnpm install

echo ""
echo "=========================================="
echo "  第 3 步：后端 - 安装依赖"
echo "=========================================="
cd $PROJECT_DIR/backend
pnpm install

echo ""
echo "=========================================="
echo "  第 4 步：后端 - 重启服务"
echo "=========================================="
pm2 restart flumind-backend-dev

echo ""
echo "=========================================="
echo "  第 5 步：Nginx - 重载（确保前端文件更新）"
echo "=========================================="
nginx -t && nginx -s reload

echo ""
echo "=========================================="
echo "  第 6 步：验证服务状态"
echo "=========================================="
pm2 status

echo ""
echo "============================================================"
echo "✅ 部署完成！"
echo "🌐 访问地址: http://dev.flumind.cn"
echo "💡 提示：请强制刷新浏览器（Ctrl+Shift+R）查看更新"
echo ""
echo "📌 说明："
echo "  - 前端通过 Nginx 直接提供 ES Module 原始文件"
echo "  - git pull 后前端代码立即生效，无需构建"
echo "  - 如需生产构建，请确保 Node.js >= 20 后执行 vite build"
echo "============================================================"
"""

print("\n🔌 正在连接服务器并执行部署...\n")
try:
    result = subprocess.run([
        'ssh',
        '-o', 'StrictHostKeyChecking=no',
        '-o', 'ServerAliveInterval=30',
        '-o', 'ServerAliveCountMax=3',
        'root@8.129.160.42',
        'bash -s'
    ], input=deploy_script, capture_output=True, text=True, timeout=120)

    print(result.stdout)
    if result.stderr:
        print("\n⚠️  警告/错误信息：")
        print(result.stderr)

except subprocess.TimeoutExpired:
    print("\n❌ 部署超时（120秒），SSH 连接可能中断")
    print("请手动执行以下命令:")
    print("  ssh root@8.129.160.42")
    print("  cd /opt/flumind-dev && git checkout -- . && git pull origin sansel2")
    print("  cd frontend && pnpm install")
    print("  cd ../backend && pnpm install")
    print("  pm2 restart flumind-backend-dev")
    print("  nginx -t && nginx -s reload")
    print("  pm2 status")
except Exception as e:
    print(f"\n❌ 部署失败: {e}")
    print("\n请手动执行以下命令:")
    print("  ssh root@8.129.160.42")
    print("  cd /opt/flumind-dev && git checkout -- . && git pull origin sansel2")
    print("  cd frontend && pnpm install")
    print("  cd ../backend && pnpm install")
    print("  pm2 restart flumind-backend-dev")
    print("  nginx -t && nginx -s reload")
    print("  pm2 status")
