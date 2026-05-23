/**
 * 上下文管理服务
 * 支持多数据库后端的智能上下文存储和检索
 */

const embeddingService = require('./embeddingService');
const { sequelize } = require('../config/database');

class ContextService {
  constructor() {
    this.dialect = sequelize.getDialect();
    this.isPostgreSQL = this.dialect === 'postgres';
    this.contextMemoryModel = null;
    this.aiExecutionHistoryModel = null;
    
    // 初始化模型
    this.initializeModels();
  }

  /**
   * 初始化数据库模型
   */
  async initializeModels() {
    try {
      // 动态导入模型（如果表存在）
      if (this.isPostgreSQL) {
        try {
          const { ContextMemory } = require('../models');
          const { AIExecutionHistory } = require('../models');
          this.contextMemoryModel = ContextMemory;
          this.aiExecutionHistoryModel = AIExecutionHistory;
        } catch (error) {
          console.warn('AI 模型未加载，将使用兼容模式:', error.message);
        }
      }
    } catch (error) {
      console.warn('模型初始化失败，使用兼容模式:', error.message);
    }
  }

  /**
   * 存储上下文信息
   * @param {Object} contextData - 上下文数据
   * @returns {Promise<Object>} 存储结果
   */
  async storeContext(contextData) {
    const {
      boardId,
      contentType,
      contentId,
      contentText,
      metadata = {}
    } = contextData;

    try {
      // 生成向量嵌入
      let embedding = null;
      try {
        embedding = await embeddingService.generateEmbedding(contentText);
        console.log('📊 向量嵌入生成成功');
      } catch (error) {
        console.warn('向量嵌入生成失败，使用文本存储:', error.message);
      }

      if (this.contextMemoryModel && this.isPostgreSQL) {
        // PostgreSQL 模式：使用完整的向量存储
        return await this.storeContextPostgreSQL({
          boardId,
          contentType,
          contentId,
          contentText,
          embedding,
          metadata
        });
      } else {
        // SQLite 兼容模式：使用简化存储
        return await this.storeContextCompatible({
          boardId,
          contentType,
          contentId,
          contentText,
          embedding,
          metadata
        });
      }

    } catch (error) {
      console.error('存储上下文失败:', error.message);
      throw new Error(`上下文存储失败: ${error.message}`);
    }
  }

  /**
   * PostgreSQL 模式存储上下文
   */
  async storeContextPostgreSQL(contextData) {
    const {
      boardId,
      contentType,
      contentId,
      contentText,
      embedding,
      metadata
    } = contextData;

    // 检查是否已存在
    const existing = await this.contextMemoryModel.findOne({
      where: {
        boardId,
        contentType,
        contentId
      }
    });

    if (existing) {
      // 更新现有记录
      await existing.update({
        contentText,
        metadata
      });

      // 更新向量嵌入（如果有）
      if (embedding) {
        await sequelize.query(`
          UPDATE context_memory 
          SET embedding = :embedding::vector 
          WHERE id = :id
        `, {
          replacements: {
            embedding: JSON.stringify(embedding),
            id: existing.id
          }
        });
      }

      return existing;
    } else {
      // 创建新记录
      const newRecord = await this.contextMemoryModel.create({
        boardId,
        contentType,
        contentId,
        contentText,
        metadata
      });

      // 添加向量嵌入（如果有）
      if (embedding) {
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
      }

      return newRecord;
    }
  }

  /**
   * SQLite 兼容模式存储上下文
   */
  async storeContextCompatible(contextData) {
    const {
      boardId,
      contentType,
      contentId,
      contentText,
      embedding,
      metadata
    } = contextData;

    // 创建兼容性表（如果不存在）
    await this.ensureCompatibilityTables();

    // 检查是否已存在
    const [existing] = await sequelize.query(`
      SELECT * FROM context_memory_compat 
      WHERE board_id = :boardId 
      AND content_type = :contentType 
      AND content_id = :contentId
    `, {
      replacements: { boardId, contentType, contentId },
      type: sequelize.QueryTypes.SELECT
    });

    const recordData = {
      board_id: boardId,
      content_type: contentType,
      content_id: contentId,
      content_text: contentText,
      embedding_json: embedding ? JSON.stringify(embedding) : null,
      metadata_json: JSON.stringify(metadata),
      created_at: new Date().toISOString()
    };

    if (existing) {
      // 更新现有记录
      await sequelize.query(`
        UPDATE context_memory_compat 
        SET content_text = :content_text,
            embedding_json = :embedding_json,
            metadata_json = :metadata_json,
            updated_at = :updated_at
        WHERE board_id = :board_id 
        AND content_type = :content_type 
        AND content_id = :content_id
      `, {
        replacements: {
          ...recordData,
          updated_at: new Date().toISOString()
        }
      });

      return { ...existing, ...recordData };
    } else {
      // 创建新记录
      await sequelize.query(`
        INSERT INTO context_memory_compat (
          id, board_id, content_type, content_id, content_text, 
          embedding_json, metadata_json, created_at
        ) VALUES (
          :id, :board_id, :content_type, :content_id, :content_text,
          :embedding_json, :metadata_json, :created_at
        )
      `, {
        replacements: {
          id: this.generateUUID(),
          ...recordData
        }
      });

      return recordData;
    }
  }

  /**
   * 搜索相似上下文
   * @param {string} boardId - 画板ID
   * @param {string} queryText - 查询文本
   * @param {Object} options - 搜索选项
   * @returns {Promise<Array>} 相似上下文列表
   */
  async searchSimilarContext(boardId, queryText, options = {}) {
    const {
      limit = 5,
      contentType = null,
      minSimilarity = 0.7
    } = options;

    try {
      if (this.contextMemoryModel && this.isPostgreSQL) {
        // PostgreSQL 向量搜索
        return await this.searchSimilarPostgreSQL(boardId, queryText, options);
      } else {
        // SQLite 兼容搜索
        return await this.searchSimilarCompatible(boardId, queryText, options);
      }
    } catch (error) {
      console.error('相似上下文搜索失败:', error.message);
      return [];
    }
  }

  /**
   * PostgreSQL 向量相似度搜索
   */
  async searchSimilarPostgreSQL(boardId, queryText, options) {
    const { limit, contentType, minSimilarity } = options;

    try {
      // 生成查询向量
      const queryEmbedding = await embeddingService.generateEmbedding(queryText);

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

      // 使用余弦相似度搜索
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
      console.warn('PostgreSQL 向量搜索失败，回退到文本搜索:', error.message);
      return await this.searchByTextPostgreSQL(boardId, queryText, options);
    }
  }

  /**
   * SQLite 兼容相似度搜索
   */
  async searchSimilarCompatible(boardId, queryText, options) {
    const { limit, contentType, minSimilarity } = options;

    try {
      // 生成查询向量
      const queryEmbedding = await embeddingService.generateEmbedding(queryText);

      // 获取所有相关记录
      let whereClause = `board_id = :boardId`;
      let replacements = { boardId };

      if (contentType) {
        whereClause += ` AND content_type = :contentType`;
        replacements.contentType = contentType;
      }

      const records = await sequelize.query(`
        SELECT * FROM context_memory_compat 
        WHERE ${whereClause}
        AND embedding_json IS NOT NULL
        ORDER BY created_at DESC
      `, {
        replacements,
        type: sequelize.QueryTypes.SELECT
      });

      // 计算相似度并排序
      const results = [];
      for (const record of records) {
        try {
          const embedding = JSON.parse(record.embedding_json);
          const similarity = embeddingService.calculateSimilarity(
            queryEmbedding, 
            embedding, 
            'cosine'
          );

          if (similarity >= minSimilarity) {
            results.push({
              ...record,
              similarity,
              metadata: JSON.parse(record.metadata_json || '{}')
            });
          }
        } catch (error) {
          console.warn('解析嵌入向量失败:', error.message);
        }
      }

      // 按相似度排序并限制结果数量
      return results
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, limit);

    } catch (error) {
      console.warn('兼容模式向量搜索失败，回退到文本搜索:', error.message);
      return await this.searchByTextCompatible(boardId, queryText, options);
    }
  }

  /**
   * PostgreSQL 文本搜索
   */
  async searchByTextPostgreSQL(boardId, queryText, options) {
    const { limit, contentType } = options;

    let whereClause = `board_id = :boardId`;
    let replacements = { boardId, queryText, limit };

    if (contentType) {
      whereClause += ` AND content_type = :contentType`;
      replacements.contentType = contentType;
    }

    const [results] = await sequelize.query(`
      SELECT 
        *,
        ts_rank(to_tsvector('english', content_text), plainto_tsquery('english', :queryText)) as text_rank
      FROM context_memory 
      WHERE ${whereClause}
      AND to_tsvector('english', content_text) @@ plainto_tsquery('english', :queryText)
      ORDER BY text_rank DESC
      LIMIT :limit
    `, {
      replacements,
      type: sequelize.QueryTypes.SELECT
    });

    return results;
  }

  /**
   * SQLite 兼容文本搜索
   */
  async searchByTextCompatible(boardId, queryText, options) {
    const { limit, contentType } = options;

    let whereClause = `board_id = :boardId`;
    let replacements = { boardId, queryText: `%${queryText}%`, limit };

    if (contentType) {
      whereClause += ` AND content_type = :contentType`;
      replacements.contentType = contentType;
    }

    const results = await sequelize.query(`
      SELECT * FROM context_memory_compat 
      WHERE ${whereClause}
      AND content_text LIKE :queryText
      ORDER BY created_at DESC
      LIMIT :limit
    `, {
      replacements,
      type: sequelize.QueryTypes.SELECT
    });

    return results.map(record => ({
      ...record,
      metadata: JSON.parse(record.metadata_json || '{}')
    }));
  }

  /**
   * 从画板数据提取并存储上下文
   * @param {string} boardId - 画板ID
   * @param {Object} boardData - 画板数据
   * @returns {Promise<Array>} 存储结果
   */
  async extractAndStoreFromBoard(boardId, boardData) {
    const contexts = this.extractContextsFromBoardData(boardId, boardData);
    const results = [];

    for (const context of contexts) {
      try {
        const result = await this.storeContext(context);
        results.push(result);
      } catch (error) {
        console.error('存储上下文失败:', error.message);
        results.push(null);
      }
    }

    console.log(`📦 从画板提取并存储了 ${results.filter(r => r).length}/${contexts.length} 个上下文`);
    return results;
  }

  /**
   * 从画板数据提取上下文
   */
  extractContextsFromBoardData(boardId, boardData) {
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
    
    return contexts;
  }

  /**
   * 确保兼容性表存在
   */
  async ensureCompatibilityTables() {
    try {
      // 创建兼容性上下文记忆表
      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS context_memory_compat (
          id TEXT PRIMARY KEY,
          board_id TEXT NOT NULL,
          content_type TEXT NOT NULL,
          content_id TEXT NOT NULL,
          content_text TEXT NOT NULL,
          embedding_json TEXT,
          metadata_json TEXT DEFAULT '{}',
          created_at TEXT NOT NULL,
          updated_at TEXT
        )
      `);

      // 创建索引
      await sequelize.query(`
        CREATE INDEX IF NOT EXISTS idx_context_memory_compat_board_id 
        ON context_memory_compat(board_id)
      `);

      await sequelize.query(`
        CREATE INDEX IF NOT EXISTS idx_context_memory_compat_content_type 
        ON context_memory_compat(content_type)
      `);

    } catch (error) {
      console.warn('创建兼容性表失败:', error.message);
    }
  }

  /**
   * 生成 UUID
   */
  generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c == 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  /**
   * 清理旧的上下文记录
   * @param {number} daysToKeep - 保留天数
   * @returns {Promise<number>} 删除的记录数
   */
  async cleanupOldRecords(daysToKeep = 30) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
    const cutoffISO = cutoffDate.toISOString();

    try {
      if (this.contextMemoryModel && this.isPostgreSQL) {
        // PostgreSQL 模式
        const deletedCount = await this.contextMemoryModel.destroy({
          where: {
            createdAt: {
              [sequelize.Op.lt]: cutoffDate
            }
          }
        });
        console.log(`🧹 清理了 ${deletedCount} 条超过 ${daysToKeep} 天的上下文记录`);
        return deletedCount;
      } else {
        // SQLite 兼容模式
        const [result] = await sequelize.query(`
          DELETE FROM context_memory_compat 
          WHERE created_at < :cutoffDate
        `, {
          replacements: { cutoffDate: cutoffISO }
        });
        
        const deletedCount = result.changes || 0;
        console.log(`🧹 清理了 ${deletedCount} 条超过 ${daysToKeep} 天的上下文记录`);
        return deletedCount;
      }
    } catch (error) {
      console.error('清理旧记录失败:', error.message);
      return 0;
    }
  }

  /**
   * 增强上下文与记忆
   * @param {Object} baseContext - 基础上下文
   * @param {string} boardId - 画板ID
   * @param {Object} options - 选项
   * @returns {Promise<Object>} 增强后的上下文
   */
  async enhanceContextWithMemory(baseContext, boardId, options = {}) {
    const {
      includeHistory = true,
      includeRelated = true,
      maxHistoryItems = 5,
      minSimilarity = 0.7
    } = options;

    try {
      const enhancedContext = { ...baseContext };

      if (includeHistory || includeRelated) {
        // 构建查询文本
        let queryText = '';
        if (baseContext.currentNode) {
          queryText = `${baseContext.currentNode.title || ''} ${baseContext.currentNode.content || ''}`.trim();
        }

        if (!queryText && baseContext.nodeChain && baseContext.nodeChain.length > 0) {
          queryText = baseContext.nodeChain.map(node => node.title || '').join(' ');
        }

        if (queryText) {
          // 搜索相关记忆
          const relatedMemory = await this.searchSimilarContext(
            boardId,
            queryText,
            {
              limit: maxHistoryItems,
              minSimilarity
            }
          );

          if (relatedMemory.length > 0) {
            enhancedContext.relatedMemory = relatedMemory.map(item => ({
              text: item.content_text || item.contentText,
              type: item.content_type || item.contentType,
              similarity: item.similarity,
              createdAt: item.created_at || item.createdAt,
              metadata: item.metadata || {}
            }));

            console.log(`🧠 为上下文添加了 ${relatedMemory.length} 个相关记忆`);
          }
        }
      }

      // 添加增强标记
      enhancedContext.memoryEnhanced = true;
      enhancedContext.enhancedAt = new Date().toISOString();

      return enhancedContext;

    } catch (error) {
      console.error('增强上下文失败:', error.message);
      // 即使失败也返回原始上下文
      return baseContext;
    }
  }

  /**
   * 从画板更新上下文
   * @param {Object} board - 画板对象
   * @returns {Promise<Array>} 更新结果
   */
  async updateContextFromBoard(board) {
    try {
      const contexts = this.extractContextsFromBoardData(board.id, board.data);
      const results = [];

      for (const context of contexts) {
        try {
          const result = await this.storeContext(context);
          results.push(result);
        } catch (error) {
          console.error('存储上下文失败:', error.message);
          results.push(null);
        }
      }

      console.log(`📦 从画板 ${board.id} 更新了 ${results.filter(r => r).length}/${contexts.length} 个上下文`);
      return results;

    } catch (error) {
      console.error('从画板更新上下文失败:', error.message);
      throw error;
    }
  }

  /**
   * 获取上下文统计信息
   * @param {string} boardId - 画板ID（可选）
   * @returns {Promise<Object>} 统计信息
   */
  async getContextStatistics(boardId = null) {
    try {
      if (this.contextMemoryModel && this.isPostgreSQL) {
        // PostgreSQL 模式
        return await this.getStatisticsPostgreSQL(boardId);
      } else {
        // SQLite 兼容模式
        return await this.getStatisticsCompatible(boardId);
      }
    } catch (error) {
      console.error('获取上下文统计失败:', error.message);
      return {
        totalRecords: 0,
        byContentType: [],
        error: error.message
      };
    }
  }

  /**
   * PostgreSQL 统计信息
   */
  async getStatisticsPostgreSQL(boardId) {
    let whereClause = '';
    let replacements = {};

    if (boardId) {
      whereClause = 'WHERE board_id = :boardId';
      replacements.boardId = boardId;
    }

    const [results] = await sequelize.query(`
      SELECT 
        content_type,
        COUNT(*) as count,
        AVG(LENGTH(content_text)) as avg_content_length,
        MAX(created_at) as latest_created
      FROM context_memory 
      ${whereClause}
      GROUP BY content_type 
      ORDER BY count DESC
    `, {
      replacements,
      type: sequelize.QueryTypes.SELECT
    });

    const totalRecords = results.reduce((sum, row) => sum + parseInt(row.count), 0);

    return {
      totalRecords,
      byContentType: results.map(row => ({
        contentType: row.content_type,
        count: parseInt(row.count),
        avgContentLength: Math.round(row.avg_content_length),
        latestCreated: row.latest_created
      })),
      database: 'postgresql',
      hasVectorSupport: true
    };
  }

  /**
   * SQLite 兼容统计信息
   */
  async getStatisticsCompatible(boardId) {
    let whereClause = '';
    let replacements = {};

    if (boardId) {
      whereClause = 'WHERE board_id = :boardId';
      replacements.boardId = boardId;
    }

    const results = await sequelize.query(`
      SELECT 
        content_type,
        COUNT(*) as count,
        AVG(LENGTH(content_text)) as avg_content_length,
        MAX(created_at) as latest_created
      FROM context_memory_compat 
      ${whereClause}
      GROUP BY content_type 
      ORDER BY count DESC
    `, {
      replacements,
      type: sequelize.QueryTypes.SELECT
    });

    const totalRecords = results.reduce((sum, row) => sum + parseInt(row.count), 0);

    return {
      totalRecords,
      byContentType: results.map(row => ({
        contentType: row.content_type,
        count: parseInt(row.count),
        avgContentLength: Math.round(row.avg_content_length),
        latestCreated: row.latest_created
      })),
      database: 'sqlite',
      hasVectorSupport: false
    };
  }

  /**
   * 清理过期上下文
   * @param {number} daysToKeep - 保留天数
   * @returns {Promise<number>} 删除的记录数
   */
  async cleanupExpiredContexts(daysToKeep = 30) {
    try {
      if (this.contextMemoryModel && this.isPostgreSQL) {
        // PostgreSQL 模式
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

        const deletedCount = await this.contextMemoryModel.destroy({
          where: {
            createdAt: {
              [sequelize.Op.lt]: cutoffDate
            }
          }
        });

        console.log(`🧹 清理了 ${deletedCount} 条超过 ${daysToKeep} 天的上下文记录`);
        return deletedCount;
      } else {
        // SQLite 兼容模式
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
        const cutoffISO = cutoffDate.toISOString();

        const [result] = await sequelize.query(`
          DELETE FROM context_memory_compat 
          WHERE created_at < :cutoffDate
        `, {
          replacements: { cutoffDate: cutoffISO }
        });

        const deletedCount = result.changes || 0;
        console.log(`🧹 清理了 ${deletedCount} 条超过 ${daysToKeep} 天的上下文记录`);
        return deletedCount;
      }
    } catch (error) {
      console.error('清理过期上下文失败:', error.message);
      return 0;
    }
  }

  /**
   * 获取服务状态
   */
  async getServiceStatus() {
    const embeddingStatus = embeddingService.getStatus();
    
    try {
      let recordCount = 0;
      
      if (this.contextMemoryModel && this.isPostgreSQL) {
        recordCount = await this.contextMemoryModel.count();
      } else {
        await this.ensureCompatibilityTables();
        const [result] = await sequelize.query(`
          SELECT COUNT(*) as count FROM context_memory_compat
        `);
        recordCount = result[0]?.count || 0;
      }

      return {
        database: this.dialect,
        isPostgreSQL: this.isPostgreSQL,
        hasVectorSupport: this.isPostgreSQL && this.contextMemoryModel,
        recordCount,
        embedding: embeddingStatus,
        initialized: true
      };
    } catch (error) {
      return {
        database: this.dialect,
        isPostgreSQL: this.isPostgreSQL,
        hasVectorSupport: false,
        recordCount: 0,
        embedding: embeddingStatus,
        initialized: false,
        error: error.message
      };
    }
  }
}

module.exports = new ContextService();