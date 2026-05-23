/**
 * AI 功能权限验证中间件
 */

const { aiConfig, validateConfig } = require('../config/ai');
const { isAdminUser } = require('../config/admin');

/**
 * 验证用户是否有 AI 功能权限
 * 要求：
 * 1. 用户已登录
 * 2. AI 功能已启用
 * 3. 用户是管理员（只有管理员可以使用 AI 功能）
 */
function requireAIPermission(req, res, next) {
  try {
    // 1. 检查用户是否登录
    const user = req.user;
    
    if (!user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: '请先登录'
        }
      });
    }

    // 2. 本地开发环境：所有登录用户都可以使用 AI 功能
    const isLocalDev = process.env.NODE_ENV === 'development' && 
                       (process.env.AI_DEV_MODE === 'true' || !process.env.AI_DEV_MODE);
    if (isLocalDev) {
      return next();
    }

    // 3. 检查用户是否为管理员（生产环境只有管理员可以使用 AI 功能）
    if (!isAdminUser(user)) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'AI_PERMISSION_DENIED',
          message: 'AI 功能仅对管理员开放'
        }
      });
    }

    // 3. 检查 AI 功能是否启用
    if (!aiConfig.enabled) {
      return res.status(503).json({
        success: false,
        error: {
          code: 'AI_FEATURE_DISABLED',
          message: 'AI 功能暂时不可用'
        }
      });
    }

    // 4. 验证配置完整性
    const configValidation = validateConfig();
    if (!configValidation.valid) {
      console.error('[AI Permission] 配置验证失败:', configValidation.error);
      return res.status(503).json({
        success: false,
        error: {
          code: 'AI_CONFIG_ERROR',
          message: 'AI 服务配置错误'
        }
      });
    }

    // 权限验证通过 - 只有管理员可以使用 AI 功能
    next();
  } catch (error) {
    console.error('[AI Permission] 权限验证失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'PERMISSION_CHECK_ERROR',
        message: '权限验证失败'
      }
    });
  }
}

/**
 * 验证用户是否为管理员（不检查 AI 功能开关）
 */
function requireAdminUser(req, res, next) {
  try {
    const user = req.user;
    
    if (!user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: '请先登录'
        }
      });
    }

    if (!isAdminUser(user)) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'ADMIN_REQUIRED',
          message: '需要管理员权限'
        }
      });
    }

    next();
  } catch (error) {
    console.error('[AI Permission] 管理员验证失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'PERMISSION_CHECK_ERROR',
        message: '权限验证失败'
      }
    });
  }
}

module.exports = {
  requireAIPermission,
  requireAdminUser
};
