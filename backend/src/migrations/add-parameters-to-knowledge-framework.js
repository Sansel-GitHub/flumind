/**
 * 为"快速掌握知识框架"场景添加参数配置
 * 
 * 添加的参数:
 * - minNodes: 最少节点数
 * - maxNodes: 最多节点数
 * - minModules: 最少模块数
 * - maxModules: 最多模块数
 * - conceptsPerModule: 每个模块的概念数
 * - pointsPerConcept: 每个概念的要点数
 * - textStyle: 文本风格 (mixed/phrase/sentence)
 * - minTextLength: 最短文本长度
 * - maxTextLength: 最长文本长度
 * - includeExamples: 是否包含示例
 * - practicalFocus: 是否注重实践性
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

// 参数配置
const parameters = {
  minNodes: 40,           // 最少节点数：确保内容足够详细
  maxNodes: 80,           // 最多节点数：避免信息过载
  minModules: 4,          // 最少模块数：保证框架完整性
  maxModules: 6,          // 最多模块数：保持结构清晰
  conceptsPerModule: 3,   // 每个模块的概念数：平衡广度和深度
  pointsPerConcept: 3,    // 每个概念的要点数：提供足够细节
  textStyle: 'mixed',     // 文本风格：mixed(词组+句子), phrase(仅词组), sentence(仅句子)
  minTextLength: 8,       // 最短文本长度（字符）
  maxTextLength: 35,      // 最长文本长度（字符）
  includeExamples: true,  // 是否包含示例说明
  practicalFocus: true    // 是否注重实践性
};

async function migrate() {
  console.log('开始为"快速掌握知识框架"场景添加参数配置...\n');
  
  try {
    // 测试数据库连接
    await sequelize.authenticate();
    console.log('✓ 数据库连接成功\n');
    
    // 更新参数配置
    console.log('添加参数配置...');
    const [result] = await sequelize.query(`
      UPDATE ai_prompt_configs 
      SET 
        parameters = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE scenario = 'knowledgeFramework'
    `, {
      replacements: [JSON.stringify(parameters)]
    });
    
    console.log(`✓ 更新了 ${result} 条记录\n`);
    
    // 查看更新后的数据
    console.log('更新后的配置:');
    const [configs] = await sequelize.query(`
      SELECT 
        id, 
        scenario, 
        parameters,
        updated_at 
      FROM ai_prompt_configs 
      WHERE scenario = 'knowledgeFramework'
    `);
    
    if (configs.length > 0) {
      console.log('\n场景:', configs[0].scenario);
      console.log('参数配置:');
      const params = JSON.parse(configs[0].parameters);
      Object.entries(params).forEach(([key, value]) => {
        console.log(`  ${key}: ${value}`);
      });
      console.log('更新时间:', configs[0].updated_at);
    }
    
    console.log('\n✅ 参数配置添加完成！');
    console.log('\n💡 提示: 这些参数可以在管理后台进行调整');
    console.log('   - 控制生成的节点数量范围');
    console.log('   - 调整文本风格（词组/句子/混合）');
    console.log('   - 设置文本长度限制');
    console.log('   - 开启/关闭示例和实践性内容');
    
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
