/**
 * 数据库迁移脚本: 创建 AI 提示词配置表并初始化数据
 */

const { sequelize } = require('../config/database');
const AIPromptConfig = require('../models/AIPromptConfig');
const { aiConfig } = require('../config/ai');

async function migrate() {
  try {
    console.log('开始迁移: 创建 AI 提示词配置表...');
    
    // 创建表
    await AIPromptConfig.sync({ force: false });
    console.log('✅ 表创建成功');
    
    // 检查是否已有数据
    const count = await AIPromptConfig.count();
    if (count > 0) {
      console.log(`⚠️  表中已有 ${count} 条数据，跳过初始化`);
      return;
    }
    
    // 从配置文件初始化数据
    console.log('开始初始化提示词配置...');
    
    const scenarios = Object.keys(aiConfig.scenarios);
    
    for (const scenario of scenarios) {
      const config = aiConfig.scenarios[scenario];
      
      // 提取框架维度
      const dimensions = extractDimensions(config.systemPrompt);
      
      await AIPromptConfig.create({
        scenario,
        scenarioName: config.name,
        systemPrompt: config.systemPrompt,
        frameworkDimensions: dimensions,
        parameters: {
          nodeCount: { min: 5, max: 15 },
          maxLevel: 3,
          temperature: 0.7
        },
        isActive: 1,  // PostgreSQL 表中是 smallint 类型，使用 1 而不是 true
        version: 1
      });
      
      console.log(`✅ 初始化场景: ${config.name}`);
    }
    
    console.log('✅ 迁移完成');
    
  } catch (error) {
    console.error('❌ 迁移失败:', error);
    throw error;
  } finally {
    await sequelize.close();
  }
}

/**
 * 从提示词中提取框架维度
 */
function extractDimensions(prompt) {
  const match = prompt.match(/框架[:：]([^\n]+)/);
  if (match) {
    return match[1].split(/[、,，]/).map(d => d.trim()).filter(d => d);
  }
  return [];
}

// 执行迁移
if (require.main === module) {
  migrate()
    .then(() => {
      console.log('迁移脚本执行完成');
      process.exit(0);
    })
    .catch(error => {
      console.error('迁移脚本执行失败:', error);
      process.exit(1);
    });
}

module.exports = migrate;
