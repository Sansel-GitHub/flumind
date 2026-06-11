/**
 * 认证中间件（本地版）
 * 自动注入本地用户，无需登录
 */

const { User } = require('../models');

const LOCAL_EMAIL = 'local@flumind.local';
const LOCAL_USER_ID = process.env.LOCAL_USER_ID || '00000000-0000-0000-0000-000000000001';

async function authenticateToken(req, res, next) {
  try {
    let user = await User.findOne({ where: { email: LOCAL_EMAIL } });
    if (!user) {
      user = await User.create({
        id: LOCAL_USER_ID,
        email: LOCAL_EMAIL,
        passwordHash: 'no-password-needed',
        name: '本地用户',
      });
    }
    req.user = user;
    next();
  } catch (error) {
    console.error('[authenticateToken] 认证错误:', error.message);
    return res.status(500).json({
      success: false,
      error: { code: 'AUTH_ERROR', message: '认证过程中发生错误' },
    });
  }
}

async function optionalAuth(req, res, next) {
  req.user = null;
  try {
    req.user = await User.findOne({ where: { email: LOCAL_EMAIL } }) || null;
  } catch (_) {}
  next();
}

function requireOwnership(Model, paramName = 'id', foreignKey = 'userId') {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false, error: { code: 'NOT_AUTHENTICATED', message: '需要登录' },
      });
    }
    const resourceId = req.params[paramName];
    if (!resourceId) {
      return res.status(400).json({
        success: false, error: { code: 'MISSING_RESOURCE_ID', message: '缺少资源ID' },
      });
    }
    const resource = await Model.findByPk(resourceId);
    if (!resource) {
      return res.status(404).json({
        success: false, error: { code: 'RESOURCE_NOT_FOUND', message: '资源不存在' },
      });
    }
    if (resource[foreignKey] !== req.user.id) {
      return res.status(403).json({
        success: false, error: { code: 'ACCESS_DENIED', message: '无权访问此资源' },
      });
    }
    req.resource = resource;
    next();
  };
}

function createUserRateLimit(maxRequests = 100, windowMs = 15 * 60 * 1000) {
  const userRequests = new Map();
  return (req, res, next) => {
    const userId = req.user?.id || 'anonymous';
    const now = Date.now();
    const windowStart = now - windowMs;
    if (!userRequests.has(userId)) userRequests.set(userId, []);
    const requests = userRequests.get(userId);
    const validRequests = requests.filter(ts => ts > windowStart);
    userRequests.set(userId, validRequests);
    if (validRequests.length >= maxRequests) {
      return res.status(429).json({
        success: false,
        error: { code: 'RATE_LIMIT_EXCEEDED', message: '请求过于频繁，请稍后再试' },
      });
    }
    validRequests.push(now);
    next();
  };
}

module.exports = { authenticateToken, optionalAuth, requireOwnership, createUserRateLimit };
