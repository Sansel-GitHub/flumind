/**
 * 管理员权限验证中间件
 */

const { isAdmin } = require('../config/ai');

/**
 * 验证用户是否为管理员
 */
function requireAdmin(req, res, next) {
  try {
    // 检查用户是否已登录
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: '请先登录'
        }
      });
    }
    
    // 检查用户是否为管理员
    if (!isAdmin(req.user.email)) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: '需要管理员权限'
        }
      });
    }
    
    // 通过验证
    next();
  } catch (error) {
    console.error('[Admin Middleware] 验证失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: '权限验证失败'
      }
    });
  }
}

module.exports = {
  requireAdmin
};
