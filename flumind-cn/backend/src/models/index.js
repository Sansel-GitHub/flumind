/**
 * 模型索引文件
 * 初始化所有 Sequelize 模型并建立关联关系
 */

const { sequelize } = require('../config/database');

// 导入所有模型
const UserModel = require('./User');
const BoardModel = require('./Board');
const ShareTokenModel = require('./ShareToken');
const PaymentModel = require('./Payment');
const InviteCodeModel = require('./InviteCode');
const FeedbackModel = require('./Feedback');
const ReferralRecordModel = require('./ReferralRecord');
const AIGenerationLogModel = require('./AIGenerationLog');
const AIPromptConfig = require('./AIPromptConfig');
const AIExpansionLogModel = require('./AIExpansionLog');
const ReferralModel = require('./Referral');
const InvitationCodeModel = require('./InvitationCode');
const InvitationCodeUsageModel = require('./InvitationCodeUsage');
const CreditTransactionModel = require('./CreditTransaction');
const UserSettingsModel = require('./UserSettings');
const AIExecutionHistoryModel = require('./AIExecutionHistory');
const ContextMemoryModel = require('./ContextMemory');
const PromptAssetModel = require('./PromptAsset');
const UserAssetModel = require('./UserAsset');

// 初始化模型
const User = UserModel(sequelize);
const Board = BoardModel(sequelize);
const ShareToken = ShareTokenModel(sequelize);
const Payment = PaymentModel(sequelize);
const InviteCode = InviteCodeModel(sequelize);
const Feedback = FeedbackModel(sequelize);
const ReferralRecord = ReferralRecordModel(sequelize);
const AIGenerationLog = AIGenerationLogModel(sequelize);
const AIExpansionLog = AIExpansionLogModel(sequelize);
const Referral = ReferralModel(sequelize);
const InvitationCode = InvitationCodeModel(sequelize);
const InvitationCodeUsage = InvitationCodeUsageModel(sequelize);
const CreditTransaction = CreditTransactionModel(sequelize);
const UserSettings = UserSettingsModel(sequelize);
const AIExecutionHistory = AIExecutionHistoryModel(sequelize);
const ContextMemory = ContextMemoryModel(sequelize);
const PromptAsset = PromptAssetModel(sequelize);
const UserAsset = UserAssetModel(sequelize);

// 存储所有模型的对象
const models = {
  User,
  Board,
  ShareToken,
  Payment,
  InviteCode,
  Feedback,
  ReferralRecord,
  AIGenerationLog,
  AIExpansionLog,
  AIPromptConfig,
  Referral,
  InvitationCode,
  InvitationCodeUsage,
  CreditTransaction,
  UserSettings,
  AIExecutionHistory,
  ContextMemory,
  PromptAsset,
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

/**
 * 初始化数据库
 * @param {boolean} force - 是否强制重建表
 */
async function initializeDatabase(force = false) {
  try {
    // 测试数据库连接
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功');

    // 同步模型到数据库
    await sequelize.sync({ force });
    console.log(`✅ 数据库模型同步完成 ${force ? '(强制重建)' : ''}`);

    return true;
  } catch (error) {
    console.error('❌ 数据库初始化失败:', error);
    throw error;
  }
}

/**
 * 关闭数据库连接
 */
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
