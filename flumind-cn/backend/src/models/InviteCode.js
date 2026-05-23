/**
 * 邀请码模型
 * 存储邀请码信息，支持一个月和一年两种类型
 */

const { DataTypes } = require('sequelize');
const crypto = require('crypto');

module.exports = (sequelize) => {
  const InviteCode = sequelize.define('InviteCode', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      comment: '邀请码唯一标识'
    },
    code: {
      type: DataTypes.STRING(20),
      allowNull: false,
      unique: true,
      comment: '邀请码（8位大写字母数字）'
    },
    type: {
      type: DataTypes.ENUM('month', 'year', 'referral'),
      allowNull: false,
      defaultValue: 'month',
      comment: '邀请码类型：month=一个月, year=一年, referral=邀请裂变'
    },
    isReferralCode: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_referral_code',
      comment: '是否为邀请裂变码'
    },
    referralRewardDays: {
      type: DataTypes.INTEGER,
      defaultValue: 30,
      field: 'referral_reward_days',
      comment: '邀请奖励天数（默认30天）'
    },
    creatorId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'creator_id',
      comment: '创建者用户ID（管理员创建时可为空）'
    },
    usedById: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'used_by_id',
      comment: '使用者用户ID'
    },
    usedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'used_at',
      comment: '使用时间'
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'expires_at',
      comment: '邀请码过期时间（未使用时的有效期）'
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: 'is_active',
      comment: '是否有效'
    },
    source: {
      type: DataTypes.ENUM('admin', 'user', 'system'),
      defaultValue: 'admin',
      comment: '来源：admin=管理员创建, user=用户生成, system=系统生成'
    },
    note: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: '备注'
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
    tableName: 'invite_codes',
    underscored: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ['code'] },
      { fields: ['creator_id'] },
      { fields: ['used_by_id'] },
      { fields: ['type'] },
      { fields: ['is_active'] }
    ]
  });

  // 生成随机邀请码
  InviteCode.generateCode = function() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 排除容易混淆的字符
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  };

  // 创建邀请码
  InviteCode.createCode = async function(options = {}) {
    const { type = 'month', creatorId = null, source = 'admin', note = null, expiresInDays = 30 } = options;
    
    let code;
    let attempts = 0;
    const maxAttempts = 10;
    
    // 确保生成唯一的邀请码
    while (attempts < maxAttempts) {
      code = this.generateCode();
      const existing = await this.findOne({ where: { code } });
      if (!existing) break;
      attempts++;
    }
    
    if (attempts >= maxAttempts) {
      throw new Error('无法生成唯一邀请码，请重试');
    }

    const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

    return await this.create({
      code,
      type,
      creatorId,
      source,
      note,
      expiresAt,
      isActive: true
    });
  };

  // 兑换邀请码
  InviteCode.redeemCode = async function(code, userId) {
    const inviteCode = await this.findOne({
      where: { code: code.toUpperCase() }
    });

    if (!inviteCode) {
      throw new Error('邀请码不存在');
    }

    if (!inviteCode.isActive) {
      throw new Error('邀请码已失效');
    }

    if (inviteCode.usedById) {
      throw new Error('邀请码已被使用');
    }

    if (inviteCode.expiresAt && new Date() > inviteCode.expiresAt) {
      throw new Error('邀请码已过期');
    }

    // 标记为已使用
    inviteCode.usedById = userId;
    inviteCode.usedAt = new Date();
    await inviteCode.save();

    return inviteCode;
  };

  // 获取会员天数
  InviteCode.prototype.getPremiumDays = function() {
    if (this.type === 'referral') {
      return this.referralRewardDays || 30;
    }
    return this.type === 'year' ? 365 : 30;
  };

  // 创建邀请裂变码
  InviteCode.createReferralCode = async function(userId) {
    // 检查用户是否已有邀请裂变码
    const existing = await this.findOne({
      where: {
        creatorId: userId,
        type: 'referral',
        isReferralCode: true,
        isActive: true
      }
    });

    if (existing) {
      return existing;
    }

    // 生成新的邀请裂变码
    let code;
    let attempts = 0;
    const maxAttempts = 10;
    
    while (attempts < maxAttempts) {
      code = this.generateCode();
      const existingCode = await this.findOne({ where: { code } });
      if (!existingCode) break;
      attempts++;
    }
    
    if (attempts >= maxAttempts) {
      throw new Error('无法生成唯一邀请码，请重试');
    }

    return await this.create({
      code,
      type: 'referral',
      creatorId: userId,
      source: 'user',
      isReferralCode: true,
      referralRewardDays: 30,
      expiresAt: null, // 邀请裂变码永不过期
      isActive: true
    });
  };

  // 定义关联关系
  InviteCode.associate = function(models) {
    // 创建者
    InviteCode.belongsTo(models.User, {
      foreignKey: 'creatorId',
      as: 'creator'
    });

    // 使用者
    InviteCode.belongsTo(models.User, {
      foreignKey: 'usedById',
      as: 'usedBy'
    });
  };

  return InviteCode;
};
