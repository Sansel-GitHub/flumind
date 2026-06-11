/**
 * 用户模型（本地版）
 * 保留核心字段：ID、邮箱、存储配额；移除会员/积分/推荐字段
 */

const { DataTypes } = require('sequelize');
const bcrypt = require('bcryptjs');

module.exports = (sequelize) => {
  const User = sequelize.define('User', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: { name: 'users_email_unique', msg: '该邮箱已被注册' },
      validate: {
        isEmail: { msg: '请输入有效的邮箱地址' },
      },
    },
    passwordHash: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: 'password_hash',
    },
    password: {
      type: DataTypes.VIRTUAL,
    },
    name: {
      type: DataTypes.STRING(100),
    },
    baseStorageQuota: {
      type: DataTypes.BIGINT,
      defaultValue: 52428800, // 50MB
      allowNull: false,
      field: 'base_storage_quota',
    },
    usedStorage: {
      type: DataTypes.BIGINT,
      defaultValue: 0,
      allowNull: false,
      field: 'used_storage',
    },
  }, {
    tableName: 'users',
    underscored: true,
    timestamps: true,
    indexes: [{ unique: true, fields: ['email'] }],
    hooks: {
      beforeCreate: async (user) => {
        if (user.password) {
          user.passwordHash = await bcrypt.hash(user.password, 12);
          delete user.password;
        }
      },
      beforeUpdate: async (user) => {
        if (user.password) {
          user.passwordHash = await bcrypt.hash(user.password, 12);
          delete user.password;
        }
      },
    },
  });

  User.prototype.validatePassword = async function(password) {
    return await bcrypt.compare(password, this.passwordHash);
  };

  User.prototype.getTotalStorageQuota = function() {
    return parseInt(this.baseStorageQuota) || 52428800;
  };

  User.prototype.getStorageStats = function() {
    const used = parseInt(this.usedStorage) || 0;
    const totalQuota = this.getTotalStorageQuota();
    const percentage = totalQuota > 0 ? Math.round((used / totalQuota) * 100) : 0;
    return {
      used, totalQuota, percentage,
      remaining: Math.max(0, totalQuota - used),
      isWarning: percentage >= 80,
      isFull: used >= totalQuota,
    };
  };

  User.prototype.toSafeJSON = function() {
    const user = this.toJSON();
    delete user.passwordHash;
    user.totalStorageQuota = this.getTotalStorageQuota();
    user.storageStats = this.getStorageStats();
    return user;
  };

  User.hashPassword = async function(password) {
    return await bcrypt.hash(password, 12);
  };

  User.findByEmail = async function(email) {
    return await this.findOne({ where: { email: email.toLowerCase() } });
  };

  User.createUser = async function(userData) {
    const { email, password } = userData;
    const existing = await this.findByEmail(email);
    if (existing) throw new Error('该邮箱已被注册');
    return await this.create({
      email: email.toLowerCase(),
      passwordHash: await bcrypt.hash(password, 12),
    });
  };

  User.associate = function(models) {
    User.hasMany(models.Board, { foreignKey: 'userId', as: 'boards', onDelete: 'CASCADE' });
  };

  return User;
};