/**
 * AI 生成日志模型
 * 记录所有 AI 生成思维导图的请求和结果
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const AIGenerationLog = sequelize.define('AIGenerationLog', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      comment: 'AI 生成日志唯一标识'
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
      references: {
        model: 'users',
        key: 'id'
      },
      onDelete: 'CASCADE',
      comment: '用户 ID'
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
      comment: '白板 ID'
    },
    prompt: {
      type: DataTypes.TEXT,
      allowNull: false,
      validate: {
        notEmpty: {
          msg: '用户输入不能为空'
        }
      },
      comment: '用户输入的提示词'
    },
    response: {
      type: DataTypes.JSONB,
      allowNull: true,
      comment: 'AI 响应数据（JSON格式）'
    },
    nodeCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'node_count',
      comment: '生成的节点数量'
    },
    success: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否成功生成'
    },
    errorMessage: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'error_message',
      comment: '错误信息（如果失败）'
    },
    duration: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: '生成耗时（毫秒）'
    },
    aiProvider: {
      type: DataTypes.STRING(50),
      allowNull: true,
      field: 'ai_provider',
      comment: 'AI 服务提供商（zhipu/deepseek）'
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
      comment: '创建时间'
    }
  }, {
    tableName: 'ai_generation_logs',
    underscored: true,
    timestamps: false, // 只需要 createdAt
    indexes: [
      {
        fields: ['user_id']
      },
      {
        fields: ['board_id']
      },
      {
        fields: ['created_at']
      },
      {
        fields: ['success']
      },
      {
        fields: ['user_id', 'created_at']
      }
    ]
  });

  // 类方法：创建生成日志
  AIGenerationLog.createLog = async function(logData) {
    const {
      userId,
      boardId,
      prompt,
      response,
      nodeCount,
      success,
      errorMessage,
      duration,
      aiProvider
    } = logData;

    return await this.create({
      userId,
      boardId,
      prompt,
      response,
      nodeCount: nodeCount || 0,
      success: success || false,
      errorMessage,
      duration,
      aiProvider
    });
  };

  // 类方法：获取用户的生成历史
  AIGenerationLog.findByUserId = async function(userId, options = {}) {
    const defaultOptions = {
      where: { userId },
      order: [['createdAt', 'DESC']],
      limit: 50
    };

    return await this.findAll({
      ...defaultOptions,
      ...options
    });
  };

  // 类方法：获取白板的生成历史
  AIGenerationLog.findByBoardId = async function(boardId, options = {}) {
    const defaultOptions = {
      where: { boardId },
      order: [['createdAt', 'DESC']]
    };

    return await this.findAll({
      ...defaultOptions,
      ...options
    });
  };

  // 类方法：获取统计数据
  AIGenerationLog.getStats = async function(options = {}) {
    const { userId, startDate, endDate } = options;
    
    const where = {};
    if (userId) where.userId = userId;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt[sequelize.Sequelize.Op.gte] = startDate;
      if (endDate) where.createdAt[sequelize.Sequelize.Op.lte] = endDate;
    }

    const [total, successful, failed] = await Promise.all([
      this.count({ where }),
      this.count({ where: { ...where, success: true } }),
      this.count({ where: { ...where, success: false } })
    ]);

    return {
      total,
      successful,
      failed,
      successRate: total > 0 ? (successful / total * 100).toFixed(2) : 0
    };
  };

  // 定义关联关系
  AIGenerationLog.associate = function(models) {
    // 日志属于某个用户
    AIGenerationLog.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user'
    });

    // 日志属于某个白板
    AIGenerationLog.belongsTo(models.Board, {
      foreignKey: 'boardId',
      as: 'board'
    });
  };

  return AIGenerationLog;
};
