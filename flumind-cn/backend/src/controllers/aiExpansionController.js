/**
 * AI 节点追问控制器
 * 处理 AI 节点追问的 HTTP 请求
 */

const aiExpansionService = require('../services/aiExpansionService');
const { Board, AIExpansionLog } = require('../models');

/**
 * 扩展节点（AI 追问）
 * POST /api/ai/expand
 */
async function expandNode(req, res) {
  const startTime = Date.now();
  
  try {
    const { boardId, cardId, question, outputFormat, context } = req.body;
    const userId = req.user.id;
    
    // ========== 输入验证 ==========
    
    // 验证画板 ID
    if (!boardId || typeof boardId !== 'string') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_BOARD_ID',
          message: '缺少画板 ID'
        }
      });
    }
    
    // 验证节点 ID
    if (!cardId || typeof cardId !== 'string') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_CARD_ID',
          message: '缺少节点 ID'
        }
      });
    }
    
    // 验证追问内容
    if (!question || typeof question !== 'string' || question.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'EMPTY_QUESTION',
          message: '追问内容不能为空'
        }
      });
    }
    
    // 验证追问内容长度
    if (question.length > 500) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'QUESTION_TOO_LONG',
          message: '追问内容不能超过 500 字符'
        }
      });
    }
    
    // 验证输出格式
    if (!outputFormat || !['mindmap', 'text'].includes(outputFormat)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_OUTPUT_FORMAT',
          message: '输出格式必须是 mindmap 或 text'
        }
      });
    }
    
    // 验证上下文
    if (!context || typeof context !== 'object') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_CONTEXT',
          message: '缺少上下文信息'
        }
      });
    }
    
    // ========== 权限验证 ==========
    
    // 验证画板是否存在且属于当前用户
    const board = await Board.findOne({
      where: { id: boardId, userId }
    });
    
    if (!board) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'BOARD_NOT_FOUND',
          message: '画板不存在或无权访问'
        }
      });
    }
    
    // 验证是否为 AI 画板（兼容 smallint 类型：0 或 1）
    if (!board.isAIBoard && board.isAIBoard !== 1) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'NOT_AI_BOARD',
          message: '该画板不是 AI 画板，无法使用 AI 追问功能'
        }
      });
    }
    
    // ========== 调用 AI 服务 ==========
    
    console.log(`[AI Expansion Controller] 开始处理 AI 追问`);
    console.log(`[AI Expansion Controller] 用户: ${req.user.email}`);
    console.log(`[AI Expansion Controller] 画板: ${boardId}`);
    console.log(`[AI Expansion Controller] 节点: ${cardId}`);
    console.log(`[AI Expansion Controller] 输出格式: ${outputFormat}`);
    console.log(`[AI Expansion Controller] 追问内容: ${question.substring(0, 50)}...`);
    
    // 调用 AI 扩展服务
    const result = await aiExpansionService.generateExpansion(
      question,
      context,
      outputFormat
    );
    
    // ========== 处理结果 ==========
    
    const duration = Date.now() - startTime;
    
    if (!result.success) {
      // AI 生成失败，记录日志
      await AIExpansionLog.createLog({
        userId,
        boardId,
        cardId,
        question,
        outputFormat,
        contextDepth: context.nodeChain?.length || 0,
        resultCount: 0,
        duration,
        success: false,
        errorMessage: result.error.message
      });
      
      console.error(`[AI Expansion Controller] AI 生成失败: ${result.error.message}`);
      
      return res.status(500).json({
        success: false,
        error: {
          code: result.error.code || 'AI_EXPANSION_FAILED',
          message: result.error.message || 'AI 生成失败，请重试'
        }
      });
    }
    
    // AI 生成成功，记录日志
    const resultCount = result.data.contentBlocks?.length || 0;
    
    await AIExpansionLog.createLog({
      userId,
      boardId,
      cardId,
      question,
      outputFormat,
      contextDepth: context.nodeChain?.length || 0,
      resultCount,
      duration,
      success: true,
      errorMessage: null
    });
    
    console.log(`[AI Expansion Controller] AI 生成成功`);
    console.log(`[AI Expansion Controller] 内容块数量: ${resultCount}`);
    console.log(`[AI Expansion Controller] 耗时: ${duration}ms`);
    
    // 返回成功响应
    res.json({
      success: true,
      data: result.data,
      meta: {
        resultCount,
        duration,
        contextDepth: context.nodeChain?.length || 0
      }
    });
    
  } catch (error) {
    console.error('[AI Expansion Controller] 处理请求失败:', error);
    
    // 记录错误日志
    const duration = Date.now() - startTime;
    
    if (req.body.boardId && req.body.cardId && req.user) {
      try {
        await AIExpansionLog.createLog({
          userId: req.user.id,
          boardId: req.body.boardId,
          cardId: req.body.cardId,
          question: req.body.question || '',
          outputFormat: req.body.outputFormat || 'mindmap',
          contextDepth: req.body.context?.nodeChain?.length || 0,
          resultCount: 0,
          duration,
          success: false,
          errorMessage: error.message
        });
      } catch (logError) {
        console.error('[AI Expansion Controller] 记录日志失败:', logError);
      }
    }
    
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: '服务器内部错误，请重试'
      }
    });
  }
}

/**
 * 获取节点追问历史
 * GET /api/ai/expansion/history
 */
async function getExpansionHistory(req, res) {
  try {
    const userId = req.user.id;
    const { boardId, cardId, limit = 50, offset = 0 } = req.query;
    
    // 构建查询条件
    const options = {
      limit: parseInt(limit),
      offset: parseInt(offset),
      attributes: [
        'id',
        'boardId',
        'cardId',
        'question',
        'outputFormat',
        'resultCount',
        'success',
        'duration',
        'createdAt'
      ]
    };
    
    let logs;
    
    if (cardId) {
      // 获取特定节点的追问历史
      logs = await AIExpansionLog.findByCardId(cardId, options);
    } else if (boardId) {
      // 获取特定画板的追问历史
      logs = await AIExpansionLog.findByBoardId(boardId, options);
    } else {
      // 获取用户的所有追问历史
      logs = await AIExpansionLog.findByUserId(userId, options);
    }
    
    res.json({
      success: true,
      data: logs,
      meta: {
        count: logs.length,
        limit: parseInt(limit),
        offset: parseInt(offset)
      }
    });
    
  } catch (error) {
    console.error('[AI Expansion Controller] 获取历史失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: '获取历史失败'
      }
    });
  }
}

/**
 * 获取追问统计信息
 * GET /api/ai/expansion/stats
 */
async function getExpansionStats(req, res) {
  try {
    const userId = req.user.id;
    const { boardId, startDate, endDate } = req.query;
    
    const stats = await AIExpansionLog.getStats({
      userId,
      boardId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined
    });
    
    res.json({
      success: true,
      data: stats
    });
    
  } catch (error) {
    console.error('[AI Expansion Controller] 获取统计失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: '获取统计失败'
      }
    });
  }
}

module.exports = {
  expandNode,
  getExpansionHistory,
  getExpansionStats
};
