/**
 * 测试：database.js 配置模块在 SQLite 方言下正确工作
 * 验证：环境变量控制方言选择，SQLite 模式正确配置存储路径
 */

const { Sequelize } = require('sequelize');
const path = require('path');
const os = require('os');

test('SQLite 内存数据库可以 authenticate 和 sync', async () => {
  const sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: ':memory:',
    logging: false,
  });

  await sequelize.authenticate();
  await sequelize.sync();
  await sequelize.close();
});

test('SQLite 文件数据库可以创建并写入数据', async () => {
  const tmpDir = os.tmpdir();
  const dbPath = path.join(tmpDir, `flumind-test-${Date.now()}.db`);

  const sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: dbPath,
    logging: false,
  });

  const { DataTypes } = require('sequelize');
  const TestTable = sequelize.define('Test', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING },
    payload: { type: DataTypes.JSON },
  });

  await sequelize.sync({ force: true });

  const row = await TestTable.create({ name: 'hello', payload: { key: 'val' } });
  expect(row.id).toBeTruthy();
  expect(row.payload.key).toBe('val');

  await sequelize.close();

  // 清理测试文件
  const fs = require('fs');
  fs.unlinkSync(dbPath);
});

test('DB_DIALECT=sqlite 时，配置模块返回 SQLite 配置', () => {
  // 模拟环境变量
  const originalEnv = process.env.DB_DIALECT;
  process.env.DB_DIALECT = 'sqlite';

  // 重新加载配置模块（清除 require 缓存）
  const configPath = require.resolve('../config/database');
  delete require.cache[configPath];

  const { config } = require('../config/database');
  const env = process.env.NODE_ENV || 'development';
  const dbConfig = config[env];

  expect(dbConfig.dialect).toBe('sqlite');
  expect(dbConfig.storage).toBeTruthy();

  // 恢复环境变量
  process.env.DB_DIALECT = originalEnv;
  delete require.cache[configPath];
});
