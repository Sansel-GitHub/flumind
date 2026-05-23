/**
 * 用户模型
 * 存储用户账户信息、会员状态等
 */

const { DataTypes } = require('sequelize');
const bcrypt = require('bcryptjs');

module.exports = (sequelize) => {
  const User = sequelize.define('User', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      comment: '用户唯一标识'
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: {
        name: 'users_email_unique',
        msg: '该邮箱已被注册'
      },
      validate: {
        isEmail: {
          msg: '请输入有效的邮箱地址'
        },
        len: {
          args: [5, 255],
          msg: '邮箱长度必须在 5-255 个字符之间'
        }
      },
      comment: '用户邮箱地址'
    },
    passwordHash: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: 'password_hash',
      comment: '加密后的密码哈希'
    },
    password: {
      type: DataTypes.VIRTUAL,
      allowNull: true,
      comment: '虚拟字段，用于接收明文密码'
    },
    isPremium: {
      type: DataTypes.SMALLINT,  // PostgreSQL 表中是 smallint 类型
      defaultValue: 0,
      field: 'is_premium',
      comment: '是否为会员用户'
    },
    premiumExpiresAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'premium_expires_at',
      comment: '会员到期时间'
    },
    // 权限系统优化新增字段
    referralCode: {
      type: DataTypes.STRING(50),
      allowNull: true,
      unique: true,
      field: 'referral_code',
      comment: '用户邀请码，用于追踪邀请关系'
    },
    baseStorageQuota: {
      type: DataTypes.BIGINT,
      defaultValue: 52428800, // 50MB
      allowNull: false,
      field: 'base_storage_quota',
      comment: '基础存储配额（字节）'
    },
    bonusStorage: {
      type: DataTypes.BIGINT,
      defaultValue: 0,
      allowNull: false,
      field: 'bonus_storage',
      comment: '邀请奖励存储空间（字节）'
    },
    usedStorage: {
      type: DataTypes.BIGINT,
      defaultValue: 0,
      allowNull: false,
      field: 'used_storage',
      comment: '已使用存储空间（字节）'
    },
    isMember: {
      type: DataTypes.SMALLINT,  // PostgreSQL 表中是 smallint 类型
      defaultValue: 0,
      allowNull: false,
      field: 'is_member',
      comment: '是否为会员用户'
    },
    memberSince: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'member_since',
      comment: '成为会员的时间'
    },
    dailyCredits: {
      type: DataTypes.INTEGER,
      defaultValue: 100,
      allowNull: false,
      field: 'daily_credits',
      comment: '当前每日积分余额'
    },
    dailyCreditsQuota: {
      type: DataTypes.INTEGER,
      defaultValue: 100,
      allowNull: false,
      field: 'daily_credits_quota',
      comment: '每日积分配额上限'
    },
    creditsLastResetDate: {
      type: DataTypes.DATEONLY,
      allowNull: true,
      field: 'credits_last_reset_date',
      comment: '积分最后重置日期'
    },
    // 向后兼容的虚拟字段
    storageUsed: {
      type: DataTypes.VIRTUAL,
      get() {
        return this.getDataValue('usedStorage');
      },
      set(value) {
        this.setDataValue('usedStorage', value);
      }
    },
    storageQuota: {
      type: DataTypes.VIRTUAL,
      get() {
        return this.getTotalStorageQuota();
      }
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
    tableName: 'users',
    underscored: true,
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ['email']
      },
      {
        unique: true,
        fields: ['referral_code']
      },
      {
        fields: ['is_member']
      }
    ],
    hooks: {
      // 创建用户前自动加密密码
      beforeCreate: async (user) => {
        if (user.password) {
          const bcrypt = require('bcryptjs');
          const saltRounds = 12;
          user.passwordHash = await bcrypt.hash(user.password, saltRounds);
          delete user.password;
        }
      },
      // 更新用户前自动加密密码
      beforeUpdate: async (user) => {
        if (user.password) {
          const bcrypt = require('bcryptjs');
          const saltRounds = 12;
          user.passwordHash = await bcrypt.hash(user.password, saltRounds);
          delete user.password;
        }
      }
    }
  });

  // 实例方法：验证密码
  User.prototype.validatePassword = async function(password) {
    try {
      return await bcrypt.compare(password, this.passwordHash);
    } catch (error) {
      console.error('密码验证失败:', error);
      return false;
    }
  };

  // 实例方法：检查是否为有效会员
  User.prototype.isValidPremium = function() {
    if (!this.isPremium || this.isPremium === 0) return false;  // 兼容 smallint
    if (!this.premiumExpiresAt) return true; // 永久会员
    return new Date() < this.premiumExpiresAt;
  };

  // 实例方法：检查是否为会员（新权限系统）
  User.prototype.isMemberUser = function() {
    return this.isMember === 1 || this.isMember === true;  // 兼容 smallint 和 boolean
  };

  // 实例方法：检查积分是否足够
  User.prototype.hasEnoughCredits = function(requiredCredits) {
    // 检查是否需要重置积分（日期变更）
    const today = new Date().toISOString().split('T')[0];
    const lastReset = this.creditsLastResetDate ? 
      (typeof this.creditsLastResetDate === 'string' ? 
        this.creditsLastResetDate : 
        this.creditsLastResetDate.toISOString().split('T')[0]) : 
      null;
    
    // 如果日期不同，返回配额值（因为会被重置）
    if (lastReset !== today) {
      return this.dailyCreditsQuota >= requiredCredits;
    }
    
    // 否则检查当前余额
    return this.dailyCredits >= requiredCredits;
  };

  // 实例方法：获取总存储配额
  User.prototype.getTotalStorageQuota = function() {
    const baseQuota = parseInt(this.baseStorageQuota) || 52428800; // 50MB
    const bonusStorage = parseInt(this.bonusStorage) || 0;
    return baseQuota + bonusStorage;
  };

  // 实例方法：获取存储使用情况（更新版）
  User.prototype.getStorageStats = function() {
    const used = parseInt(this.usedStorage) || 0;
    const totalQuota = this.getTotalStorageQuota();
    const percentage = totalQuota > 0 ? Math.round((used / totalQuota) * 100) : 0;
    
    return {
      used,
      baseQuota: parseInt(this.baseStorageQuota) || 52428800,
      bonusStorage: parseInt(this.bonusStorage) || 0,
      totalQuota,
      percentage,
      remaining: Math.max(0, totalQuota - used),
      isWarning: percentage >= 80,
      isFull: used >= totalQuota
    };
  };

  // 实例方法：获取积分信息
  User.prototype.getCreditsInfo = function() {
    const today = new Date().toISOString().split('T')[0];
    const lastReset = this.creditsLastResetDate ? 
      (typeof this.creditsLastResetDate === 'string' ? 
        this.creditsLastResetDate : 
        this.creditsLastResetDate.toISOString().split('T')[0]) : 
      null;
    
    // 如果日期不同，返回配额值（因为会被重置）
    const currentCredits = lastReset !== today ? this.dailyCreditsQuota : this.dailyCredits;
    
    return {
      currentCredits,
      dailyQuota: this.dailyCreditsQuota,
      lastResetDate: this.creditsLastResetDate,
      needsReset: lastReset !== today
    };
  };

  // 实例方法：获取存储使用情况（旧版，保持向后兼容）
  User.prototype.getStorageStatsLegacy = function() {
    const used = parseInt(this.storageUsed) || 0;
    const quota = parseInt(this.storageQuota) || 52428800;
    const percentage = quota > 0 ? Math.round((used / quota) * 100) : 0;
    
    return {
      used,
      quota,
      percentage,
      remaining: Math.max(0, quota - used),
      isWarning: percentage >= 80,
      isFull: used >= quota
    };
  };

  // 实例方法：获取安全的用户信息（不包含密码）
  User.prototype.toSafeJSON = function() {
    const user = this.toJSON();
    delete user.passwordHash;
    
    // 添加计算属性
    user.totalStorageQuota = this.getTotalStorageQuota();
    user.storageStats = this.getStorageStats();
    user.creditsInfo = this.getCreditsInfo();
    
    return user;
  };

  // 类方法：加密密码
  User.hashPassword = async function(password) {
    const saltRounds = 12;
    return await bcrypt.hash(password, saltRounds);
  };

  // 类方法：根据邮箱查找用户
  User.findByEmail = async function(email) {
    return await this.findOne({
      where: { email: email.toLowerCase() }
    });
  };

  // 类方法：创建新用户
  User.createUser = async function(userData) {
    const { email, password } = userData;
    
    // 检查邮箱是否已存在
    const existingUser = await this.findByEmail(email);
    if (existingUser) {
      throw new Error('该邮箱已被注册');
    }

    // 手动加密密码
    const bcrypt = require('bcryptjs');
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // 创建用户
    return await this.create({
      email: email.toLowerCase(),
      passwordHash: passwordHash
    });
  };

  // 定义关联关系
  User.associate = function(models) {
    // 一个用户可以有多个白板
    User.hasMany(models.Board, {
      foreignKey: 'userId',
      as: 'boards',
      onDelete: 'CASCADE'
    });

    // 一个用户可以有多个支付记录
    User.hasMany(models.Payment, {
      foreignKey: 'userId',
      as: 'payments',
      onDelete: 'CASCADE'
    });
  };

  return User;
};