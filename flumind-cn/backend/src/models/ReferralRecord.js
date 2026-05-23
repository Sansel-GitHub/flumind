/**
 * 邀请记录模型
 * 记录用户之间的邀请关系和奖励状态
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const ReferralRecord = sequelize.define('ReferralRecord', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      comment: '邀请记录唯一标识'
    },
    inviterId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'inviter_id',
      comment: '邀请人用户ID'
    },
    inviteeId: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true, // 每个被邀请人只能有一条记录
      field: 'invitee_id',
      comment: '被邀请人用户ID'
    },
    referralCode: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: 'referral_code',
      comment: '使用的邀请码'
    },
    inviteCodeId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'invite_code_id',
      comment: '邀请码ID（关联InviteCode表）'
    },
    rewardGranted: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'reward_granted',
      comment: '奖励是否已发放'
    },
    rewardGrantedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'reward_granted_at',
      comment: '奖励发放时间'
    },
    rewardDays: {
      type: DataTypes.INTEGER,
      defaultValue: 30,
      field: 'reward_days',
      comment: '发放的奖励天数'
    },
    registrationIp: {
      type: DataTypes.STRING(45),
      allowNull: true,
      field: 'registration_ip',
      comment: '注册IP地址（支持IPv6）'
    },
    registrationDevice: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'registration_device',
      comment: '注册设备信息（User-Agent）'
    },
    isValid: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: 'is_valid',
      comment: '是否有效（用于标记可疑记录）'
    },
    invalidReason: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'invalid_reason',
      comment: '无效原因'
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
      comment: '创建时间'
    },
    updatedAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'updated_at',
      comment: '更新时间'
    }
  }, {
    tableName: 'referral_records',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['inviter_id'] },
      { fields: ['invitee_id'], unique: true },
      { fields: ['referral_code'] },
      { fields: ['invite_code_id'] },
      { fields: ['created_at'] },
      { fields: ['is_valid'] }
    ]
  });

  // 定义关联关系
  ReferralRecord.associate = function(models) {
    // 邀请人
    ReferralRecord.belongsTo(models.User, {
      foreignKey: 'inviterId',
      as: 'inviter',
      onDelete: 'CASCADE'
    });

    // 被邀请人
    ReferralRecord.belongsTo(models.User, {
      foreignKey: 'inviteeId',
      as: 'invitee',
      onDelete: 'CASCADE'
    });

    // 邀请码
    ReferralRecord.belongsTo(models.InviteCode, {
      foreignKey: 'inviteCodeId',
      as: 'inviteCode',
      onDelete: 'CASCADE'
    });
  };

  return ReferralRecord;
};
