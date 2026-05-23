/**
 * 数据库迁移脚本: 为现有场景添加积分消耗配置
 * 
 * 功能：
 * 1. 为所有现有场景的 parameters 字段添加 creditsCost 配置
 * 2. 设置默认积分消耗为 10
 */

const { sequelize } = require('../config/database');
const AIPromptConfig = require('../models/AIPromptConfig');

// 默认积分消耗配置
const DEFAULT_CREDITS_COSTS = {
  'node-expansion': 10,           // AI 节点追问
  'general': 10,                  // 通用生成
  'breakdown': 10,                // 拆解分析
  'knowledge-framework': 15,      // 知识框架（更复杂，消耗更多）
  'shanxi-step-1': 10,           // 善犀 8 步法 - 各步骤
  'shanxi-step-2': 10,
  'shanxi-step-3': 10,
  'shanxi-step-4': 10,
  'shanxi-step-5': 10,
  'shanxi-step-6': 10,
  'shanxi-step-7': 15,           // 利他验证（更复杂）
  'shanxi-step-8': 10
};

async function migrate() {
  try {
    console.log('开始迁移: 为现有场景添加积分消耗配置...');
    
    // 获取所有场景配置
    const configs = await AIPromptConfig.findAll();
    
    if (configs.length === 0) {
      console.log('⚠️  没有找到场景配置，跳过迁移');
      return;
    }
    
    let updatedCount = 0;
    let skippedCount = 0;
    
    for (const config of configs) {
      // 检查是否已有 creditsCost 配置
      if (config.parameters && config.parameters.creditsCost !== undefined) {
        console.log(`⏭️  场景 ${config.scenario} 已有积分消耗配置，跳过`);
        skippedCount++;
        continue;
      }
      
      // 获取默认积分消耗（如果没有预设，使用 10）
      const creditsCost = DEFAULT_CREDITS_COSTS[config.scenario] || 10;
      
      // 更新 parameters
      const parameters = config.parameters || {};
      parameters.creditsCost = creditsCost;
      
      await config.update({ parameters });
      
      console.log(`✅ 场景 ${config.scenario} (${config.scenarioName}) 积分消耗已设置为 ${creditsCost}`);
      updatedCount++;
    }
    
    console.log('\n迁移完成:');
    console.log(`  - 更新: ${updatedCount} 个场景`);
    console.log(`  - 跳过: ${skippedCount} 个场景`);
    console.log(`  - 总计: ${configs.length} 个场景`);
    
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
    .then(() => {
      console.log('\n✅ 迁移脚本执行完成');
      process.exit(0);
    })
    .catch(error => {
      console.error('\n❌ 迁移脚本执行失败:', error);
      process.exit(1);
    });
}

module.exports = migrate;
