/**
 * 分享令牌模型
 * 存储白板分享链接的令牌信息
 */

const { DataTypes } = require('sequelize');
const crypto = require('crypto');

module.exports = (sequelize) => {
  const ShareToken = sequelize.define('ShareToken', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      comment: '分享令牌唯一标识'
    },
    boardId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'board_id',
      references: {
        model: 'boards',
        key: 'id'
      },
      onDelete: 'CASCADE',
      comment: '关联的白板ID'
    },
    token: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: {
        name: 'share_tokens_token_unique',
        msg: '分享令牌已存在'
      },
      validate: {
        len: {
          args: [32, 255],
          msg: '分享令牌长度必须在 32-255 个字符之间'
        }
      },
      comment: '分享令牌字符串'
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
      comment: '创建时间'
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'expires_at',
      comment: '过期时间（null表示永不过期）'
    }
  }, {
    tableName: 'share_tokens',
    underscored: true,
    timestamps: false, // 手动管理时间戳
    indexes: [
      {
        unique: true,
        fields: ['token']
      },
      {
        fields: ['board_id']
      },
      {
        fields: ['expires_at']
      }
    ],
    hooks: {
      // 创建前自动生成令牌
      beforeCreate: (shareToken) => {
        if (!shareToken.token) {
          shareToken.token = ShareToken.generateToken();
        }
      }
    }
  });

  // 实例方法：检查令牌是否过期
  ShareToken.prototype.isExpired = function() {
    if (!this.expiresAt) return false; // 永不过期
    return new Date() > this.expiresAt;
  };

  // 实例方法：检查令牌是否有效
  ShareToken.prototype.isValid = function() {
    return !this.isExpired();
  };

  // 实例方法：延长过期时间
  ShareToken.prototype.extendExpiry = async function(days = 30) {
    const newExpiryDate = new Date();
    newExpiryDate.setDate(newExpiryDate.getDate() + days);
    
    this.expiresAt = newExpiryDate;
    return await this.save();
  };

  // 类方法：生成随机令牌
  ShareToken.generateToken = function(length = 32) {
    return crypto.randomBytes(length).toString('hex');
  };

  // 类方法：为白板创建分享令牌
  ShareToken.createForBoard = async function(boardId, options = {}) {
    const { expiresInDays = null } = options;
    
    // 检查是否已存在有效的分享令牌
    const existingToken = await this.findOne({
      where: { boardId },
      order: [['createdAt', 'DESC']]
    });

    if (existingToken && existingToken.isValid()) {
      return existingToken; // 返回现有的有效令牌
    }

    // 计算过期时间
    let expiresAt = null;
    if (expiresInDays) {
      expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + expiresInDays);
    }

    // 生成唯一的分享令牌
    const token = this.generateToken();

    // 创建新的分享令牌
    return await this.create({
      boardId,
      token,
      expiresAt
    });
  };

  // 类方法：根据令牌查找白板
  ShareToken.findBoardByToken = async function(token) {
    const shareToken = await this.findOne({
      where: { token },
      include: [{
        model: sequelize.models.Board,
        as: 'board',
        include: [{
          model: sequelize.models.User,
          as: 'user',
          attributes: ['id', 'email'] // 只返回基本用户信息
        }]
      }]
    });

    if (!shareToken) {
      throw new Error('分享链接不存在');
    }

    if (shareToken.isExpired()) {
      throw new Error('分享链接已过期');
    }

    return shareToken.board;
  };

  // 类方法：撤销白板的所有分享令牌
  ShareToken.revokeForBoard = async function(boardId) {
    return await this.destroy({
      where: { boardId }
    });
  };

  // 类方法：清理过期的令牌
  ShareToken.cleanupExpired = async function() {
    const deletedCount = await this.destroy({
      where: {
        expiresAt: {
          [sequelize.Sequelize.Op.lt]: new Date()
        }
      }
    });

    console.log(`清理了 ${deletedCount} 个过期的分享令牌`);
    return deletedCount;
  };

  // 类方法：获取白板的有效分享令牌
  ShareToken.getValidTokenForBoard = async function(boardId) {
    return await this.findOne({
      where: { boardId },
      order: [['createdAt', 'DESC']]
    });
  };

  // 定义关联关系
  ShareToken.associate = function(models) {
    // 分享令牌属于某个白板
    ShareToken.belongsTo(models.Board, {
      foreignKey: 'boardId',
      as: 'board'
    });
  };

  return ShareToken;
};