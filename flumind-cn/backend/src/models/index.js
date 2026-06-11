/**
 * 模型索引文件（本地版）
 * 初始化核心 Sequelize 模型并建立关联关系
 */

const { sequelize } = require('../config/database');

// 导入核心模型
const UserModel = require('./User');
const BoardModel = require('./Board');
const ShareTokenModel = require('./ShareToken');
const FeedbackModel = require('./Feedback');
const AIGenerationLogModel = require('./AIGenerationLog');
const AIPromptConfigModel = require('./AIPromptConfig');
// AIPromptConfig uses global sequelize.define, not factory pattern — just import directly
const AIExpansionLogModel = require('./AIExpansionLog');
const UserSettingsModel = require('./UserSettings');
const AIExecutionHistoryModel = require('./AIExecutionHistory');
const ContextMemoryModel = require('./ContextMemory');
const UserAssetModel = require('./UserAsset');

// 初始化模型
const User = UserModel(sequelize);
const Board = BoardModel(sequelize);
const ShareToken = ShareTokenModel(sequelize);
const Feedback = FeedbackModel(sequelize);
const AIGenerationLog = AIGenerationLogModel(sequelize);
const AIExpansionLog = AIExpansionLogModel(sequelize);
const AIPromptConfig = AIPromptConfigModel; // direct class, not factory
const UserSettings = UserSettingsModel(sequelize);
const AIExecutionHistory = AIExecutionHistoryModel(sequelize);
const ContextMemory = ContextMemoryModel(sequelize);
const UserAsset = UserAssetModel(sequelize);

// 存储所有模型的对象
const models = {
  User,
  Board,
  ShareToken,
  Feedback,
  AIGenerationLog,
  AIExpansionLog,
  AIPromptConfig,
  UserSettings,
  AIExecutionHistory,
  ContextMemory,
  UserAsset
};

// 建立模型关联关系
Object.keys(models).forEach(modelName => {
  if (models[modelName].associate) {
    models[modelName].associate(models);
  }
});

// 添加 sequelize 实例到 models 对象
models.sequelize = sequelize;
models.Sequelize = require('sequelize');

async function initializeDatabase(force = false) {
  try {
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功');

    await sequelize.sync({ force });
    console.log(`✅ 数据库模型同步完成 ${force ? '(强制重建)' : ''}`);

    return true;
  } catch (error) {
    console.error('❌ 数据库初始化失败:', error);
    throw error;
  }
}

async function closeDatabase() {
  try {
    await sequelize.close();
    console.log('✅ 数据库连接已关闭');
  } catch (error) {
    console.error('❌ 关闭数据库连接失败:', error);
  }
}

module.exports = {
  ...models,
  initializeDatabase,
  closeDatabase
};