/**
 * 同步代码配置文件中的提示词到数据库
 */

const { sequelize } = require('../config/database');
const AIPromptConfig = require('../models/AIPromptConfig');
const { aiConfig } = require('../config/ai');

async function syncPrompts() {
  try {
    console.log('开始同步提示词配置到数据库...\n');
    
    // 遍历代码配置中的所有场景
    for (const [scenario, config] of Object.entries(aiConfig.scenarios)) {
      console.log(`处理场景: ${scenario} (${config.name})`);
      
      // 查找数据库中的配置
      let dbConfig = await AIPromptConfig.findOne({ where: { scenario } });
      
      if (dbConfig) {
        // 更新现有配置
        await dbConfig.update({
          scenarioName: config.name,
          systemPrompt: config.systemPrompt,
          parameters: config.parameters || {},
          version: dbConfig.version + 1
        });
        console.log(`✅ 更新成功 (版本 ${dbConfig.version})`);
        console.log(`   提示词长度: ${config.systemPrompt.length} 字符`);
      } else {
        // 创建新配置
        dbConfig = await AIPromptConfig.create({
          scenario,
          scenarioName: config.name,
          systemPrompt: config.systemPrompt,
          frameworkDimensions: [],
          parameters: config.parameters || {},
          isActive: true,
          version: 1
        });
        console.log(`✅ 创建成功 (版本 1)`);
        console.log(`   提示词长度: ${config.systemPrompt.length} 字符`);
      }
      
      console.log('');
    }
    
    // 显示最终结果
    console.log('同步完成！当前数据库中的场景:\n');
    const allConfigs = await AIPromptConfig.findAll({
      where: { isActive: true },
      order: [['scenario', 'ASC']]
    });
    
    allConfigs.forEach(config => {
      console.log(`- ${config.scenario}: ${config.scenarioName}`);
      console.log(`  版本: ${config.version}, 提示词长度: ${config.systemPrompt.length} 字符`);
      console.log(`  参数: ${JSON.stringify(config.parameters)}`);
      console.log('');
    });
    
  } catch (error) {
    console.error('❌ 同步失败:', error);
    throw error;
  } finally {
    await sequelize.close();
  }
}

// 执行同步
if (require.main === module) {
  syncPrompts()
    .then(() => {
      console.log('✅ 同步脚本执行完成');
      process.exit(0);
    })
    .catch(error => {
      console.error('❌ 同步脚本执行失败:', error);
      process.exit(1);
    });
}

module.exports = syncPrompts;
