/**
 * 场景重命名迁移脚本
 * 
 * 变更内容:
 * 1. brandStrategy → businessAnalysis (品牌战略分析 → 商业分析)
 * 2. studyNotes → knowledgeFramework (学习笔记 → 快速掌握知识框架)
 * 3. 删除 general 场景 (通用思维导图)
 */

const path = require('path');
const { Sequelize } = require('sequelize');

// 数据库配置
const dbPath = path.join(__dirname, '../../data/flumind.sqlite');
const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: dbPath,
  logging: console.log
});

async function migrate() {
  console.log('开始场景重命名迁移...\n');
  
  try {
    // 测试数据库连接
    await sequelize.authenticate();
    console.log('✓ 数据库连接成功\n');
    
    // 1. 重命名 brandStrategy → businessAnalysis
    console.log('1. 重命名 brandStrategy → businessAnalysis...');
    const [brandStrategyResult] = await sequelize.query(`
      UPDATE ai_prompt_configs 
      SET scenario = 'businessAnalysis'
      WHERE scenario = 'brandStrategy'
    `);
    console.log(`   更新了 ${brandStrategyResult} 条记录\n`);
    
    // 2. 重命名 studyNotes → knowledgeFramework
    console.log('2. 重命名 studyNotes → knowledgeFramework...');
    const [studyNotesResult] = await sequelize.query(`
      UPDATE ai_prompt_configs 
      SET scenario = 'knowledgeFramework'
      WHERE scenario = 'studyNotes'
    `);
    console.log(`   更新了 ${studyNotesResult} 条记录\n`);
    
    // 3. 删除 general 场景
    console.log('3. 删除 general 场景...');
    const [generalResult] = await sequelize.query(`
      DELETE FROM ai_prompt_configs 
      WHERE scenario = 'general'
    `);
    console.log(`   删除了 ${generalResult} 条记录\n`);
    
    // 4. 查看迁移后的数据
    console.log('4. 迁移后的场景列表:');
    const [configs] = await sequelize.query(`
      SELECT id, scenario, updated_at 
      FROM ai_prompt_configs 
      ORDER BY scenario
    `);
    
    console.table(configs);
    
    console.log('\n✅ 场景重命名迁移完成！');
    
  } catch (error) {
    console.error('❌ 迁移失败:', error);
    throw error;
  } finally {
    await sequelize.close();
  }
}

// 执行迁移
if (require.main === module) {
  migrate()
    .then(() => process.exit(0))
    .catch(err => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = migrate;
