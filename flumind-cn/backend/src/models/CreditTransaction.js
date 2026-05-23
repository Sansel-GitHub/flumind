/**
 * 积分交易记录模型
 * 记录用户积分的消耗和充值历史
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const CreditTransaction = sequelize.define('CreditTransaction', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
      comment: '交易记录唯一标识'
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
      comment: '用户ID'
    },
    amount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      comment: '积分变动数量（正数为充值，负数为消耗）'
    },
    operation: {
      type: DataTypes.STRING(100),
      allowNull: true,
      comment: '操作类型（如：ai_canvas, ai_generate）'
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
      field: 'created_at',
      comment: '创建时间'
    }
  }, {
    tableName: 'credit_transactions',
    underscored: true,
    timestamps: false,
    indexes: [
      {
        fields: ['user_id']
      },
      {
        fields: ['created_at']
      }
    ]
  });

  // 定义关联关系
  CreditTransaction.associate = function(models) {
    // 用户
    CreditTransaction.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user',
      onDelete: 'CASCADE'
    });
  };

  return CreditTransaction;
};
