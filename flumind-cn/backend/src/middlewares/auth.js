/**
 * 认证中间件
 * 处理 JWT 令牌验证和用户身份认证
 */

const { verifyToken, extractTokenFromRequest } = require('../config/jwt');
const { User } = require('../models');

/**
 * JWT 令牌验证中间件
 * 验证请求中的 JWT 令牌并将用户信息添加到 req.user
 */
async function authenticateToken(req, res, next) {
  try {
    // 提取令牌
    const token = extractTokenFromRequest(req);
    
    console.log('[authenticateToken] 请求路径:', req.path);
    console.log('[authenticateToken] Token存在:', !!token);
    
    if (!token) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'NO_TOKEN',
          message: '缺少认证令牌'
        }
      });
    }

    // 验证令牌
    let decoded;
    try {
      decoded = verifyToken(token);
      console.log('[authenticateToken] Token验证成功, 用户ID:', decoded.id);
    } catch (error) {
      console.log('[authenticateToken] Token验证失败:', error.message);
      return res.status(403).json({
        success: false,
        error: {
          code: 'INVALID_TOKEN',
          message: error.message || '无效的认证令牌'
        }
      });
    }

    // 查找用户
    const user = await User.findByPk(decoded.id);
    if (!user) {
      console.log('[authenticateToken] 用户不存在:', decoded.id);
      return res.status(403).json({
        success: false,
        error: {
          code: 'USER_NOT_FOUND',
          message: '用户不存在'
        }
      });
    }

    console.log('[authenticateToken] 用户验证成功:', user.email);

    // 将用户信息添加到请求对象
    req.user = user;
    req.token = token;
    
    next();
  } catch (error) {
    console.error('[authenticateToken] 认证中间件错误:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'AUTH_ERROR',
        message: '认证过程中发生错误'
      }
    });
  }
}

/**
 * 可选认证中间件
 * 如果提供了令牌则验证，否则继续执行（用于可选登录的接口）
 */
async function optionalAuth(req, res, next) {
  try {
    const token = extractTokenFromRequest(req);
    
    if (!token) {
      // 没有令牌，继续执行但不设置用户信息
      req.user = null;
      return next();
    }

    // 有令牌，尝试验证
    try {
      const decoded = verifyToken(token);
      const user = await User.findByPk(decoded.id);
      
      req.user = user || null;
      req.token = token;
    } catch (error) {
      // 令牌无效，但不阻止请求继续
      req.user = null;
    }
    
    next();
  } catch (error) {
    console.error('可选认证中间件错误:', error);
    req.user = null;
    next();
  }
}

/**
 * 会员权限验证中间件
 * 验证用户是否为有效会员
 */
function requirePremium(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'NOT_AUTHENTICATED',
        message: '需要登录'
      }
    });
  }

  if (!req.user.isValidPremium()) {
    return res.status(403).json({
      success: false,
      error: {
        code: 'PREMIUM_REQUIRED',
        message: '需要会员权限',
        details: {
          isPremium: req.user.isPremium,
          premiumExpiresAt: req.user.premiumExpiresAt
        }
      }
    });
  }

  next();
}

/**
 * 资源所有权验证中间件工厂
 * 创建验证用户是否拥有特定资源的中间件
 */
function requireOwnership(Model, paramName = 'id', foreignKey = 'userId') {
  return async (req, res, next) => {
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

      const resourceId = req.params[paramName];
      if (!resourceId) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'MISSING_RESOURCE_ID',
            message: '缺少资源ID'
          }
        });
      }

      // 查找资源
      const resource = await Model.findByPk(resourceId);
      if (!resource) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'RESOURCE_NOT_FOUND',
            message: '资源不存在'
          }
        });
      }

      // 检查所有权
      if (resource[foreignKey] !== req.user.id) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'ACCESS_DENIED',
            message: '无权访问此资源'
          }
        });
      }

      // 将资源添加到请求对象
      req.resource = resource;
      next();
    } catch (error) {
      console.error('资源所有权验证错误:', error);
      return res.status(500).json({
        success: false,
        error: {
          code: 'OWNERSHIP_CHECK_ERROR',
          message: '权限验证过程中发生错误'
        }
      });
    }
  };
}

/**
 * 管理员权限验证中间件
 * 验证用户是否为管理员（通过邮箱判断）
 */
function requireAdmin(req, res, next) {
  if (!req.user) {
    console.log('[requireAdmin] 用户未登录');
    return res.status(401).json({
      success: false,
      error: {
        code: 'NOT_AUTHENTICATED',
        message: '需要登录'
      }
    });
  }

  // 从环境变量读取管理员邮箱列表
  const adminEmails = (process.env.AI_ADMIN_EMAILS || process.env.ADMIN_EMAILS || 'sansel@zhiyubrand.com')
    .split(',')
    .map(email => email.trim().toLowerCase());

  console.log('[requireAdmin] 用户邮箱:', req.user.email);
  console.log('[requireAdmin] 管理员邮箱列表:', adminEmails);

  // 检查用户邮箱是否在管理员列表中
  const isAdmin = adminEmails.includes(req.user.email.toLowerCase());

  console.log('[requireAdmin] 是否为管理员:', isAdmin);

  if (!isAdmin) {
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
 * 速率限制中间件（基于用户）
 * 限制每个用户的请求频率
 */
function createUserRateLimit(maxRequests = 100, windowMs = 15 * 60 * 1000) {
  const userRequests = new Map();

  return (req, res, next) => {
    if (!req.user) {
      return next(); // 未认证用户不受此限制
    }

    const userId = req.user.id;
    const now = Date.now();
    const windowStart = now - windowMs;

    // 获取用户的请求记录
    if (!userRequests.has(userId)) {
      userRequests.set(userId, []);
    }

    const requests = userRequests.get(userId);
    
    // 清理过期的请求记录
    const validRequests = requests.filter(timestamp => timestamp > windowStart);
    userRequests.set(userId, validRequests);

    // 检查是否超过限制
    if (validRequests.length >= maxRequests) {
      return res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: '请求过于频繁，请稍后再试',
          details: {
            limit: maxRequests,
            windowMs,
            retryAfter: Math.ceil((validRequests[0] + windowMs - now) / 1000)
          }
        }
      });
    }

    // 记录当前请求
    validRequests.push(now);
    next();
  };
}

module.exports = {
  authenticateToken,
  optionalAuth,
  requirePremium,
  requireOwnership,
  requireAdmin,
  createUserRateLimit
};