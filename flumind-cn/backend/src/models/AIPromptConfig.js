/**
 * AI 提示词配置模型
 */

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const AIPromptConfig = sequelize.define('AIPromptConfig', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  scenario: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true
  },
  scenarioName: {
    type: DataTypes.STRING(100),
    allowNull: false,
    field: 'scenario_name'
  },
  systemPrompt: {
    type: DataTypes.TEXT,
    allowNull: false,
    field: 'system_prompt'
  },
  frameworkDimensions: {
    type: DataTypes.JSON,
    allowNull: false,
    field: 'framework_dimensions',
    defaultValue: []
  },
  parameters: {
    type: DataTypes.JSON,
    allowNull: false,
    defaultValue: {},
    comment: '场景参数配置，包含 creditsCost（积分消耗）等'
  },
  isActive: {
    type: DataTypes.SMALLINT,  // PostgreSQL 表中是 smallint 类型
    defaultValue: 1,
    field: 'is_active'
  },
  version: {
    type: DataTypes.INTEGER,
    defaultValue: 1
  },
  updatedBy: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'updated_by'
  }
}, {
  tableName: 'ai_prompt_configs',
  timestamps: true,
  underscored: true
});

// 静态方法
AIPromptConfig.getByScenario = async function(scenario) {
  return await this.findOne({
    where: { scenario, isActive: 1 }  // 使用 1 而不是 true
  });
};

AIPromptConfig.getAllActive = async function() {
  return await this.findAll({
    where: { isActive: 1 },  // 使用 1 而不是 true
    order: [['scenario', 'ASC']]
  });
};

/**
 * 获取场景的积分消耗
 * @param {string} scenario - 场景标识
 * @returns {Promise<number>} 积分消耗，默认 10
 */
AIPromptConfig.getCreditsCost = async function(scenario) {
  try {
    const config = await this.getByScenario(scenario);
    if (!config) {
      console.warn(`[AIPromptConfig] 场景 ${scenario} 不存在，使用默认积分消耗 10`);
      return 10;
    }
    
    // 从 parameters 中读取 creditsCost，默认 10
    const creditsCost = config.parameters?.creditsCost || 10;
    return creditsCost;
  } catch (error) {
    console.error(`[AIPromptConfig] 获取场景 ${scenario} 积分消耗失败:`, error);
    return 10; // 出错时返回默认值
  }
};

/**
 * 更新场景的积分消耗
 * @param {string} scenario - 场景标识
 * @param {number} creditsCost - 积分消耗
 * @returns {Promise<boolean>}
 */
AIPromptConfig.updateCreditsCost = async function(scenario, creditsCost) {
  try {
    const config = await this.getByScenario(scenario);
    if (!config) {
      throw new Error(`场景 ${scenario} 不存在`);
    }
    
    // 验证积分消耗值
    if (typeof creditsCost !== 'number' || creditsCost < 0) {
      throw new Error('积分消耗必须是非负数');
    }
    
    // 更新 parameters
    const parameters = config.parameters || {};
    parameters.creditsCost = creditsCost;
    
    await config.update({ parameters });
    console.log(`[AIPromptConfig] 场景 ${scenario} 积分消耗已更新为 ${creditsCost}`);
    return true;
  } catch (error) {
    console.error(`[AIPromptConfig] 更新场景 ${scenario} 积分消耗失败:`, error);
    throw error;
  }
};

module.exports = AIPromptConfig;
