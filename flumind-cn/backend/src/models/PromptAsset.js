/**
 * 提示词资产模型
 * 存储用户从白板卡片保存的提示词资产
 */
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const PromptAsset = sequelize.define('PromptAsset', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      comment: '资产唯一标识'
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
      references: { model: 'users', key: 'id' },
      onDelete: 'CASCADE',
      comment: '所属用户ID'
    },
    shortName: {
      type: DataTypes.STRING(100),
      allowNull: false,
      field: 'short_name',
      comment: '资产简称'
    },
    tags: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
      comment: '标签数组'
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: '提示词文本内容'
    },
    image: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: '封面图 CDN URL'
    },
    imageUrls: {
      type: DataTypes.JSONB,
      allowNull: true,
      field: 'image_urls',
      comment: '图片 URL 数组'
    },
    aiConfig: {
      type: DataTypes.JSONB,
      allowNull: true,
      field: 'ai_config',
      comment: 'AI 配置快照'
    },
    sourceBoardId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'source_board_id',
      comment: '来源白板 ID（追溯用）'
    },
    sourceCardId: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: 'source_card_id',
      comment: '来源卡片 ID（追溯用）'
    },
    cardType: {
      type: DataTypes.STRING(50),
      allowNull: true,
      defaultValue: 'text',
      field: 'card_type',
      comment: '卡片类型：text, image, ai-prompt, ai-result, ai-workflow'
    }
  }, {
    tableName: 'prompt_assets',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['user_id'] },
      { fields: ['created_at'] },
      { fields: ['tags'], using: 'GIN' }
    ]
  });

  PromptAsset.associate = (models) => {
    PromptAsset.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user'
    });
  };

  return PromptAsset;
};
