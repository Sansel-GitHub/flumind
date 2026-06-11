/**
 * @module aiController.js
 * @description AI 控制器
 *   1. 处理 AI 卡片执行请求
 *   2. 管理画板连接关系（验证、分析、优化）
 *   3. 获取 AI 场景列表
 * @入口 executeAICard()
 * @核心能力 AI 卡片执行与连接管理
 */

const { Board } = require('../models');

async function getScenarios(req, res) {
  try {
    const AIPromptConfig = require('../models/AIPromptConfig');
    const configs = await AIPromptConfig.getAllActive();
    const scenarios = configs.map(config => {
      const creditsCost = config.parameters?.creditsCost || 10;
      return {
        value: config.scenario,
        label: config.scenarioName,
        description: config.systemPrompt.substring(0, 100) + '...',
        creditsCost
      };
    });
    res.json({ success: true, data: scenarios });
  } catch (error) {
    console.error('[AI] 获取场景列表失败:', error);
    res.status(500).json({
      success: false,
      error: { code: 'GET_SCENARIOS_FAILED', message: '获取场景列表失败' }
    });
  }
}

async function executeAICard(req, res) {
  try {
    const { boardId, cardId, prompt, context = {}, cardSnapshot, boardSnapshot, inlineImages, upstreamTextContents, debug } = req.body;
    const userId = req.user.id;

    console.log(`[AI Controller] executeAICard 收到请求: cardId=${cardId}, boardId=${boardId}, prompt=${prompt ? prompt.substring(0, 50) : 'null'}`);

    if (!boardId || !cardId) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_PARAMS', message: '缺少必要参数' }
      });
    }

    const aiCardExecutionService = require('../services/aiCardExecutionService');
    const result = await aiCardExecutionService.executeAICard(boardId, cardId, userId, {
      prompt,
      context,
      includeMemory: true,
      includeRelationships: true,
      cardSnapshot,
      boardSnapshot,
      inlineImages,
      upstreamTextContents,
      debug: debug === true
    });

    if (result.resultType === 'multi-cards') {
      res.json({
        success: true,
        data: {
          resultType: 'multi-cards',
          pendingCards: result.pendingCards,
          pendingConnections: result.pendingConnections || [],
          metadata: result.metadata
        }
      });
    } else if (result.resultType === 'streaming') {
      res.json({
        success: true,
        data: { resultType: 'streaming', metadata: result.metadata }
      });
    } else {
      res.json({
        success: true,
        data: {
          result: result.result,
          resultType: result.resultType || 'text',
          metadata: result.metadata
        }
      });
    }
  } catch (error) {
    console.error('AI 卡片执行失败:', error);
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({
      success: false,
      error: {
        code: error.code || 'AI_CARD_EXECUTION_ERROR',
        message: error.message || 'AI 卡片执行失败'
      }
    });
  }
}

async function validateConnection(req, res) {
  try {
    const { connection, boardId } = req.body;
    const userId = req.user.id;

    if (!connection || !boardId) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_PARAMS', message: '缺少必要参数' }
      });
    }

    const board = await Board.findOne({ where: { id: boardId, userId } });
    if (!board) {
      return res.status(404).json({
        success: false,
        error: { code: 'BOARD_NOT_FOUND', message: '画板不存在或无权限访问' }
      });
    }

    const { cards = [], connections = [] } = board.data;
    const connectionManager = require('../services/connectionManager');
    const validationResult = connectionManager.validateConnection(connection, cards, connections);

    if (validationResult.valid) {
      const cycleCheck = connectionManager.detectCyclicDependencies([...connections, connection], cards);
      res.json({ success: true, data: { valid: true, hasCycles: cycleCheck.hasCycles, cycles: cycleCheck.cycles } });
    } else {
      res.json({ success: true, data: { valid: false, error: validationResult.error } });
    }
  } catch (error) {
    console.error('连接验证失败:', error);
    res.status(500).json({ success: false, error: { code: 'VALIDATION_FAILED', message: error.message } });
  }
}

async function analyzeConnections(req, res) {
  try {
    const { boardId } = req.body;
    const userId = req.user.id;

    if (!boardId) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_PARAMS', message: '缺少画板ID' }
      });
    }

    const board = await Board.findOne({ where: { id: boardId, userId } });
    if (!board) {
      return res.status(404).json({
        success: false,
        error: { code: 'BOARD_NOT_FOUND', message: '画板不存在或无权限访问' }
      });
    }

    const { cards = [], connections = [] } = board.data;
    const connectionManager = require('../services/connectionManager');
    const statistics = connectionManager.generateConnectionStatistics(connections, cards);
    const cycleCheck = connectionManager.detectCyclicDependencies(connections, cards);
    const connectionAnalysis = connections.map(conn => ({
      ...conn,
      dataFlow: connectionManager.analyzeConnectionDataFlow(conn, cards)
    }));

    res.json({
      success: true,
      data: {
        statistics,
        cycles: cycleCheck.cycles,
        connectionAnalysis,
        recommendations: cycleCheck.hasCycles ? ['修复循环依赖'] : ['连接关系正常']
      }
    });
  } catch (error) {
    console.error('连接分析失败:', error);
    res.status(500).json({ success: false, error: { code: 'ANALYSIS_FAILED', message: error.message } });
  }
}

async function getConnectionSuggestions(req, res) {
  try {
    const { cardId } = req.params;
    const { boardId } = req.query;
    const userId = req.user.id;

    if (!cardId || !boardId) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_PARAMS', message: '缺少必要参数' }
      });
    }

    const board = await Board.findOne({ where: { id: boardId, userId } });
    if (!board) {
      return res.status(404).json({
        success: false,
        error: { code: 'BOARD_NOT_FOUND', message: '画板不存在或无权限访问' }
      });
    }

    const { cards = [], connections = [] } = board.data;
    const currentCard = cards.find(c => c.id === cardId);
    if (!currentCard) {
      return res.status(404).json({
        success: false,
        error: { code: 'CARD_NOT_FOUND', message: '卡片不存在' }
      });
    }

    const connectionManager = require('../services/connectionManager');
    const suggestions = connectionManager.getConnectionSuggestions(cardId, cards, connections);

    res.json({
      success: true,
      data: { cardId, cardType: currentCard.aiType || currentCard.type, suggestions: suggestions.slice(0, 10) }
    });
  } catch (error) {
    console.error('获取连接建议失败:', error);
    res.status(500).json({ success: false, error: { code: 'SUGGESTIONS_FAILED', message: error.message } });
  }
}

async function optimizeConnections(req, res) {
  try {
    const { boardId } = req.body;
    const userId = req.user.id;

    if (!boardId) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_PARAMS', message: '缺少画板ID' }
      });
    }

    const board = await Board.findOne({ where: { id: boardId, userId } });
    if (!board) {
      return res.status(404).json({
        success: false,
        error: { code: 'BOARD_NOT_FOUND', message: '画板不存在或无权限访问' }
      });
    }

    const { cards = [], connections = [] } = board.data;
    const connectionManager = require('../services/connectionManager');
    const optimizedConnections = connectionManager.optimizeConnectionLayout(connections, cards);

    const updatedData = { ...board.data, connections: optimizedConnections };
    await board.update({ data: updatedData });

    res.json({
      success: true,
      data: { optimizedConnections, optimizedCount: optimizedConnections.filter(c => c.optimized).length }
    });
  } catch (error) {
    console.error('连接优化失败:', error);
    res.status(500).json({ success: false, error: { code: 'OPTIMIZATION_FAILED', message: error.message } });
  }
}

module.exports = {
  getScenarios,
  executeAICard,
  validateConnection,
  analyzeConnections,
  getConnectionSuggestions,
  optimizeConnections
};
