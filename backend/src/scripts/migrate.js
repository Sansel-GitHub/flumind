/**
 * 数据库迁移管理器
 * 
 * 用法：
 *   pnpm run db:migrate          # 跑所有未执行的迁移
 *   pnpm run db:migrate --status # 查看迁移状态
 *   pnpm run db:migrate --rollback <文件名> # 回滚指定迁移
 * 
 * 规则：
 *   - 迁移文件放在 src/migrations/ 目录
 *   - 文件名格式：NNN-描述.js（如 004-add-xxx.js）
 *   - 必须导出 up(queryInterface, Sequelize) 和 down(queryInterface, Sequelize)
 *   - 已执行的迁移记录在数据库 schema_migrations 表中，不会重复执行
 */

require('dotenv').config();
const path = require('path');
const fs = require('fs');
const { Sequelize } = require('sequelize');

// ── 数据库连接（复用项目配置）──────────────────────────────────────────────
const dbConfig = {
  dialect: process.env.DB_DIALECT || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'flumind',
  username: process.env.DB_USER || 'flumind_user',
  password: process.env.DB_PASSWORD || '',
  logging: false,
};

if (dbConfig.dialect === 'sqlite') {
  dbConfig.storage = process.env.DB_STORAGE || './data/flumind.sqlite';
}

const sequelize = new Sequelize(dbConfig);
const qi = sequelize.getQueryInterface();

// ── 迁移文件目录 ────────────────────────────────────────────────────────────
const MIGRATIONS_DIR = path.join(__dirname, '../migrations');

// ── 初始化 schema_migrations 表 ─────────────────────────────────────────────
async function ensureMigrationsTable() {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id        SERIAL PRIMARY KEY,
      filename  VARCHAR(255) NOT NULL UNIQUE,
      ran_at    TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);
}

// ── 获取已执行的迁移列表 ─────────────────────────────────────────────────────
async function getRanMigrations() {
  const [rows] = await sequelize.query(
    'SELECT filename FROM schema_migrations ORDER BY ran_at ASC'
  );
  return rows.map(r => r.filename);
}

// ── 获取所有迁移文件（只取有 up/down 的标准格式，按文件名排序）──────────────
function getMigrationFiles() {
  // 只扫描 NNN-xxx.js 格式的标准迁移文件，跳过旧的自执行脚本
  return fs.readdirSync(MIGRATIONS_DIR)
    .filter(f => /^\d{3}-.*\.js$/.test(f))
    .sort()
    .filter(f => {
      try {
        const mod = require(path.join(MIGRATIONS_DIR, f));
        return typeof mod.up === 'function';
      } catch {
        return false;
      }
    });
}

// ── 执行单个迁移 ─────────────────────────────────────────────────────────────
async function runMigration(filename) {
  const mod = require(path.join(MIGRATIONS_DIR, filename));
  console.log(`  ▶ 执行: ${filename}`);
  await mod.up(qi, Sequelize);
  await sequelize.query(
    'INSERT INTO schema_migrations (filename) VALUES (:filename)',
    { replacements: { filename } }
  );
  console.log(`  ✅ 完成: ${filename}`);
}

// ── 回滚单个迁移 ─────────────────────────────────────────────────────────────
async function rollbackMigration(filename) {
  const mod = require(path.join(MIGRATIONS_DIR, filename));
  if (typeof mod.down !== 'function') {
    console.log(`  ⚠️  ${filename} 没有 down 方法，跳过回滚`);
    return;
  }
  console.log(`  ◀ 回滚: ${filename}`);
  await mod.down(qi, Sequelize);
  await sequelize.query(
    'DELETE FROM schema_migrations WHERE filename = :filename',
    { replacements: { filename } }
  );
  console.log(`  ✅ 已回滚: ${filename}`);
}

// ── 主流程 ───────────────────────────────────────────────────────────────────
async function main() {
  const args = process.argv.slice(2);
  const isStatus = args.includes('--status');
  const rollbackIdx = args.indexOf('--rollback');
  const rollbackFile = rollbackIdx !== -1 ? args[rollbackIdx + 1] : null;

  try {
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功');
    await ensureMigrationsTable();

    const allFiles = getMigrationFiles();
    const ranFiles = await getRanMigrations();
    const pendingFiles = allFiles.filter(f => !ranFiles.includes(f));

    // ── 查看状态 ──
    if (isStatus) {
      console.log('\n迁移状态：');
      allFiles.forEach(f => {
        const status = ranFiles.includes(f) ? '✅ 已执行' : '⏳ 待执行';
        console.log(`  ${status}  ${f}`);
      });
      console.log(`\n共 ${allFiles.length} 个迁移，${ranFiles.length} 个已执行，${pendingFiles.length} 个待执行`);
      return;
    }

    // ── 回滚 ──
    if (rollbackFile) {
      if (!ranFiles.includes(rollbackFile)) {
        console.log(`❌ ${rollbackFile} 未执行过，无需回滚`);
        return;
      }
      await rollbackMigration(rollbackFile);
      return;
    }

    // ── 执行待跑的迁移 ──
    if (pendingFiles.length === 0) {
      console.log('✅ 所有迁移已是最新，无需执行');
      return;
    }

    console.log(`\n发现 ${pendingFiles.length} 个待执行迁移：`);
    for (const f of pendingFiles) {
      await runMigration(f);
    }
    console.log(`\n✅ 全部迁移执行完毕`);

  } catch (err) {
    console.error('❌ 迁移失败:', err.message);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
}

main();
