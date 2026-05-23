/**
 * AI 上下文相关路由
 * 处理上下文检索、存储和分析
 */

const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middlewares/auth');
const { Board, ContextMemory } = require('../models');
const contextService = require('../services/contextService');
const { createAIError } = require('../middlewares/aiErrorHandler');

/**
 * 搜索相关上下文
 * POST /api/ai/context/search
 */
router.post('/search', authenticateToken, async (req, res) => {
  try {
    const { boardId, cardId, queryText, limit = 10, contentType = null } = req.body;

    // 验证参数
    if (!boardId) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_BOARD_ID', message: '缺少画板ID' }
      });
    }

    // 验证用户权限
    const board = await Board.findOne({
      where: { id: boardId, userId: req.user.id }
    });

    if (!board) {
      return res.status(404).json({
        success: false,
        error: { code: 'BOARD_NOT_FOUND', message: '画板不存在或无权限访问' }
      });
    }

    // 构建查询文本
    let searchQuery = queryText;
    if (!searchQuery && cardId) {
      // 如果没有提供查询文本，从卡片内容构建
      const card = board.data.cards?.find(c => c.id === cardId);
      if (card) {
        searchQuery = `${card.title || ''} ${card.content || ''}`.trim();
      }
    }

    if (!searchQuery) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_QUERY', message: '缺少查询内容' }
      });
    }

    // 搜索相关上下文
    const relatedContexts = await contextService.searchSimilarContext(
      boardId,
      searchQuery,
      { limit, contentType }
    );

    res.json({
      success: true,
      data: relatedContexts,
      metadata: {
        query: searchQuery,
        resultsCount: relatedContexts.length,
        searchedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('搜索上下文失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'CONTEXT_SEARCH_FAILED',
        message: '搜索上下文失败',
        details: error.message
      }
    });
  }
});

/**
 * 收集并存储画板上下文
 * POST /api/ai/context/collect
 */
router.post('/collect', authenticateToken, async (req, res) => {
  try {
    const { boardId } = req.body;

    if (!boardId) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_BOARD_ID', message: '缺少画板ID' }
      });
    }

    // 验证用户权限
    const board = await Board.findOne({
      where: { id: boardId, userId: req.user.id }
    });

    if (!board) {
      return res.status(404).json({
        success: false,
        error: { code: 'BOARD_NOT_FOUND', message: '画板不存在或无权限访问' }
      });
    }

    // 更新画板上下文
    const results = await contextService.updateContextFromBoard(board);
    const successCount = results.filter(r => r !== null).length;

    res.json({
      success: true,
      data: {
        totalProcessed: results.length,
        successfullyStored: successCount,
        failedCount: results.length - successCount
      },
      message: `成功收集并存储了 ${successCount} 个上下文项`
    });

  } catch (error) {
    console.error('收集上下文失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'CONTEXT_COLLECTION_FAILED',
        message: '收集上下文失败',
        details: error.message
      }
    });
  }
});

/**
 * 获取增强的上下文（用于AI卡片执行）
 * POST /api/ai/context/enhance
 */
router.post('/enhance', authenticateToken, async (req, res) => {
  try {
    const { boardId, cardId, baseContext } = req.body;

    if (!boardId || !cardId) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_PARAMETERS', message: '缺少必要参数' }
      });
    }

    // 验证用户权限
    const board = await Board.findOne({
      where: { id: boardId, userId: req.user.id }
    });

    if (!board) {
      return res.status(404).json({
        success: false,
        error: { code: 'BOARD_NOT_FOUND', message: '画板不存在或无权限访问' }
      });
    }

    // 增强上下文
    const enhancedContext = await contextService.enhanceContextWithMemory(
      baseContext || {},
      boardId,
      {
        includeHistory: true,
        includeRelated: true,
        maxHistoryItems: 5
      }
    );

    res.json({
      success: true,
      data: enhancedContext,
      metadata: {
        enhancedAt: new Date().toISOString(),
        memoryItemsAdded: enhancedContext.relatedMemory?.length || 0
      }
    });

  } catch (error) {
    console.error('增强上下文失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'CONTEXT_ENHANCEMENT_FAILED',
        message: '增强上下文失败',
        details: error.message
      }
    });
  }
});

/**
 * 分析节点关系
 * POST /api/ai/context/analyze-relationships
 */
router.post('/analyze-relationships', authenticateToken, async (req, res) => {
  try {
    const { boardId, cardId } = req.body;

    if (!boardId || !cardId) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_PARAMETERS', message: '缺少必要参数' }
      });
    }

    // 验证用户权限
    const board = await Board.findOne({
      where: { id: boardId, userId: req.user.id }
    });

    if (!board) {
      return res.status(404).json({
        success: false,
        error: { code: 'BOARD_NOT_FOUND', message: '画板不存在或无权限访问' }
      });
    }

    // 分析节点关系
    const analysis = analyzeNodeRelationships(cardId, board.data);

    res.json({
      success: true,
      data: analysis,
      metadata: {
        analyzedAt: new Date().toISOString(),
        cardId,
        boardId
      }
    });

  } catch (error) {
    console.error('分析节点关系失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'RELATIONSHIP_ANALYSIS_FAILED',
        message: '分析节点关系失败',
        details: error.message
      }
    });
  }
});

/**
 * 获取上下文统计信息
 * GET /api/ai/context/stats/:boardId?
 */
router.get('/stats/:boardId?', authenticateToken, async (req, res) => {
  try {
    const { boardId } = req.params;

    // 如果指定了画板ID，验证权限
    if (boardId) {
      const board = await Board.findOne({
        where: { id: boardId, userId: req.user.id }
      });

      if (!board) {
        return res.status(404).json({
          success: false,
          error: { code: 'BOARD_NOT_FOUND', message: '画板不存在或无权限访问' }
        });
      }
    }

    // 获取统计信息
    const stats = await contextService.getContextStatistics(boardId);

    res.json({
      success: true,
      data: stats,
      metadata: {
        scope: boardId ? 'board' : 'user',
        generatedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('获取上下文统计失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'STATS_RETRIEVAL_FAILED',
        message: '获取统计信息失败',
        details: error.message
      }
    });
  }
});

/**
 * 清理过期上下文
 * DELETE /api/ai/context/cleanup
 */
router.delete('/cleanup', authenticateToken, async (req, res) => {
  try {
    const { daysToKeep = 30 } = req.body;

    // 只有管理员可以执行清理操作
    if (!req.user.isAdmin) {
      return res.status(403).json({
        success: false,
        error: { code: 'INSUFFICIENT_PERMISSIONS', message: '权限不足' }
      });
    }

    const deletedCount = await contextService.cleanupExpiredContexts(daysToKeep);

    res.json({
      success: true,
      data: {
        deletedCount,
        daysToKeep
      },
      message: `清理了 ${deletedCount} 条过期上下文记录`
    });

  } catch (error) {
    console.error('清理上下文失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'CONTEXT_CLEANUP_FAILED',
        message: '清理上下文失败',
        details: error.message
      }
    });
  }
});

/**
 * 获取服务状态
 * GET /api/ai/context/status
 */
router.get('/status', authenticateToken, async (req, res) => {
  try {
    const status = await contextService.getServiceStatus();

    res.json({
      success: true,
      data: status,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('获取服务状态失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'STATUS_RETRIEVAL_FAILED',
        message: '获取服务状态失败',
        details: error.message
      }
    });
  }
});

/**
 * 分析节点关系的辅助函数
 * @param {string} cardId - 卡片ID
 * @param {Object} boardData - 画板数据
 * @returns {Object} 关系分析结果
 */
function analyzeNodeRelationships(cardId, boardData) {
  const { cards = [], connections = [] } = boardData;
  
  // 获取当前卡片
  const currentCard = cards.find(c => c.id === cardId);
  if (!currentCard) {
    throw new Error(`卡片不存在: ${cardId}`);
  }

  // 分析连接关系
  const incomingConnections = connections.filter(conn => conn.to === cardId);
  const outgoingConnections = connections.filter(conn => conn.from === cardId);
  
  // 获取相关节点
  const parentNodes = incomingConnections.map(conn => 
    cards.find(c => c.id === conn.from)
  ).filter(Boolean);
  
  const childNodes = outgoingConnections.map(conn => 
    cards.find(c => c.id === conn.to)
  ).filter(Boolean);

  // 获取兄弟节点
  const siblingNodes = [];
  parentNodes.forEach(parent => {
    const parentOutgoing = connections.filter(conn => 
      conn.from === parent.id && conn.to !== cardId
    );
    parentOutgoing.forEach(conn => {
      const sibling = cards.find(c => c.id === conn.to);
      if (sibling && !siblingNodes.find(s => s.id === sibling.id)) {
        siblingNodes.push(sibling);
      }
    });
  });

  // 计算节点深度
  const calculateDepth = (nodeId, visited = new Set()) => {
    if (visited.has(nodeId)) return 0; // 避免循环
    visited.add(nodeId);
    
    const parentConn = connections.find(conn => conn.to === nodeId);
    if (!parentConn) return 0;
    
    return 1 + calculateDepth(parentConn.from, visited);
  };

  const depth = calculateDepth(cardId);

  // 分析连接模式
  const analyzePattern = () => {
    const inCount = incomingConnections.length;
    const outCount = outgoingConnections.length;

    if (inCount === 0 && outCount === 0) return 'isolated';
    if (inCount === 0 && outCount > 0) return 'root';
    if (inCount > 0 && outCount === 0) return 'leaf';
    if (inCount === 1 && outCount === 1) return 'chain';
    if (inCount === 1 && outCount > 1) return 'branch';
    if (inCount > 1 && outCount >= 1) return 'merge';
    return 'complex';
  };

  // 分析节点类型分布
  const analyzeNodeTypes = () => {
    const getNodeType = (node) => node.type || node.aiType || 'unknown';
    
    return {
      current: getNodeType(currentCard),
      parents: parentNodes.map(getNodeType),
      children: childNodes.map(getNodeType),
      siblings: siblingNodes.map(getNodeType)
    };
  };

  return {
    cardId,
    depth,
    connectionPattern: analyzePattern(),
    nodeTypes: analyzeNodeTypes(),
    relationships: {
      hasParents: parentNodes.length > 0,
      hasChildren: childNodes.length > 0,
      hasSiblings: siblingNodes.length > 0,
      parentCount: parentNodes.length,
      childCount: childNodes.length,
      siblingCount: siblingNodes.length,
      isRootNode: parentNodes.length === 0,
      isLeafNode: childNodes.length === 0
    },
    relatedNodes: {
      parents: parentNodes.map(node => ({
        id: node.id,
        title: node.title || '',
        type: node.type || node.aiType || 'unknown',
        hasContent: !!(node.content && node.content.trim())
      })),
      children: childNodes.map(node => ({
        id: node.id,
        title: node.title || '',
        type: node.type || node.aiType || 'unknown',
        hasContent: !!(node.content && node.content.trim())
      })),
      siblings: siblingNodes.map(node => ({
        id: node.id,
        title: node.title || '',
        type: node.type || node.aiType || 'unknown',
        hasContent: !!(node.content && node.content.trim())
      }))
    },
    contextSummary: generateContextSummary(currentCard, parentNodes, childNodes, siblingNodes)
  };
}

/**
 * 生成上下文摘要
 * @param {Object} currentCard - 当前卡片
 * @param {Array} parentNodes - 父节点数组
 * @param {Array} childNodes - 子节点数组
 * @param {Array} siblingNodes - 兄弟节点数组
 * @returns {string} 上下文摘要
 */
function generateContextSummary(currentCard, parentNodes, childNodes, siblingNodes) {
  const parts = [];
  
  // 当前节点描述
  const nodeType = currentCard.type || currentCard.aiType || '节点';
  parts.push(`当前${nodeType}: ${currentCard.title || '无标题'}`);
  
  // 父节点描述
  if (parentNodes.length > 0) {
    const parentTitles = parentNodes.map(p => p.title || '无标题').join('、');
    parts.push(`来源于: ${parentTitles}`);
  }
  
  // 子节点描述
  if (childNodes.length > 0) {
    const childTitles = childNodes.map(c => c.title || '无标题').join('、');
    parts.push(`连接到: ${childTitles}`);
  }
  
  // 兄弟节点描述
  if (siblingNodes.length > 0) {
    parts.push(`同级节点: ${siblingNodes.length}个`);
  }
  
  return parts.join('；');
}

module.exports = router;