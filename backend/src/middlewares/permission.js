/**
 * 权限中间件
 * 统一管理各种权限验证逻辑
 */

const { isAdminUser } = require('../config/admin');

/**
 * 管理员权限中间件
 * 要求用户必须是管理员才能访问
 */
function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'NOT_AUTHENTICATED',
        message: '需要登录'
      }
    });
  }

  if (!isAdminUser(req.user)) {
    return res.status(403).json({
      success: false,
      error: {
        code: 'ADMIN_REQUIRED',
        message: '需要管理员权限'
      }
    });
  }

  next();
}

/**
 * AI 功能权限中间件
 * 只有管理员可以使用 AI 功能
 */
function requireAIPermission(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'NOT_AUTHENTICATED',
        message: '请先登录'
      }
    });
  }

  if (!isAdminUser(req.user)) {
    return res.status(403).json({
      success: false,
      error: {
        code: 'AI_PERMISSION_DENIED',
        message: 'AI 功能仅对管理员开放'
      }
    });
  }

  next();
}

module.exports = {
  requireAdmin,
  requireAIPermission
};
