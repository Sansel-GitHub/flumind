/**
 * AI 节点追问日志模型
 * 记录所有 AI 节点追问的请求和结果
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const AIExpansionLog = sequelize.define('AIExpansionLog', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      comment: 'AI 追问日志唯一标识'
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
      comment: '画板 ID'
    },
    cardId: {
      type: DataTypes.STRING(100),
      allowNull: false,
      field: 'card_id',
      validate: {
        notEmpty: {
          msg: '节点 ID 不能为空'
        }
      },
      comment: '节点 ID'
    },
    question: {
      type: DataTypes.TEXT,
      allowNull: false,
      validate: {
        notEmpty: {
          msg: '追问内容不能为空'
        },
        len: {
          args: [1, 500],
          msg: '追问内容长度必须在 1-500 字符之间'
        }
      },
      comment: '用户追问内容'
    },
    outputFormat: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: 'output_format',
      validate: {
        isIn: {
          args: [['mindmap', 'text']],
          msg: '输出格式必须是 mindmap 或 text'
        }
      },
      comment: '输出格式（mindmap/text）'
    },
    contextDepth: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'context_depth',
      validate: {
        min: {
          args: [0],
          msg: '上下文深度不能为负数'
        }
      },
      comment: '上下文深度（节点链层数）'
    },
    resultCount: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'result_count',
      validate: {
        min: {
          args: [0],
          msg: '结果数量不能为负数'
        }
      },
      comment: '生成的内容块数量'
    },
    duration: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: '耗时不能为负数'
        }
      },
      comment: '生成耗时（毫秒）'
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
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
      comment: '创建时间'
    }
  }, {
    tableName: 'ai_expansion_logs',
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

  // 类方法：创建追问日志
  AIExpansionLog.createLog = async function(logData) {
    const {
      userId,
      boardId,
      cardId,
      question,
      outputFormat,
      contextDepth,
      resultCount,
      duration,
      success,
      errorMessage
    } = logData;

    return await this.create({
      userId,
      boardId,
      cardId,
      question,
      outputFormat,
      contextDepth: contextDepth || 0,
      resultCount,
      duration,
      success: success || false,
      errorMessage
    });
  };

  // 类方法：获取用户的追问历史
  AIExpansionLog.findByUserId = async function(userId, options = {}) {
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

  // 类方法：获取画板的追问历史
  AIExpansionLog.findByBoardId = async function(boardId, options = {}) {
    const defaultOptions = {
      where: { boardId },
      order: [['createdAt', 'DESC']]
    };

    return await this.findAll({
      ...defaultOptions,
      ...options
    });
  };

  // 类方法：获取节点的追问历史
  AIExpansionLog.findByCardId = async function(cardId, options = {}) {
    const defaultOptions = {
      where: { cardId },
      order: [['createdAt', 'DESC']]
    };

    return await this.findAll({
      ...defaultOptions,
      ...options
    });
  };

  // 类方法：获取统计数据
  AIExpansionLog.getStats = async function(options = {}) {
    const { userId, boardId, startDate, endDate } = options;
    
    const where = {};
    if (userId) where.userId = userId;
    if (boardId) where.boardId = boardId;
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

    // 计算平均耗时
    const avgDuration = await this.findOne({
      where: { ...where, success: true },
      attributes: [
        [sequelize.fn('AVG', sequelize.col('duration')), 'avgDuration']
      ],
      raw: true
    });

    // 计算平均结果数量
    const avgResultCount = await this.findOne({
      where: { ...where, success: true },
      attributes: [
        [sequelize.fn('AVG', sequelize.col('result_count')), 'avgResultCount']
      ],
      raw: true
    });

    return {
      total,
      successful,
      failed,
      successRate: total > 0 ? (successful / total * 100).toFixed(2) : 0,
      avgDuration: avgDuration?.avgDuration ? Math.round(avgDuration.avgDuration) : 0,
      avgResultCount: avgResultCount?.avgResultCount ? parseFloat(avgResultCount.avgResultCount).toFixed(1) : 0
    };
  };

  // 定义关联关系
  AIExpansionLog.associate = function(models) {
    // 日志属于某个用户
    AIExpansionLog.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user'
    });

    // 日志属于某个画板
    AIExpansionLog.belongsTo(models.Board, {
      foreignKey: 'boardId',
      as: 'board'
    });
  };

  return AIExpansionLog;
};
