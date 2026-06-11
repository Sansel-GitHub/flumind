/**
 * 迁移脚本: 将所有 AI 提示词配置从 JSON 格式改为 Markdown 格式
 */

const { sequelize, AIPromptConfig } = require('../models');
const { aiConfig } = require('../config/ai');

async function migrateToMarkdown() {
  console.log('🚀 开始迁移 AI 提示词配置到 Markdown 格式...\n');

  try {
    // 获取所有场景
    const scenarios = Object.keys(aiConfig.scenarios);
    
    for (const scenario of scenarios) {
      const config = aiConfig.scenarios[scenario];
      
      console.log(`📝 处理场景: ${scenario} (${config.name})`);
      
      // 查找现有配置
      const existing = await AIPromptConfig.findOne({
        where: { scenario }
      });
      
      if (existing) {
        // 更新现有配置
        await existing.update({
          systemPrompt: config.systemPrompt,
          version: existing.version + 1,
          updatedBy: 'system-migration'
        });
        console.log(`  ✅ 已更新 (版本 ${existing.version} → ${existing.version + 1})`);
      } else {
        // 创建新配置
        await AIPromptConfig.create({
          scenario,
          scenarioName: config.name,
          systemPrompt: config.systemPrompt,
          frameworkDimensions: extractDimensions(config.systemPrompt),
          parameters: {
            maxTokens: 4000,
            temperature: 0.7
          },
          version: 1,
          isActive: true,
          createdBy: 'system-migration',
          updatedBy: 'system-migration'
        });
        console.log(`  ✅ 已创建 (版本 1)`);
      }
    }
    
    console.log('\n✅ 迁移完成!');
    console.log(`📊 共处理 ${scenarios.length} 个场景`);
    
  } catch (error) {
    console.error('❌ 迁移失败:', error);
    throw error;
  }
}

// 从提示词中提取框架维度
function extractDimensions(prompt) {
  const match = prompt.match(/框架维度[:：]\s*([^\n]+)/);
  if (match) {
    return match[1].split(/[、,，]/).map(d => d.trim()).filter(d => d);
  }
  return [];
}

// 如果直接运行此脚本
if (require.main === module) {
  migrateToMarkdown()
    .then(() => {
      console.log('\n🎉 迁移成功完成!');
      process.exit(0);
    })
    .catch(error => {
      console.error('\n💥 迁移失败:', error);
      process.exit(1);
    });
}

module.exports = { migrateToMarkdown };
