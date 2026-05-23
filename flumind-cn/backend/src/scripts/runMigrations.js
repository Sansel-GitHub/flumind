/**
 * 数据库迁移脚本运行器
 * 用于执行数据库迁移，支持向前和向后迁移
 */

const path = require('path');
const fs = require('fs');
const { sequelize } = require('../models');

/**
 * 获取所有迁移文件
 */
function getMigrationFiles() {
  const migrationsDir = path.join(__dirname, '../migrations');
  
  if (!fs.existsSync(migrationsDir)) {
    console.log('迁移目录不存在:', migrationsDir);
    return [];
  }

  const files = fs.readdirSync(migrationsDir)
    .filter(file => file.endsWith('.js'))
    .sort(); // 按文件名排序，确保按顺序执行

  return files.map(file => ({
    name: file,
    path: path.join(migrationsDir, file)
  }));
}

/**
 * 创建迁移记录表
 */
async function createMigrationTable() {
  try {
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS migration_history (
        id SERIAL PRIMARY KEY,
        migration_name VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        status VARCHAR(20) DEFAULT 'completed'
      );
    `);
    console.log('✅ 迁移记录表已准备就绪');
  } catch (error) {
    console.error('❌ 创建迁移记录表失败:', error.message);
    throw error;
  }
}

/**
 * 获取已执行的迁移
 */
async function getExecutedMigrations() {
  try {
    const [results] = await sequelize.query(
      'SELECT migration_name FROM migration_history WHERE status = \'completed\' ORDER BY executed_at;'
    );
    return results.map(row => row.migration_name);
  } catch (error) {
    console.warn('获取已执行迁移失败，可能是首次运行:', error.message);
    return [];
  }
}

/**
 * 记录迁移执行
 */
async function recordMigration(migrationName, status = 'completed') {
  try {
    await sequelize.query(
      'INSERT INTO migration_history (migration_name, status) VALUES (?, ?) ON CONFLICT (migration_name) DO UPDATE SET status = ?, executed_at = CURRENT_TIMESTAMP;',
      {
        replacements: [migrationName, status, status]
      }
    );
  } catch (error) {
    console.error('记录迁移执行失败:', error.message);
  }
}

/**
 * 执行单个迁移
 */
async function executeMigration(migration, direction = 'up') {
  console.log(`\n📦 执行迁移: ${migration.name} (${direction})`);
  
  try {
    const migrationModule = require(migration.path);
    
    if (typeof migrationModule[direction] !== 'function') {
      throw new Error(`迁移文件 ${migration.name} 缺少 ${direction} 方法`);
    }

    // 执行迁移
    await migrationModule[direction](sequelize.getQueryInterface(), sequelize);
    
    // 记录执行状态
    if (direction === 'up') {
      await recordMigration(migration.name, 'completed');
      console.log(`✅ 迁移 ${migration.name} 执行成功`);
    } else {
      await sequelize.query(
        'DELETE FROM migration_history WHERE migration_name = ?;',
        { replacements: [migration.name] }
      );
      console.log(`✅ 迁移 ${migration.name} 回滚成功`);
    }

  } catch (error) {
    console.error(`❌ 迁移 ${migration.name} 执行失败:`, error.message);
    
    // 记录失败状态
    if (direction === 'up') {
      await recordMigration(migration.name, 'failed');
    }
    
    throw error;
  }
}

/**
 * 向前迁移（应用迁移）
 */
async function migrateUp(targetMigration = null) {
  console.log('🚀 开始向前迁移...');
  
  try {
    await createMigrationTable();
    
    const allMigrations = getMigrationFiles();
    const executedMigrations = await getExecutedMigrations();
    
    // 筛选出需要执行的迁移
    let pendingMigrations = allMigrations.filter(
      migration => !executedMigrations.includes(migration.name)
    );

    // 如果指定了目标迁移，只执行到该迁移
    if (targetMigration) {
      const targetIndex = pendingMigrations.findIndex(m => m.name === targetMigration);
      if (targetIndex === -1) {
        console.log(`⚠️  迁移 ${targetMigration} 不存在或已执行`);
        return;
      }
      pendingMigrations = pendingMigrations.slice(0, targetIndex + 1);
    }

    if (pendingMigrations.length === 0) {
      console.log('✅ 所有迁移都已执行，无需操作');
      return;
    }

    console.log(`📋 待执行迁移 (${pendingMigrations.length} 个):`);
    pendingMigrations.forEach(migration => {
      console.log(`   - ${migration.name}`);
    });

    // 逐个执行迁移
    for (const migration of pendingMigrations) {
      await executeMigration(migration, 'up');
    }

    console.log(`\n🎉 向前迁移完成！共执行 ${pendingMigrations.length} 个迁移`);

  } catch (error) {
    console.error('\n💥 向前迁移失败:', error.message);
    process.exit(1);
  }
}

/**
 * 向后迁移（回滚迁移）
 */
async function migrateDown(targetMigration = null) {
  console.log('🔄 开始向后迁移（回滚）...');
  
  try {
    await createMigrationTable();
    
    const allMigrations = getMigrationFiles();
    const executedMigrations = await getExecutedMigrations();
    
    if (executedMigrations.length === 0) {
      console.log('✅ 没有已执行的迁移，无需回滚');
      return;
    }

    // 按执行顺序倒序排列（最新的先回滚）
    let migrationsToRollback = allMigrations
      .filter(migration => executedMigrations.includes(migration.name))
      .reverse();

    // 如果指定了目标迁移，回滚到该迁移之后
    if (targetMigration) {
      const targetIndex = migrationsToRollback.findIndex(m => m.name === targetMigration);
      if (targetIndex === -1) {
        console.log(`⚠️  迁移 ${targetMigration} 不存在或未执行`);
        return;
      }
      migrationsToRollback = migrationsToRollback.slice(0, targetIndex + 1);
    } else {
      // 如果没有指定目标，只回滚最后一个迁移
      migrationsToRollback = migrationsToRollback.slice(0, 1);
    }

    console.log(`📋 待回滚迁移 (${migrationsToRollback.length} 个):`);
    migrationsToRollback.forEach(migration => {
      console.log(`   - ${migration.name}`);
    });

    // 逐个回滚迁移
    for (const migration of migrationsToRollback) {
      await executeMigration(migration, 'down');
    }

    console.log(`\n🎉 向后迁移完成！共回滚 ${migrationsToRollback.length} 个迁移`);

  } catch (error) {
    console.error('\n💥 向后迁移失败:', error.message);
    process.exit(1);
  }
}

/**
 * 显示迁移状态
 */
async function showStatus() {
  console.log('📊 迁移状态:');
  
  try {
    await createMigrationTable();
    
    const allMigrations = getMigrationFiles();
    const executedMigrations = await getExecutedMigrations();
    
    console.log(`\n总迁移数: ${allMigrations.length}`);
    console.log(`已执行: ${executedMigrations.length}`);
    console.log(`待执行: ${allMigrations.length - executedMigrations.length}`);
    
    console.log('\n详细状态:');
    allMigrations.forEach(migration => {
      const status = executedMigrations.includes(migration.name) ? '✅ 已执行' : '⏳ 待执行';
      console.log(`   ${status} ${migration.name}`);
    });

  } catch (error) {
    console.error('获取迁移状态失败:', error.message);
  }
}

/**
 * 主函数
 */
async function main() {
  const args = process.argv.slice(2);
  const command = args[0];
  const target = args[1];

  console.log('🗄️  数据库迁移工具');
  console.log('='.repeat(50));

  try {
    // 测试数据库连接
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功');

    switch (command) {
      case 'up':
        await migrateUp(target);
        break;
      
      case 'down':
        await migrateDown(target);
        break;
      
      case 'status':
        await showStatus();
        break;
      
      default:
        console.log('\n📖 使用方法:');
        console.log('   node src/scripts/runMigrations.js up [migration]     # 向前迁移');
        console.log('   node src/scripts/runMigrations.js down [migration]   # 向后迁移');
        console.log('   node src/scripts/runMigrations.js status             # 查看状态');
        console.log('\n📝 示例:');
        console.log('   node src/scripts/runMigrations.js up                 # 执行所有待执行迁移');
        console.log('   node src/scripts/runMigrations.js up 001-enable-pgvector.js  # 执行到指定迁移');
        console.log('   node src/scripts/runMigrations.js down               # 回滚最后一个迁移');
        console.log('   node src/scripts/runMigrations.js status             # 查看迁移状态');
        break;
    }

  } catch (error) {
    console.error('💥 数据库连接失败:', error.message);
    console.log('\n💡 请检查:');
    console.log('   1. 数据库服务是否运行');
    console.log('   2. 数据库连接配置是否正确');
    console.log('   3. 数据库用户权限是否足够');
    process.exit(1);
  } finally {
    await sequelize.close();
  }
}

// 如果直接运行此脚本
if (require.main === module) {
  main().catch(error => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
}

module.exports = {
  migrateUp,
  migrateDown,
  showStatus
};