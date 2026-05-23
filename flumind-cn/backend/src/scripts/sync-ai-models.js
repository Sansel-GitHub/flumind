/**
 * 同步 AI 相关模型到数据库
 * 这个脚本会自动创建或更新表结构
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const { sequelize, Board, AIGenerationLog } = require('../models');

async function syncAIModels() {
  try {
    console.log('🚀 开始同步 AI 模型到数据库...');
    
    // 测试连接
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功');
    
    // 同步 Board 模型（会添加新字段）
    console.log('📝 同步 Board 模型...');
    await Board.sync({ alter: true });
    console.log('✅ Board 模型同步完成');
    
    // 同步 AIGenerationLog 模型（会创建新表）
    console.log('📝 同步 AIGenerationLog 模型...');
    await AIGenerationLog.sync({ alter: true });
    console.log('✅ AIGenerationLog 模型同步完成');
    
    console.log('✅ 所有 AI 模型同步完成！');
    
    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error('❌ 同步失败:', error);
    await sequelize.close();
    process.exit(1);
  }
}

syncAIModels();
