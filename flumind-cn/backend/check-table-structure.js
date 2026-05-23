/**
 * 检查数据表结构
 */

const { sequelize } = require('./src/models');

async function checkTableStructure() {
  try {
    console.log('🔍 检查数据表结构...\n');

    // 检查 user_tasks 表结构
    console.log('📋 user_tasks 表结构:');
    const taskColumns = await sequelize.query(
      "PRAGMA table_info(user_tasks)",
      { type: sequelize.QueryTypes.SELECT }
    );
    console.log(taskColumns);
    console.log();

    // 检查 user_time_blocks 表结构
    console.log('⏰ user_time_blocks 表结构:');
    const blockColumns = await sequelize.query(
      "PRAGMA table_info(user_time_blocks)",
      { type: sequelize.QueryTypes.SELECT }
    );
    console.log(blockColumns);
    console.log();

    // 检查 user_templates 表结构
    console.log('📝 user_templates 表结构:');
    const templateColumns = await sequelize.query(
      "PRAGMA table_info(user_templates)",
      { type: sequelize.QueryTypes.SELECT }
    );
    console.log(templateColumns);
    console.log();

  } catch (error) {
    console.error('❌ 检查失败:', error);
  } finally {
    await sequelize.close();
  }
}

checkTableStructure();
