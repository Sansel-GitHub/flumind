/**
 * 用户设置表迁移脚本
 * 创建 user_settings 表用于存储用户的个性化设置
 * 支持 SQLite 和 PostgreSQL
 */

const { Sequelize } = require('sequelize');
const path = require('path');
require('dotenv').config();

// 根据环境变量选择数据库类型
const dbDialect = process.env.DB_DIALECT || 'sqlite';

// 创建数据库连接
const sequelize = dbDialect === 'sqlite'
  ? new Sequelize({
      dialect: 'sqlite',
      storage: process.env.DB_STORAGE || path.join(__dirname, '../../data/flumind.sqlite'),
      logging: false
    })
  : new Sequelize(
      process.env.DB_NAME || 'flumind',
      process.env.DB_USER || 'postgres',
      process.env.DB_PASSWORD || '',
      {
        host: process.env.DB_HOST || 'localhost',
        port: process.env.DB_PORT || 5432,
        dialect: 'postgres',
        logging: false
      }
    );

async function migrate() {
  try {
    console.log(`开始创建 user_settings 表 (数据库类型: ${dbDialect})...`);

    // 测试数据库连接
    await sequelize.authenticate();
    console.log('✓ 数据库连接成功');

    if (dbDialect === 'sqlite') {
      // SQLite 版本的建表语句
      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS user_settings (
          id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
          user_id TEXT NOT NULL UNIQUE,
          work_start_hour INTEGER NOT NULL DEFAULT 6 CHECK (work_start_hour >= 0 AND work_start_hour < 24),
          work_end_hour INTEGER NOT NULL DEFAULT 22 CHECK (work_end_hour >= 1 AND work_end_hour <= 24),
          enable_notifications INTEGER DEFAULT 1,
          enable_auto_open_urls INTEGER DEFAULT 1,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
      `);

      console.log('✓ user_settings 表创建成功 (SQLite)');

      // 创建索引
      await sequelize.query(`
        CREATE INDEX IF NOT EXISTS idx_user_settings_user_id ON user_settings(user_id);
      `);

      console.log('✓ 索引创建成功');

      // SQLite 使用触发器来自动更新 updated_at
      await sequelize.query(`
        CREATE TRIGGER IF NOT EXISTS update_user_settings_updated_at
        AFTER UPDATE ON user_settings
        FOR EACH ROW
        BEGIN
          UPDATE user_settings SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
        END;
      `);

      console.log('✓ 触发器创建成功');

    } else {
      // PostgreSQL 版本的建表语句
      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS user_settings (
          id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
          user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
          work_start_hour INTEGER NOT NULL DEFAULT 6 CHECK (work_start_hour >= 0 AND work_start_hour < 24),
          work_end_hour INTEGER NOT NULL DEFAULT 22 CHECK (work_end_hour >= 1 AND work_end_hour <= 24),
          enable_notifications BOOLEAN DEFAULT TRUE,
          enable_auto_open_urls BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        );
      `);

      console.log('✓ user_settings 表创建成功 (PostgreSQL)');

      // 创建索引
      await sequelize.query(`
        CREATE INDEX IF NOT EXISTS idx_user_settings_user_id ON user_settings(user_id);
      `);

      console.log('✓ 索引创建成功');

      // 创建更新时间戳触发器
      await sequelize.query(`
        CREATE TRIGGER update_user_settings_updated_at 
        BEFORE UPDATE ON user_settings
        FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
      `);

      console.log('✓ 触发器创建成功');
    }

    console.log('\n✅ 迁移完成！');
    await sequelize.close();
    process.exit(0);

  } catch (error) {
    console.error('❌ 迁移失败:', error);
    await sequelize.close();
    process.exit(1);
  }
}

migrate();
