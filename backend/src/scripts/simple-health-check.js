/**
 * 简化版 PostgreSQL 健康检查脚本
 * 专注于核心功能验证
 */

require('dotenv').config();
const { sequelize } = require('../config/database');
const models = require('../models');

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

const results = { total: 0, passed: 0, failed: 0, warnings: 0 };

async function test(name, fn) {
  results.total++;
  try {
    await fn();
    results.passed++;
    log(`✅ ${name}`, 'green');
    return true;
  } catch (error) {
    results.failed++;
    log(`❌ ${name}: ${error.message}`, 'red');
    return false;
  }
}

async function main() {
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  log('║     PostgreSQL 简化健康检查                                ║', 'cyan');
  log('╚════════════════════════════════════════════════════════════╝', 'cyan');
  console.log('');

  try {
    // 1. 数据库连接
    log('1. 数据库连接检查', 'cyan');
    await test('PostgreSQL 连接', async () => {
      await sequelize.authenticate();
      if (sequelize.getDialect() !== 'postgres') {
        throw new Error(`期望 postgres，实际 ${sequelize.getDialect()}`);
      }
    });
    console.log('');

    // 2. 核心表检查
    log('2. 核心表检查', 'cyan');
    await test('用户表', async () => {
      const count = await models.User.count();
      log(`  用户数: ${count}`, 'cyan');
      if (count === 0) log('  警告: 没有用户数据', 'yellow');
    });

    await test('画板表', async () => {
      const count = await models.Board.count();
      log(`  画板数: ${count}`, 'cyan');
    });
    console.log('');

    // 3. 数据完整性
    log('3. 数据完整性检查', 'cyan');
    await test('画板外键完整性', async () => {
      const [result] = await sequelize.query(`
        SELECT COUNT(*) as count
        FROM boards b
        LEFT JOIN users u ON b.user_id = u.id
        WHERE u.id IS NULL
      `);
      if (result[0].count > 0) {
        throw new Error(`发现 ${result[0].count} 个孤立画板`);
      }
    });
    console.log('');

    // 4. 数据类型检查
    log('4. 数据类型检查', 'cyan');
    await test('画板 JSON 字段', async () => {
      const [boards] = await sequelize.query(`
        SELECT id, data FROM boards WHERE data IS NOT NULL LIMIT 3
      `);
      for (const board of boards) {
        if (typeof board.data === 'string') {
          throw new Error(`Board ${board.id} 的 data 是字符串`);
        }
      }
      log(`  检查了 ${boards.length} 个画板`, 'cyan');
    });

    await test('用户日期字段', async () => {
      const [users] = await sequelize.query(`
        SELECT id, created_at FROM users LIMIT 3
      `);
      for (const user of users) {
        if (!(user.created_at instanceof Date)) {
          throw new Error(`User ${user.id} 的 created_at 不是日期`);
        }
      }
      log(`  检查了 ${users.length} 个用户`, 'cyan');
    });
    console.log('');

    // 5. 基础 CRUD 测试
    log('5. 基础 CRUD 测试', 'cyan');
    const users = await models.User.findAll({ limit: 1 });
    if (users.length > 0) {
      const user = users[0];

      await test('画板创建和删除', async () => {
        const board = await models.Board.create({
          userId: user.id,
          title: '测试画板',
          data: { cards: [], connections: [], groups: [] }
        });
        
        const found = await models.Board.findByPk(board.id);
        if (!found) throw new Error('创建的画板无法读取');
        
        await board.destroy();
        const deleted = await models.Board.findByPk(board.id);
        if (deleted) throw new Error('画板删除失败');
      });
    } else {
      log('  跳过 CRUD 测试（没有用户）', 'yellow');
      results.warnings++;
    }
    console.log('');

    // 6. 性能检查
    log('6. 性能检查', 'cyan');
    await test('查询性能', async () => {
      const start = Date.now();
      await models.User.findAll({
        include: [{ model: models.Board, as: 'boards', limit: 5 }],
        limit: 5
      });
      const duration = Date.now() - start;
      log(`  查询耗时: ${duration}ms`, 'cyan');
      if (duration > 1000) {
        log(`  警告: 查询较慢`, 'yellow');
        results.warnings++;
      }
    });
    console.log('');

  } catch (error) {
    log(`严重错误: ${error.message}`, 'red');
    console.error(error);
  } finally {
    await sequelize.close();
  }

  // 输出结果
  log('测试结果汇总', 'cyan');
  console.log(`总测试数: ${results.total}`);
  log(`通过: ${results.passed}`, 'green');
  if (results.failed > 0) log(`失败: ${results.failed}`, 'red');
  if (results.warnings > 0) log(`警告: ${results.warnings}`, 'yellow');
  console.log('');

  if (results.failed === 0) {
    if (results.warnings === 0) {
      log('🎉 所有检查通过！', 'green');
    } else {
      log(`⚠️  检查通过，但有 ${results.warnings} 个警告`, 'yellow');
    }
    process.exit(0);
  } else {
    log(`❌ 发现 ${results.failed} 个问题`, 'red');
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error('检查执行失败:', error);
    process.exit(1);
  });
}

module.exports = { main };
