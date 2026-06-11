/**
 * @module database.js
 * @description 数据库配置模块
 * @入口 testConnection
 * @核心能力 提供 Sequelize 实例、数据库连接测试、模型同步、连接关闭
 */

const { Sequelize } = require('sequelize');
require('dotenv').config();

const dialect = process.env.DB_DIALECT || 'sqlite';

function buildSqliteConfig(env) {
  const path = require('path');
  const fs = require('fs');
  const storage = process.env.DB_STORAGE || path.join(process.cwd(), 'data', 'flumind.db');
  // 确保数据目录存在
  const dir = path.dirname(storage);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return {
    dialect: 'sqlite',
    storage,
    logging: env === 'development' ? console.log : false,
  };
}

function buildPostgresConfig(env) {
  const base = {
    dialect: 'postgres',
    username: process.env.DB_USER || 'flumind_user',
    password: process.env.DB_PASSWORD || 'password',
    database: process.env.DB_NAME || (env === 'test' ? 'flumind_test' : 'flumind'),
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    logging: env === 'development' ? console.log : false,
    pool: { max: env === 'production' ? 20 : 5, min: 0, acquire: 30000, idle: 10000 },
  };
  if (env === 'production' && process.env.DB_SSL === 'true') {
    base.dialectOptions = { ssl: { require: true, rejectUnauthorized: false } };
  }
  return base;
}

const config = {
  development: dialect === 'sqlite' ? buildSqliteConfig('development') : buildPostgresConfig('development'),
  test: dialect === 'sqlite' ? { ...buildSqliteConfig('test'), storage: ':memory:' } : buildPostgresConfig('test'),
  production: dialect === 'sqlite' ? buildSqliteConfig('production') : buildPostgresConfig('production'),
};

const env = process.env.NODE_ENV || 'development';
const dbConfig = config[env];

let sequelize;

if (dbConfig.dialect === 'sqlite') {
  sequelize = new Sequelize(dbConfig);
} else if (process.env.DATABASE_URL) {
  sequelize = new Sequelize(process.env.DATABASE_URL, dbConfig);
} else {
  sequelize = new Sequelize(
    dbConfig.database,
    dbConfig.username,
    dbConfig.password,
    dbConfig
  );
}

/**
 * 测试数据库连接
 */
async function testConnection() {
  try {
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功');
    return true;
  } catch (error) {
    console.error('❌ 数据库连接失败:', error.message);
    return false;
  }
}

/**
 * 同步数据库模型
 * @param {boolean} force - 是否强制重建表（会删除现有数据）
 */
async function syncDatabase(force = false) {
  try {
    await sequelize.sync({ force });
    console.log(`✅ 数据库同步完成 ${force ? '(强制重建)' : ''}`);
    return true;
  } catch (error) {
    console.error('❌ 数据库同步失败:', error.message);
    return false;
  }
}

/**
 * 优雅关闭数据库连接
 */
async function closeConnection() {
  try {
    await sequelize.close();
    console.log('✅ 数据库连接已关闭');
  } catch (error) {
    console.error('❌ 关闭数据库连接失败:', error.message);
  }
}

module.exports = {
  sequelize,
  testConnection,
  syncDatabase,
  closeConnection,
  config
};