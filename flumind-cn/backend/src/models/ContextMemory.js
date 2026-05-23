/**
 * 上下文记忆模型
 * 使用向量嵌入存储和检索相关上下文信息
 */

const { DataTypes, Op } = require('sequelize');

module.exports = (sequelize) => {
  const ContextMemory = sequelize.define('ContextMemory', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      comment: '上下文记录唯一标识'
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
    contentType: {
      type: DataTypes.ENUM('card', 'connection', 'workflow'),
      allowNull: false,
      field: 'content_type',
      comment: '内容类型'
    },
    contentId: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: 'content_id',
      comment: '内容ID（卡片ID、连接ID等）'
    },
    contentText: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'content_text',
      comment: '内容文本'
    },
    metadata: {
      type: DataTypes.JSONB,
      defaultValue: {},
      comment: '额外的元数据'
    }
  }, {
    tableName: 'context_memory',
    underscored: true,
    timestamps: true,
    updatedAt: false, // 只需要 createdAt
    indexes: [
      {
        fields: ['board_id']
      },
      {
        fields: ['content_type']
      },
      {
        fields: ['content_id']
      },
      {
        fields: ['board_id', 'content_type']
      }
    ]
  });

  // 实例方法：获取内容摘要
  ContextMemory.prototype.getContentSummary = function(maxLength = 100) {
    if (this.contentText.length <= maxLength) {
      return this.contentText;
    }
    return this.contentText.substring(0, maxLength) + '...';
  };

  // 实例方法：检查是否为特定类型
  ContextMemory.prototype.isCardContent = function() {
    return this.contentType === 'card';
  };

  ContextMemory.prototype.isConnectionContent = function() {
    return this.contentType === 'connection';
  };

  ContextMemory.prototype.isWorkflowContent = function() {
    return this.contentType === 'workflow';
  };

  // 类方法：根据画板ID获取上下文
  ContextMemory.findByBoardId = async function(boardId, options = {}) {
    const defaultOptions = {
      where: { boardId },
      order: [['createdAt', 'DESC']],
      limit: 50
    };

    return await this.findAll({
      ...defaultOptions,
      ...options
    });
  };

  // 类方法：根据内容类型获取上下文
  ContextMemory.findByContentType = async function(boardId, contentType, options = {}) {
    const defaultOptions = {
      where: { 
        boardId,
        contentType 
      },
      order: [['createdAt', 'DESC']],
      limit: 20
    };

    return await this.findAll({
      ...defaultOptions,
      ...options
    });
  };

  // 类方法：文本相似度搜索（基于 PostgreSQL 的文本搜索）
  ContextMemory.searchByText = async function(boardId, queryText, options = {}) {
    const {
      limit = 10,
      contentType = null,
      minSimilarity = 0.1
    } = options;

    let whereClause = `board_id = :boardId`;
    let replacements = { boardId, queryText };

    if (contentType) {
      whereClause += ` AND content_type = :contentType`;
      replacements.contentType = contentType;
    }

    // 使用 PostgreSQL 的全文搜索功能
    const [results] = await sequelize.query(`
      SELECT 
        *,
        ts_rank(to_tsvector('english', content_text), plainto_tsquery('english', :queryText)) as text_rank,
        similarity(content_text, :queryText) as text_similarity
      FROM context_memory 
      WHERE ${whereClause}
      AND (
        to_tsvector('english', content_text) @@ plainto_tsquery('english', :queryText)
        OR similarity(content_text, :queryText) > :minSimilarity
      )
      ORDER BY 
        text_rank DESC,
        text_similarity DESC,
        created_at DESC
      LIMIT :limit
    `, {
      replacements: { ...replacements, minSimilarity, limit },
      type: sequelize.QueryTypes.SELECT
    });

    return results;
  };

  // 类方法：向量相似度搜索（仅在 PostgreSQL + pgvector 环境下可用）
  ContextMemory.searchSimilar = async function(boardId, queryEmbedding, options = {}) {
    const {
      limit = 5,
      contentType = null,
      minSimilarity = 0.7
    } = options;

    try {
      // 检查是否为 PostgreSQL 且有 pgvector 扩展
      const dialect = sequelize.getDialect();
      if (dialect !== 'postgres') {
        console.warn('向量搜索仅在 PostgreSQL 环境下可用，回退到文本搜索');
        return [];
      }

      // 检查是否有 embedding 列
      const [columns] = await sequelize.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'context_memory' 
        AND column_name = 'embedding';
      `);

      if (columns.length === 0) {
        console.warn('embedding 列不存在，回退到文本搜索');
        return [];
      }

      let whereClause = `board_id = :boardId`;
      let replacements = { 
        boardId, 
        queryEmbedding: JSON.stringify(queryEmbedding),
        limit,
        minSimilarity
      };

      if (contentType) {
        whereClause += ` AND content_type = :contentType`;
        replacements.contentType = contentType;
      }

      // 使用余弦相似度进行向量搜索
      const [results] = await sequelize.query(`
        SELECT 
          *,
          1 - (embedding <=> :queryEmbedding::vector) as similarity
        FROM context_memory 
        WHERE ${whereClause}
        AND embedding IS NOT NULL
        ORDER BY embedding <=> :queryEmbedding::vector
        LIMIT :limit
      `, {
        replacements,
        type: sequelize.QueryTypes.SELECT
      });

      // 过滤相似度低于阈值的结果
      return results.filter(r => r.similarity >= minSimilarity);

    } catch (error) {
      console.error('向量相似度搜索失败:', error.message);
      return [];
    }
  };

  // 类方法：存储或更新上下文
  ContextMemory.storeOrUpdate = async function(contextData) {
    const {
      boardId,
      contentType,
      contentId,
      contentText,
      embedding = null,
      metadata = {}
    } = contextData;

    // 检查是否已存在
    const existing = await this.findOne({
      where: {
        boardId,
        contentType,
        contentId
      }
    });

    if (existing) {
      // 更新现有记录
      return await existing.update({
        contentText,
        metadata,
        ...(embedding && { embedding })
      });
    } else {
      // 创建新记录
      const newRecord = await this.create({
        boardId,
        contentType,
        contentId,
        contentText,
        metadata
      });

      // 如果有向量嵌入，更新记录
      if (embedding) {
        try {
          await sequelize.query(`
            UPDATE context_memory 
            SET embedding = :embedding::vector 
            WHERE id = :id
          `, {
            replacements: {
              embedding: JSON.stringify(embedding),
              id: newRecord.id
            }
          });
        } catch (error) {
          console.warn('更新向量嵌入失败:', error.message);
        }
      }

      return newRecord;
    }
  };

  // 类方法：批量存储上下文
  ContextMemory.bulkStore = async function(contextDataArray) {
    const results = [];
    
    for (const contextData of contextDataArray) {
      try {
        const result = await this.storeOrUpdate(contextData);
        results.push(result);
      } catch (error) {
        console.error('批量存储上下文失败:', error.message);
        results.push(null);
      }
    }
    
    return results;
  };

  // 类方法：从画板数据提取上下文
  ContextMemory.extractFromBoardData = function(boardId, boardData) {
    const contexts = [];
    
    // 提取卡片上下文
    if (boardData.cards) {
      boardData.cards.forEach(card => {
        const contentText = `${card.title || ''} ${card.content || ''}`.trim();
        if (contentText) {
          contexts.push({
            boardId,
            contentType: 'card',
            contentId: card.id,
            contentText,
            metadata: {
              cardType: card.type || card.aiType || 'unknown',
              position: { x: card.x, y: card.y },
              aiStatus: card.aiStatus || null
            }
          });
        }
      });
    }
    
    // 提取连接上下文
    if (boardData.connections) {
      boardData.connections.forEach(connection => {
        const fromCard = boardData.cards?.find(c => c.id === connection.from);
        const toCard = boardData.cards?.find(c => c.id === connection.to);
        
        if (fromCard && toCard) {
          const contentText = `${fromCard.title || fromCard.id} 连接到 ${toCard.title || toCard.id}`;
          contexts.push({
            boardId,
            contentType: 'connection',
            contentId: connection.id,
            contentText,
            metadata: {
              connectionType: connection.type || 'arrow',
              fromCard: { id: fromCard.id, title: fromCard.title },
              toCard: { id: toCard.id, title: toCard.title }
            }
          });
        }
      });
    }
    
    // 提取工作流上下文
    if (boardData.aiWorkflow && boardData.aiWorkflow.enabled) {
      const workflowText = `AI 工作流已启用，状态: ${boardData.aiWorkflow.status}`;
      contexts.push({
        boardId,
        contentType: 'workflow',
        contentId: 'main-workflow',
        contentText: workflowText,
        metadata: {
          workflowConfig: boardData.aiWorkflow,
          contextConfig: boardData.contextConfig || {}
        }
      });
    }
    
    return contexts;
  };

  // 类方法：清理旧的上下文记录
  ContextMemory.cleanupOldRecords = async function(daysToKeep = 30) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

    const deletedCount = await this.destroy({
      where: {
        createdAt: {
          [Op.lt]: cutoffDate
        }
      }
    });

    console.log(`清理了 ${deletedCount} 条超过 ${daysToKeep} 天的上下文记忆记录`);
    return deletedCount;
  };

  // 类方法：获取上下文统计信息
  ContextMemory.getStatistics = async function(boardId = null) {
    let whereClause = {};
    if (boardId) {
      whereClause.boardId = boardId;
    }

    const [results] = await sequelize.query(`
      SELECT 
        content_type,
        COUNT(*) as count,
        AVG(LENGTH(content_text)) as avg_content_length,
        MAX(created_at) as latest_created
      FROM context_memory 
      ${Object.keys(whereClause).length > 0 ? 'WHERE board_id = :boardId' : ''}
      GROUP BY content_type 
      ORDER BY count DESC
    `, {
      replacements: whereClause,
      type: sequelize.QueryTypes.SELECT
    });

    return results.map(row => ({
      ...row,
      avg_content_length: Math.round(row.avg_content_length)
    }));
  };

  // 定义关联关系
  ContextMemory.associate = function(models) {
    // 上下文记忆属于某个画板
    ContextMemory.belongsTo(models.Board, {
      foreignKey: 'boardId',
      as: 'board'
    });
  };

  return ContextMemory;
};