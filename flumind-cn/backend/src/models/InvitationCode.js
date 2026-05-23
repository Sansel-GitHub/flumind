/**
 * 会员邀请码模型
 * 管理员生成的会员邀请码
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const InvitationCode = sequelize.define('InvitationCode', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
      comment: '邀请码唯一标识'
    },
    code: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
      comment: '邀请码'
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by',
      comment: '创建者用户ID（管理员）'
    },
    maxUses: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'max_uses',
      comment: '最大使用次数（NULL 表示无限）'
    },
    usedCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
      field: 'used_count',
      comment: '已使用次数'
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'expires_at',
      comment: '过期时间（NULL 表示永不过期）'
    },
    status: {
      type: DataTypes.STRING(20),
      defaultValue: 'active',
      allowNull: false,
      comment: '状态：active-活跃, exhausted-已用完, expired-已过期'
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
      field: 'created_at',
      comment: '创建时间'
    }
  }, {
    tableName: 'invitation_codes',
    underscored: true,
    timestamps: false,
    indexes: [
      {
        unique: true,
        fields: ['code']
      },
      {
        fields: ['status']
      }
    ]
  });

  // 定义关联关系
  InvitationCode.associate = function(models) {
    // 创建者
    InvitationCode.belongsTo(models.User, {
      foreignKey: 'createdBy',
      as: 'creator',
      onDelete: 'CASCADE'
    });
  };

  return InvitationCode;
};
