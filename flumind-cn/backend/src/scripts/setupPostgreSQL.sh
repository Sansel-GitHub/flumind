#!/bin/bash

# PostgreSQL 数据库设置脚本
# 用于在服务器上设置 PostgreSQL 数据库和用户

set -e

echo "🐘 PostgreSQL 数据库设置脚本"
echo "================================"

# 配置变量
DB_NAME="flumind"
DB_USER="flumind_user"
DB_PASSWORD="flumind_password_2024"
POSTGRES_VERSION="14"

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 打印彩色消息
print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

# 检查是否为 root 用户
check_root() {
    if [[ $EUID -eq 0 ]]; then
        print_info "以 root 用户身份运行"
    else
        print_warning "建议以 root 用户身份运行此脚本"
        read -p "是否继续？(y/N): " -n 1 -r
        echo
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            exit 1
        fi
    fi
}

# 检测操作系统
detect_os() {
    if [[ -f /etc/os-release ]]; then
        . /etc/os-release
        OS=$NAME
        VER=$VERSION_ID
    else
        print_error "无法检测操作系统"
        exit 1
    fi
    
    print_info "检测到操作系统: $OS $VER"
}

# 安装 PostgreSQL
install_postgresql() {
    print_info "安装 PostgreSQL..."
    
    case $OS in
        "Ubuntu"*)
            # 更新包列表
            apt update
            
            # 安装 PostgreSQL
            apt install -y postgresql postgresql-contrib postgresql-$POSTGRES_VERSION-pgvector
            
            # 启动并启用服务
            systemctl start postgresql
            systemctl enable postgresql
            ;;
        "CentOS"*|"Red Hat"*)
            # 安装 PostgreSQL 仓库
            yum install -y https://download.postgresql.org/pub/repos/yum/reporpms/EL-7-x86_64/pgdg-redhat-repo-latest.noarch.rpm
            
            # 安装 PostgreSQL
            yum install -y postgresql$POSTGRES_VERSION-server postgresql$POSTGRES_VERSION-contrib
            
            # 初始化数据库
            /usr/pgsql-$POSTGRES_VERSION/bin/postgresql-$POSTGRES_VERSION-setup initdb
            
            # 启动并启用服务
            systemctl start postgresql-$POSTGRES_VERSION
            systemctl enable postgresql-$POSTGRES_VERSION
            ;;
        *)
            print_error "不支持的操作系统: $OS"
            print_info "请手动安装 PostgreSQL"
            exit 1
            ;;
    esac
    
    print_success "PostgreSQL 安装完成"
}

# 检查 PostgreSQL 是否已安装
check_postgresql() {
    if command -v psql &> /dev/null; then
        print_success "PostgreSQL 已安装"
        psql --version
        return 0
    else
        print_warning "PostgreSQL 未安装"
        return 1
    fi
}

# 安装 pgvector 扩展
install_pgvector() {
    print_info "安装 pgvector 扩展..."
    
    case $OS in
        "Ubuntu"*)
            # pgvector 应该已经通过 postgresql-14-pgvector 包安装
            print_success "pgvector 扩展已通过包管理器安装"
            ;;
        "CentOS"*|"Red Hat"*)
            # 需要从源码编译安装 pgvector
            print_info "从源码编译安装 pgvector..."
            
            # 安装编译依赖
            yum groupinstall -y "Development Tools"
            yum install -y postgresql$POSTGRES_VERSION-devel
            
            # 下载并编译 pgvector
            cd /tmp
            git clone --branch v0.5.1 https://github.com/pgvector/pgvector.git
            cd pgvector
            make
            make install
            
            print_success "pgvector 扩展编译安装完成"
            ;;
        *)
            print_warning "请手动安装 pgvector 扩展"
            ;;
    esac
}

# 配置 PostgreSQL
configure_postgresql() {
    print_info "配置 PostgreSQL..."
    
    # 查找 PostgreSQL 配置文件
    PG_VERSION=$(psql --version | awk '{print $3}' | sed 's/\..*//')
    
    case $OS in
        "Ubuntu"*)
            PG_CONFIG_DIR="/etc/postgresql/$POSTGRES_VERSION/main"
            ;;
        "CentOS"*|"Red Hat"*)
            PG_CONFIG_DIR="/var/lib/pgsql/$POSTGRES_VERSION/data"
            ;;
    esac
    
    if [[ -d $PG_CONFIG_DIR ]]; then
        print_info "PostgreSQL 配置目录: $PG_CONFIG_DIR"
        
        # 备份原始配置
        cp "$PG_CONFIG_DIR/postgresql.conf" "$PG_CONFIG_DIR/postgresql.conf.backup"
        cp "$PG_CONFIG_DIR/pg_hba.conf" "$PG_CONFIG_DIR/pg_hba.conf.backup"
        
        # 配置监听地址
        sed -i "s/#listen_addresses = 'localhost'/listen_addresses = 'localhost'/" "$PG_CONFIG_DIR/postgresql.conf"
        
        # 配置认证方式
        sed -i "s/local   all             all                                     peer/local   all             all                                     md5/" "$PG_CONFIG_DIR/pg_hba.conf"
        
        print_success "PostgreSQL 配置完成"
    else
        print_warning "未找到 PostgreSQL 配置目录，请手动配置"
    fi
}

# 创建数据库和用户
setup_database() {
    print_info "创建数据库和用户..."
    
    # 切换到 postgres 用户并执行 SQL 命令
    sudo -u postgres psql << EOF
-- 创建用户
CREATE USER $DB_USER WITH PASSWORD '$DB_PASSWORD';

-- 创建数据库
CREATE DATABASE $DB_NAME OWNER $DB_USER;

-- 授予权限
GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;

-- 授予创建扩展的权限
ALTER USER $DB_USER CREATEDB;

-- 退出
\q
EOF

    print_success "数据库和用户创建完成"
}

# 启用 pgvector 扩展
enable_pgvector() {
    print_info "启用 pgvector 扩展..."
    
    sudo -u postgres psql -d $DB_NAME << EOF
-- 启用 pgvector 扩展
CREATE EXTENSION IF NOT EXISTS vector;

-- 验证扩展
SELECT * FROM pg_extension WHERE extname = 'vector';

-- 退出
\q
EOF

    print_success "pgvector 扩展已启用"
}

# 重启 PostgreSQL 服务
restart_postgresql() {
    print_info "重启 PostgreSQL 服务..."
    
    case $OS in
        "Ubuntu"*)
            systemctl restart postgresql
            ;;
        "CentOS"*|"Red Hat"*)
            systemctl restart postgresql-$POSTGRES_VERSION
            ;;
    esac
    
    print_success "PostgreSQL 服务已重启"
}

# 测试连接
test_connection() {
    print_info "测试数据库连接..."
    
    # 测试连接
    if PGPASSWORD=$DB_PASSWORD psql -h localhost -U $DB_USER -d $DB_NAME -c "SELECT version();" > /dev/null 2>&1; then
        print_success "数据库连接测试成功"
    else
        print_error "数据库连接测试失败"
        exit 1
    fi
}

# 显示连接信息
show_connection_info() {
    echo
    print_success "PostgreSQL 设置完成！"
    echo
    print_info "连接信息："
    echo "  主机: localhost"
    echo "  端口: 5432"
    echo "  数据库: $DB_NAME"
    echo "  用户: $DB_USER"
    echo "  密码: $DB_PASSWORD"
    echo
    print_info ".env 配置："
    echo "  DB_DIALECT=postgres"
    echo "  DB_HOST=localhost"
    echo "  DB_PORT=5432"
    echo "  DB_NAME=$DB_NAME"
    echo "  DB_USER=$DB_USER"
    echo "  DB_PASSWORD=$DB_PASSWORD"
    echo
}

# 主函数
main() {
    print_info "开始 PostgreSQL 设置..."
    
    # 检查 root 权限
    check_root
    
    # 检测操作系统
    detect_os
    
    # 检查 PostgreSQL 是否已安装
    if ! check_postgresql; then
        install_postgresql
    fi
    
    # 安装 pgvector 扩展
    install_pgvector
    
    # 配置 PostgreSQL
    configure_postgresql
    
    # 重启服务
    restart_postgresql
    
    # 创建数据库和用户
    setup_database
    
    # 启用 pgvector 扩展
    enable_pgvector
    
    # 测试连接
    test_connection
    
    # 显示连接信息
    show_connection_info
}

# 执行主函数
main "$@"