/**
 * AI 执行历史模型
 * 记录 AI 卡片执行的历史记录，用于审计、分析和统计
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const AIExecutionHistory = sequelize.define('AIExecutionHistory', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      comment: '执行记录唯一标识'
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
      comment: '关联的画板ID'
    },
    cardId: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: 'card_id',
      comment: '卡片ID（对应 Board.data.cards[].id）'
    },
    promptText: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'prompt_text',
      comment: '执行的提示词内容'
    },
    resultText: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'result_text',
      comment: 'AI 生成的结果文本'
    },
    modelName: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: 'model_name',
      comment: '使用的 AI 模型名称'
    },
    tokensUsed: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'tokens_used',
      comment: '消耗的令牌数量'
    },
    executionTime: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'execution_time',
      comment: '执行时间（毫秒）'
    },
    status: {
      type: DataTypes.ENUM('completed', 'failed'),
      defaultValue: 'completed',
      comment: '执行状态'
    },
    errorMessage: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'error_message',
      comment: '错误信息（如果执行失败）'
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: true,
      defaultValue: {},
      comment: '额外的元数据信息'
    }
  }, {
    tableName: 'ai_execution_history',
    underscored: true,
    timestamps: true,
    updatedAt: false, // 只需要 createdAt
    indexes: [
      {
        fields: ['board_id']
      },
      {
        fields: ['created_at']
      },
      {
        fields: ['card_id']
      },
      {
        fields: ['status']
      },
      {
        fields: ['board_id', 'created_at']
      }
    ]
  });

  // 实例方法：检查是否执行成功
  AIExecutionHistory.prototype.isSuccessful = function() {
    return this.status === 'completed';
  };

  // 实例方法：获取执行时长（秒）
  AIExecutionHistory.prototype.getExecutionTimeInSeconds = function() {
    return this.executionTime ? Math.round(this.executionTime / 1000) : 0;
  };

  // 实例方法：获取令牌使用效率（令牌/秒）
  AIExecutionHistory.prototype.getTokenEfficiency = function() {
    if (!this.executionTime || this.executionTime === 0) return 0;
    return Math.round((this.tokensUsed / this.executionTime) * 1000); // 令牌/秒
  };

  // 类方法：根据画板ID获取执行历史
  AIExecutionHistory.findByBoardId = async function(boardId, options = {}) {
    const defaultOptions = {
      where: { boardId },
      order: [['createdAt', 'DESC']],
      limit: 50 // 默认返回最近50条记录
    };

    return await this.findAll({
      ...defaultOptions,
      ...options
    });
  };

  // 类方法：根据卡片ID获取执行历史
  AIExecutionHistory.findByCardId = async function(cardId, options = {}) {
    const defaultOptions = {
      where: { cardId },
      order: [['createdAt', 'DESC']],
      limit: 10 // 默认返回最近10条记录
    };

    return await this.findAll({
      ...defaultOptions,
      ...options
    });
  };

  // 类方法：获取执行统计信息
  AIExecutionHistory.getStatistics = async function(boardId = null, timeRange = null) {
    let whereClause = {};
    
    if (boardId) {
      whereClause.boardId = boardId;
    }
    
    if (timeRange) {
      whereClause.createdAt = {
        [sequelize.Op.gte]: timeRange.start,
        [sequelize.Op.lte]: timeRange.end
      };
    }

    const [results] = await sequelize.query(`
      SELECT 
        COUNT(*) as total_executions,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as successful_executions,
        COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed_executions,
        COALESCE(SUM(tokens_used), 0) as total_tokens_used,
        COALESCE(AVG(tokens_used), 0) as avg_tokens_per_execution,
        COALESCE(AVG(execution_time), 0) as avg_execution_time,
        COUNT(DISTINCT board_id) as unique_boards,
        COUNT(DISTINCT card_id) as unique_cards,
        COUNT(DISTINCT model_name) as unique_models
      FROM ai_execution_history 
      ${Object.keys(whereClause).length > 0 ? 'WHERE ' + Object.keys(whereClause).map(key => {
        if (key === 'createdAt') {
          return `created_at >= :startTime AND created_at <= :endTime`;
        }
        return `${key.replace(/([A-Z])/g, '_$1').toLowerCase()} = :${key}`;
      }).join(' AND ') : ''}
    `, {
      replacements: {
        ...whereClause,
        ...(timeRange && { startTime: timeRange.start, endTime: timeRange.end })
      },
      type: sequelize.QueryTypes.SELECT
    });

    const stats = results[0];
    
    // 计算成功率
    stats.success_rate = stats.total_executions > 0 
      ? Math.round((stats.successful_executions / stats.total_executions) * 100) 
      : 0;
    
    // 格式化平均执行时间
    stats.avg_execution_time = Math.round(stats.avg_execution_time);
    stats.avg_tokens_per_execution = Math.round(stats.avg_tokens_per_execution);
    
    return stats;
  };

  // 类方法：获取模型使用统计
  AIExecutionHistory.getModelUsageStats = async function(boardId = null, limit = 10) {
    let whereClause = boardId ? 'WHERE board_id = :boardId' : '';
    
    const [results] = await sequelize.query(`
      SELECT 
        model_name,
        COUNT(*) as usage_count,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as successful_count,
        COALESCE(SUM(tokens_used), 0) as total_tokens,
        COALESCE(AVG(tokens_used), 0) as avg_tokens,
        COALESCE(AVG(execution_time), 0) as avg_execution_time
      FROM ai_execution_history 
      ${whereClause}
      AND model_name IS NOT NULL
      GROUP BY model_name 
      ORDER BY usage_count DESC 
      LIMIT :limit
    `, {
      replacements: { boardId, limit },
      type: sequelize.QueryTypes.SELECT
    });

    return results.map(row => ({
      ...row,
      success_rate: row.usage_count > 0 
        ? Math.round((row.successful_count / row.usage_count) * 100) 
        : 0,
      avg_tokens: Math.round(row.avg_tokens),
      avg_execution_time: Math.round(row.avg_execution_time)
    }));
  };

  // 类方法：获取时间趋势数据（兼容 SQLite 和 PostgreSQL）
  AIExecutionHistory.getTimeTrend = async function(boardId = null, days = 7) {
    const dialect = sequelize.getDialect();
    const startDate = dialect === 'sqlite'
      ? `datetime('now', '-${days} days')`
      : `NOW() - INTERVAL '${days} days'`;
    const dateFunc = dialect === 'sqlite'
      ? `date(created_at)`
      : `DATE(created_at)`;

    let whereClause = `WHERE created_at >= ${startDate}`;
    if (boardId) {
      whereClause += ` AND board_id = :boardId`;
    }

    const [results] = await sequelize.query(`
      SELECT
        ${dateFunc} as date,
        COUNT(*) as executions,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as successful,
        COALESCE(SUM(tokens_used), 0) as tokens_used
      FROM ai_execution_history
      ${whereClause}
      GROUP BY ${dateFunc}
      ORDER BY date DESC
    `, {
      replacements: { boardId },
      type: sequelize.QueryTypes.SELECT
    });

    return results;
  };

  // 类方法：记录执行历史
  AIExecutionHistory.recordExecution = async function(executionData) {
    const {
      boardId,
      cardId,
      promptText,
      resultText = null,
      modelName = null,
      tokensUsed = 0,
      executionTime = null,
      status = 'completed',
      errorMessage = null,
      metadata = {}
    } = executionData;

    return await this.create({
      boardId,
      cardId,
      promptText,
      resultText,
      modelName,
      tokensUsed,
      executionTime,
      status,
      errorMessage,
      metadata
    });
  };

  // 类方法：清理旧记录
  AIExecutionHistory.cleanupOldRecords = async function(daysToKeep = 90) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

    const deletedCount = await this.destroy({
      where: {
        createdAt: {
          [sequelize.Op.lt]: cutoffDate
        }
      }
    });

    console.log(`清理了 ${deletedCount} 条超过 ${daysToKeep} 天的 AI 执行历史记录`);
    return deletedCount;
  };

  // 定义关联关系
  AIExecutionHistory.associate = function(models) {
    // AI 执行历史属于某个画板
    AIExecutionHistory.belongsTo(models.Board, {
      foreignKey: 'boardId',
      as: 'board'
    });
  };

  return AIExecutionHistory;
};