/**
 * @module aiErrorHandler.js
 * @description AI 功能专用错误处理中间件
 *   1. 定义 AI 相关错误类型
 *   2. 提供用户友好的错误信息和重试建议
 *   3. 统一 AI 错误的 HTTP 响应格式
 * @入口 aiErrorHandler()
 * @核心能力 AI 错误的分类处理和用户友好提示
 */

class AIError extends Error {
  constructor(message, code, statusCode = 500, retryable = false, metadata = {}) {
    super(message);
    this.name = 'AIError';
    this.code = code;
    this.statusCode = statusCode;
    this.retryable = retryable;
    this.metadata = metadata;
  }
}

class AICardExecutionError extends AIError {
  constructor(message, cardId, boardId = null) {
    super(message, 'AI_CARD_EXECUTION_ERROR', 500, true, { cardId, boardId });
    this.name = 'AICardExecutionError';
  }
}

class ContextCollectionError extends AIError {
  constructor(message, boardId = null) {
    super(message, 'CONTEXT_COLLECTION_ERROR', 500, false, { boardId });
    this.name = 'ContextCollectionError';
  }
}

function aiErrorHandler(error, req, res, next) {
  if (!req.originalUrl.startsWith('/api/ai')) {
    return next(error);
  }

  console.error('[AI Error Handler] 处理 AI 错误:', {
    name: error.name,
    message: error.message,
    code: error.code,
    url: req.originalUrl,
    method: req.method,
    userId: req.user?.id,
    timestamp: new Date().toISOString()
  });

  if (error instanceof AICardExecutionError) {
    return res.status(500).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        retryable: true,
        metadata: { cardId: error.metadata.cardId, boardId: error.metadata.boardId, suggestion: '请检查卡片配置或稍后重试' }
      }
    });
  }

  if (error instanceof ContextCollectionError) {
    return res.status(500).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        retryable: false,
        metadata: { boardId: error.metadata.boardId, suggestion: '上下文收集失败，但不影响基本功能' }
      }
    });
  }

  if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
    return res.status(503).json({
      success: false,
      error: { code: 'AI_SERVICE_UNAVAILABLE', message: 'AI 服务暂时不可用，请稍后重试', retryable: true, retryAfter: 30 }
    });
  }

  if (error.code === 'TIMEOUT' || error.name === 'TimeoutError') {
    return res.status(408).json({
      success: false,
      error: { code: 'AI_REQUEST_TIMEOUT', message: 'AI 请求超时，请稍后重试', retryable: true, retryAfter: 10 }
    });
  }

  if (error instanceof SyntaxError && error.message.includes('JSON')) {
    return res.status(502).json({
      success: false,
      error: { code: 'AI_RESPONSE_FORMAT_ERROR', message: 'AI 服务返回格式错误，请重试', retryable: true }
    });
  }

  if (error instanceof AIError) {
    return res.status(error.statusCode).json({
      success: false,
      error: { code: error.code, message: error.message, retryable: error.retryable, metadata: error.metadata }
    });
  }

  next(error);
}

const createAIError = {
  aiCardExecution: (message, cardId, boardId) => new AICardExecutionError(message, cardId, boardId),
  contextCollection: (message, boardId) => new ContextCollectionError(message, boardId)
};

module.exports = {
  aiErrorHandler,
  AIError,
  AICardExecutionError,
  ContextCollectionError,
  createAIError
};
