/**
 * 管理员配置
 * 统一管理管理员权限判断逻辑
 */

require('dotenv').config();

/**
 * 管理员邮箱列表
 * 从环境变量读取，支持多个管理员（逗号分隔）
 */
const adminEmails = (process.env.ADMIN_EMAILS || 'sansel@zhiyubrand.com')
  .split(',')
  .map(email => email.trim().toLowerCase())
  .filter(email => email.length > 0);

console.log('[Admin Config] 管理员邮箱列表:', adminEmails);

/**
 * 检查邮箱是否为管理员
 * @param {string} email - 用户邮箱
 * @returns {boolean}
 */
function isAdmin(email) {
  if (!email) return false;
  return adminEmails.includes(email.toLowerCase());
}

/**
 * 检查用户对象是否为管理员
 * @param {Object} user - 用户对象（必须包含 email 字段）
 * @returns {boolean}
 */
function isAdminUser(user) {
  return user && isAdmin(user.email);
}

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

module.exports = {
  adminEmails,
  isAdmin,
  isAdminUser,
  requireAdmin
};
