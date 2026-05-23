/**
 * 邀请关系模型
 * 记录用户之间的邀请关系
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Referral = sequelize.define('Referral', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
      comment: '邀请记录唯一标识'
    },
    referrerId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'referrer_id',
      comment: '邀请人用户ID'
    },
    refereeId: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,
      field: 'referee_id',
      comment: '被邀请人用户ID（每个用户只能被邀请一次）'
    },
    bonusGranted: {
      type: DataTypes.BIGINT,
      defaultValue: 10485760, // 10MB
      allowNull: false,
      field: 'bonus_granted',
      comment: '发放的奖励存储空间（字节）'
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
      field: 'created_at',
      comment: '创建时间'
    }
  }, {
    tableName: 'referrals',
    underscored: true,
    timestamps: false, // 只有 createdAt，没有 updatedAt
    indexes: [
      {
        fields: ['referrer_id']
      },
      {
        unique: true,
        fields: ['referee_id']
      }
    ]
  });

  // 定义关联关系
  Referral.associate = function(models) {
    // 邀请人
    Referral.belongsTo(models.User, {
      foreignKey: 'referrerId',
      as: 'referrer',
      onDelete: 'CASCADE'
    });

    // 被邀请人
    Referral.belongsTo(models.User, {
      foreignKey: 'refereeId',
      as: 'referee',
      onDelete: 'CASCADE'
    });
  };

  return Referral;
};
