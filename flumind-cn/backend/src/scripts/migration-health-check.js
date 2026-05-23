/**
 * PostgreSQL 迁移健康检查脚本
 * 用于验证从 SQLite 迁移到 PostgreSQL 后的系统完整性
 */

require('dotenv').config();
const { sequelize } = require('../config/database');
const models = require('../models');

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
  console.log('\n' + '='.repeat(60));
  log(title, 'cyan');
  console.log('='.repeat(60));
}

function logSuccess(message) {
  log(`✅ ${message}`, 'green');
}

function logError(message) {
  log(`❌ ${message}`, 'red');
}

function logWarning(message) {
  log(`⚠️  ${message}`, 'yellow');
}

function logInfo(message) {
  log(`ℹ️  ${message}`, 'blue');
}

const testResults = {
  total: 0,
  passed: 0,
  failed: 0,
  warnings: 0,
  errors: []
};

async function runTest(name, fn) {
  testResults.total++;
  try {
    await fn();
    testResults.passed++;
    logSuccess(name);
    return true;
  } catch (error) {
    testResults.failed++;
    testResults.errors.push({ name, error: error.message });
    logError(`${name}: ${error.message}`);
    return false;
  }
}

/**
 * 1. 数据库连接检查
 */
async function checkDatabaseConnection() {
  logSection('1. 数据库连接检查');

  await runTest('PostgreSQL 连接', async () => {
    await sequelize.authenticate();
    logInfo('  连接成功');
  });

  await runTest('数据库版本', async () => {
    const [result] = await sequelize.query('SELECT version()');
    logInfo(`  ${result[0].version}`);
  });

  await runTest('数据库配置', async () => {
    const config = sequelize.config;
    logInfo(`  数据库: ${config.database}`);
    logInfo(`  主机: ${config.host}:${config.port}`);
    logInfo(`  用户: ${config.username}`);
    
    if (!config.database || !config.host || !config.username) {
      throw new Error('数据库配置不完整');
    }
  });
}

/**
 * 2. 表结构检查
 */
async function checkTableStructure() {
  logSection('2. 表结构检查');

  const expectedTables = [
    'users',
    'boards',
    'share_tokens',
    'payments',
    'invite_codes',
    'feedbacks',
    'referral_records',
    'ai_generation_logs',
    'ai_expansion_logs',
    'ai_prompt_configs',
    'referrals',
    'invitation_codes',
    'invitation_code_usages',
    'credit_transactions',
    'user_settings'
  ];

  await runTest('检查所有必需表是否存在', async () => {
    const [results] = await sequelize.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_type = 'BASE TABLE'
    `);
    
    const existingTables = results.map(r => r.table_name);
    logInfo(`  找到 ${existingTables.length} 个表`);
    
    const missingTables = expectedTables.filter(t => !existingTables.includes(t));
    if (missingTables.length > 0) {
      throw new Error(`缺少表: ${missingTables.join(', ')}`);
    }
  });

  await runTest('检查表索引', async () => {
    const [indexes] = await sequelize.query(`
      SELECT 
        tablename,
        indexname,
        indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
      ORDER BY tablename, indexname
    `);
    
    logInfo(`  找到 ${indexes.length} 个索引`);
    
    const criticalIndexes = [
      'users_email',
      'boards_user_id'
    ];
    
    const indexNames = indexes.map(i => i.indexname);
    const missingIndexes = criticalIndexes.filter(idx => 
      !indexNames.some(name => name.includes(idx))
    );
    
    if (missingIndexes.length > 0) {
      logWarning(`  缺少推荐索引: ${missingIndexes.join(', ')}`);
      testResults.warnings++;
    }
  });
}

/**
 * 3. 数据完整性检查
 */
async function checkDataIntegrity() {
  logSection('3. 数据完整性检查');

  await runTest('用户表数据检查', async () => {
    const userCount = await models.User.count();
    logInfo(`  用户总数: ${userCount}`);
    
    if (userCount === 0) {
      logWarning('  没有用户数据');
      testResults.warnings++;
    }
    
    const usersWithoutEmail = await models.User.count({
      where: { email: null }
    });
    
    if (usersWithoutEmail > 0) {
      throw new Error(`发现 ${usersWithoutEmail} 个用户没有邮箱`);
    }
  });

  await runTest('画板表数据检查', async () => {
    const boardCount = await models.Board.count();
    logInfo(`  画板总数: ${boardCount}`);
    
    const [orphanBoards] = await sequelize.query(`
      SELECT COUNT(*) as count
      FROM boards b
      LEFT JOIN users u ON b.user_id = u.id
      WHERE u.id IS NULL
    `);
    
    if (orphanBoards[0].count > 0) {
      throw new Error(`发现 ${orphanBoards[0].count} 个孤立画板（用户不存在）`);
    }
  });

  await runTest('支付记录数据检查', async () => {
    const paymentCount = await models.Payment.count();
    logInfo(`  支付记录数: ${paymentCount}`);
    
    if (paymentCount > 0) {
      const [orphanPayments] = await sequelize.query(`
        SELECT COUNT(*) as count
        FROM payments p
        LEFT JOIN users u ON p.user_id = u.id
        WHERE u.id IS NULL
      `);
      
      if (orphanPayments[0].count > 0) {
        throw new Error(`发现 ${orphanPayments[0].count} 个孤立支付记录`);
      }
    }
  });

  await runTest('AI 日志数据检查', async () => {
    const genLogCount = await models.AIGenerationLog.count();
    const expLogCount = await models.AIExpansionLog.count();
    
    logInfo(`  AI 生成日志数: ${genLogCount}`);
    logInfo(`  AI 扩展日志数: ${expLogCount}`);
  });
}

/**
 * 4. 数据类型检查
 */
async function checkDataTypes() {
  logSection('4. 数据类型检查');

  await runTest('检查 JSON 字段', async () => {
    const [boards] = await sequelize.query(`
      SELECT id, data
      FROM boards
      WHERE data IS NOT NULL
      LIMIT 5
    `);
    
    for (const board of boards) {
      if (typeof board.data === 'string') {
        throw new Error(`Board ${board.id} 的 data 字段是字符串，应该是 JSON`);
      }
    }
    
    logInfo(`  检查了 ${boards.length} 个画板的 JSON 字段`);
  });

  await runTest('检查日期时间字段', async () => {
    const [users] = await sequelize.query(`
      SELECT id, created_at, updated_at
      FROM users
      WHERE created_at IS NOT NULL
      LIMIT 5
    `);
    
    for (const user of users) {
      if (!(user.created_at instanceof Date)) {
        throw new Error(`User ${user.id} 的 created_at 不是日期类型`);
      }
    }
    
    logInfo(`  检查了 ${users.length} 个用户的日期字段`);
  });

  await runTest('检查布尔字段', async () => {
    const [users] = await sequelize.query(`
      SELECT id, is_premium
      FROM users
      LIMIT 5
    `);
    
    for (const user of users) {
      if (typeof user.is_premium !== 'boolean') {
        throw new Error(`User ${user.id} 的 is_premium 不是布尔类型`);
      }
    }
    
    logInfo(`  检查了 ${users.length} 个用户的布尔字段`);
  });
}

/**
 * 5. 关键业务功能测试
 */
async function checkBusinessLogic() {
  logSection('5. 关键业务功能测试');

  await runTest('用户查询功能', async () => {
    const users = await models.User.findAll({ limit: 1 });
    if (users.length > 0) {
      const user = users[0];
      
      const boards = await user.getBoards();
      logInfo(`  用户 ${user.email} 有 ${boards.length} 个画板`);
    }
  });

  await runTest('画板 CRUD 操作', async () => {
    const users = await models.User.findAll({ limit: 1 });
    if (users.length === 0) {
      logWarning('  没有用户，跳过测试');
      testResults.warnings++;
      return;
    }
    
    const user = users[0];
    
    const testBoard = await models.Board.create({
      user_id: user.id,
      title: '健康检查测试画板',
      data: { nodes: [], edges: [] },
      is_public: false
    });
    
    const foundBoard = await models.Board.findByPk(testBoard.id);
    if (!foundBoard) {
      throw new Error('创建的画板无法读取');
    }
    
    await foundBoard.update({ title: '更新后的标题' });
    await foundBoard.reload();
    if (foundBoard.title !== '更新后的标题') {
      throw new Error('画板更新失败');
    }
    
    await foundBoard.destroy();
    const deletedBoard = await models.Board.findByPk(testBoard.id);
    if (deletedBoard) {
      throw new Error('画板删除失败');
    }
    
    logInfo('  CRUD 操作全部通过');
  });

  await runTest('AI 提示词配置', async () => {
    const configs = await models.AIPromptConfig.findAll({ limit: 1 });
    if (configs.length > 0) {
      const config = configs[0];
      logInfo(`  找到场景: ${config.scenario_name}`);
      
      if (!config.system_prompt || !config.user_prompt_template) {
        throw new Error('AI 配置缺少必要字段');
      }
    } else {
      logWarning('  没有 AI 提示词配置');
      testResults.warnings++;
    }
  });
}

/**
 * 6. 性能检查
 */
async function checkPerformance() {
  logSection('6. 性能检查');

  await runTest('查询性能测试', async () => {
    const start = Date.now();
    
    await models.User.findAll({
      include: [
        { model: models.Board, limit: 10 }
      ],
      limit: 10
    });
    
    const duration = Date.now() - start;
    logInfo(`  复杂查询耗时: ${duration}ms`);
    
    if (duration > 1000) {
      logWarning(`  查询较慢 (${duration}ms)，建议检查索引`);
      testResults.warnings++;
    }
  });
}

/**
 * 7. 数据一致性检查
 */
async function checkDataConsistency() {
  logSection('7. 数据一致性检查');

  await runTest('用户积分一致性', async () => {
    const [results] = await sequelize.query(`
      SELECT 
        u.id,
        u.email,
        u.credits as user_credits,
        COALESCE(SUM(ct.amount), 0) as transaction_sum
      FROM users u
      LEFT JOIN credit_transactions ct ON u.id = ct.user_id
      GROUP BY u.id, u.email, u.credits
      HAVING u.credits != COALESCE(SUM(ct.amount), 0)
      LIMIT 5
    `);
    
    if (results.length > 0) {
      logWarning(`  发现 ${results.length} 个用户的积分不一致`);
      testResults.warnings++;
    } else {
      logInfo('  用户积分一致');
    }
  });

  await runTest('推荐关系一致性', async () => {
    const [orphanReferrals] = await sequelize.query(`
      SELECT COUNT(*) as count
      FROM referrals r
      LEFT JOIN users u1 ON r.referrer_id = u1.id
      LEFT JOIN users u2 ON r.referred_id = u2.id
      WHERE u1.id IS NULL OR u2.id IS NULL
    `);
    
    if (orphanReferrals[0].count > 0) {
      throw new Error(`发现 ${orphanReferrals[0].count} 个无效的推荐关系`);
    }
  });
}

/**
 * 8. 环境配置检查
 */
async function checkEnvironment() {
  logSection('8. 环境配置检查');

  await runTest('环境变量检查', async () => {
    const requiredEnvVars = [
      'DATABASE_URL',
      'JWT_SECRET',
      'PORT'
    ];
    
    const missing = requiredEnvVars.filter(v => !process.env[v]);
    if (missing.length > 0) {
      throw new Error(`缺少环境变量: ${missing.join(', ')}`);
    }
    
    logInfo('  所有必需的环境变量都已设置');
  });

  await runTest('数据库连接池配置', async () => {
    const pool = sequelize.connectionManager.pool;
    logInfo(`  最大连接数: ${pool.max}`);
    logInfo(`  最小连接数: ${pool.min}`);
    logInfo(`  空闲超时: ${pool.idle}ms`);
    
    if (pool.max < 5) {
      logWarning('  连接池较小，可能影响并发性能');
      testResults.warnings++;
    }
  });
}

/**
 * 主函数
 */
async function main() {
  console.log('\n');
  log('╔════════════════════════════════════════════════════════════╗', 'cyan');
  log('║     PostgreSQL 迁移健康检查                                ║', 'cyan');
  log('║     Migration Health Check                                 ║', 'cyan');
  log('╚════════════════════════════════════════════════════════════╝', 'cyan');
  
  const startTime = Date.now();
  
  try {
    await checkDatabaseConnection();
    await checkTableStructure();
    await checkDataIntegrity();
    await checkDataTypes();
    await checkBusinessLogic();
    await checkPerformance();
    await checkDataConsistency();
    await checkEnvironment();
    
  } catch (error) {
    logError(`严重错误: ${error.message}`);
    console.error(error);
  } finally {
    await sequelize.close();
  }
  
  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  
  logSection('测试结果汇总');
  console.log(`总测试数: ${testResults.total}`);
  logSuccess(`通过: ${testResults.passed}`);
  if (testResults.failed > 0) {
    logError(`失败: ${testResults.failed}`);
  }
  if (testResults.warnings > 0) {
    logWarning(`警告: ${testResults.warnings}`);
  }
  console.log(`耗时: ${duration}秒\n`);
  
  if (testResults.errors.length > 0) {
    logSection('错误详情');
    testResults.errors.forEach((err, index) => {
      console.log(`${index + 1}. ${err.name}`);
      logError(`   ${err.error}`);
    });
    console.log('');
  }
  
  if (testResults.failed === 0) {
    if (testResults.warnings === 0) {
      logSuccess('🎉 所有检查通过！迁移完全成功！');
    } else {
      logWarning(`⚠️  检查通过，但有 ${testResults.warnings} 个警告需要注意`);
    }
    process.exit(0);
  } else {
    logError(`❌ 发现 ${testResults.failed} 个严重问题，需要立即修复！`);
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error('健康检查执行失败:', error);
    process.exit(1);
  });
}

module.exports = { main };
