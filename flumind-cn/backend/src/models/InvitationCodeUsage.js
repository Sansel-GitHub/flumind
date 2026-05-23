/**
 * 邀请码使用记录模型
 * 记录会员邀请码的使用历史
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const InvitationCodeUsage = sequelize.define('InvitationCodeUsage', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
      comment: '使用记录唯一标识'
    },
    code: {
      type: DataTypes.STRING(50),
      allowNull: false,
      comment: '使用的邀请码'
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
      comment: '使用者用户ID'
    },
    usedAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
      field: 'used_at',
      comment: '使用时间'
    }
  }, {
    tableName: 'invitation_code_usage',
    underscored: true,
    timestamps: false,
    indexes: [
      {
        fields: ['code']
      },
      {
        fields: ['user_id']
      }
    ]
  });

  // 定义关联关系
  InvitationCodeUsage.associate = function(models) {
    // 使用者
    InvitationCodeUsage.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user',
      onDelete: 'CASCADE'
    });
  };

  return InvitationCodeUsage;
};
