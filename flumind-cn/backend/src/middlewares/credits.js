/**
 * 积分检查中间件
 * 处理 AI 操作的积分验证和扣除
 * 
 * 需求：4.1, 4.2
 * 
 * 更新：支持从数据库读取场景的积分消耗配置
 */

const creditsService = require('../services/creditsService');
const AIPromptConfig = require('../models/AIPromptConfig');

// AI 操作成本配置（积分）- 作为后备默认值
const AI_OPERATION_COSTS = {
  '/api/ai/canvas': 10,           // AI 画板生成
  '/api/ai/optimize': 10,          // AI 优化
  '/api/ai/expand': 10,            // AI 节点扩展
  '/api/ai/mindmap': 10,           // AI 思维导图生成
};

/**
 * AI 积分检查中间件
 * 在 AI 操作前检查并扣除积分
 * 支持从数据库读取场景的积分消耗配置
 */
async function checkAICredits(req, res, next) {
  try {
    // 本地开发环境跳过积分检查
    if (process.env.NODE_ENV === 'development' || process.env.SKIP_CREDITS_CHECK === 'true') {
      return next();
    }

    // 确保用户已认证
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'NOT_AUTHENTICATED',
          message: '需要登录'
        }
      });
    }

    const userId = req.user.id;
    const operation = req.path; // 例如：'/api/ai/generate'
    const scenario = req.body.scenario; // 从请求体中获取场景标识

    // 获取操作成本
    let cost;
    
    // 如果请求中包含场景标识，从数据库读取该场景的积分消耗
    if (scenario) {
      try {
        cost = await AIPromptConfig.getCreditsCost(scenario);
        console.log(`[Credits] 场景 ${scenario} 积分消耗: ${cost}`);
      } catch (error) {
        console.error(`[Credits] 获取场景 ${scenario} 积分消耗失败，使用默认值:`, error);
        cost = AI_OPERATION_COSTS[operation] || 10;
      }
    } else {
      // 没有场景标识，使用路径映射的默认值
      cost = AI_OPERATION_COSTS[operation] || 10;
    }

    // 检查积分是否足够
    const check = await creditsService.checkCredits(userId, cost);

    if (!check.sufficient) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'INSUFFICIENT_CREDITS',
          message: '今日积分额度已用完',
          details: {
            currentCredits: check.currentCredits,
            required: check.required,
            suggestion: '升级会员可获得更多积分'
          }
        }
      });
    }

    // 扣除积分
    const result = await creditsService.deductCredits(userId, cost, scenario || operation);

    // 将剩余积分信息添加到请求对象
    req.creditsInfo = {
      cost,
      scenario: scenario || operation,
      remainingCredits: result.remainingCredits
    };

    next();
  } catch (error) {
    console.error('[Middleware] AI 积分检查失败:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'CREDITS_CHECK_ERROR',
        message: '积分检查过程中发生错误'
      }
    });
  }
}

/**
 * 创建自定义成本的积分检查中间件
 * @param {number} cost - 操作成本（积分）
 * @returns {Function} Express 中间件
 */
function checkCreditsWithCost(cost) {
  return async (req, res, next) => {
    try {
      // 本地开发环境跳过积分检查
      if (process.env.NODE_ENV === 'development' || process.env.SKIP_CREDITS_CHECK === 'true') {
        return next();
      }

      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'NOT_AUTHENTICATED',
            message: '需要登录'
          }
        });
      }

      const userId = req.user.id;
      const operation = req.path;

      // 检查积分
      const check = await creditsService.checkCredits(userId, cost);

      if (!check.sufficient) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'INSUFFICIENT_CREDITS',
            message: '今日积分额度已用完',
            details: {
              currentCredits: check.currentCredits,
              required: check.required,
              suggestion: '升级会员可获得更多积分'
            }
          }
        });
      }

      // 扣除积分
      const result = await creditsService.deductCredits(userId, cost, operation);

      req.creditsInfo = {
        cost,
        remainingCredits: result.remainingCredits
      };

      next();
    } catch (error) {
      console.error('[Middleware] 积分检查失败:', error);
      return res.status(500).json({
        success: false,
        error: {
          code: 'CREDITS_CHECK_ERROR',
          message: '积分检查过程中发生错误'
        }
      });
    }
  };
}

/**
 * 仅检查积分但不扣除（用于预检查）
 */
async function checkCreditsOnly(req, res, next) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'NOT_AUTHENTICATED',
          message: '需要登录'
        }
      });
    }

    const userId = req.user.id;
    const operation = req.path;
    const cost = AI_OPERATION_COSTS[operation] || 10;

    // 只检查，不扣除
    const check = await creditsService.checkCredits(userId, cost);

    req.creditsInfo = {
      cost,
      currentCredits: check.currentCredits,
      sufficient: check.sufficient
    };

    next();
  } catch (error) {
    console.error('[Middleware] 积分检查失败:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'CREDITS_CHECK_ERROR',
        message: '积分检查过程中发生错误'
      }
    });
  }
}

/**
 * 更新 AI 操作成本配置
 * @param {string} operation - 操作路径
 * @param {number} cost - 成本（积分）
 */
function updateOperationCost(operation, cost) {
  AI_OPERATION_COSTS[operation] = cost;
  console.log(`[Credits] 更新操作成本: ${operation} = ${cost} 积分`);
}

/**
 * 获取所有操作成本配置
 * @returns {Object}
 */
function getOperationCosts() {
  return { ...AI_OPERATION_COSTS };
}

module.exports = {
  checkAICredits,
  checkCreditsWithCost,
  checkCreditsOnly,
  updateOperationCost,
  getOperationCosts,
  AI_OPERATION_COSTS
};
