/**
 * JWT 配置和工具函数
 * 处理 JSON Web Token 的生成、验证和管理
 */

const jwt = require('jsonwebtoken');
require('dotenv').config();

// JWT 配置
const JWT_CONFIG = {
  secret: process.env.JWT_SECRET || 'fallback-secret-key-change-in-production',
  expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  issuer: 'flumind-china',
  audience: 'flumind-users'
};

/**
 * 生成 JWT 令牌
 * @param {Object} payload - 要编码的用户信息
 * @param {Object} options - 可选的 JWT 选项
 * @returns {string} JWT 令牌
 */
function generateToken(payload, options = {}) {
  const defaultOptions = {
    expiresIn: JWT_CONFIG.expiresIn,
    issuer: JWT_CONFIG.issuer,
    audience: JWT_CONFIG.audience
  };

  const jwtOptions = { ...defaultOptions, ...options };

  try {
    return jwt.sign(payload, JWT_CONFIG.secret, jwtOptions);
  } catch (error) {
    console.error('JWT 令牌生成失败:', error);
    throw new Error('令牌生成失败');
  }
}

/**
 * 验证 JWT 令牌
 * @param {string} token - 要验证的令牌
 * @returns {Object} 解码后的用户信息
 */
function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_CONFIG.secret, {
      issuer: JWT_CONFIG.issuer,
      audience: JWT_CONFIG.audience
    });
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new Error('令牌已过期');
    } else if (error.name === 'JsonWebTokenError') {
      throw new Error('无效的令牌');
    } else if (error.name === 'NotBeforeError') {
      throw new Error('令牌尚未生效');
    } else {
      console.error('JWT 令牌验证失败:', error);
      throw new Error('令牌验证失败');
    }
  }
}

/**
 * 解码 JWT 令牌（不验证签名）
 * @param {string} token - 要解码的令牌
 * @returns {Object} 解码后的令牌信息
 */
function decodeToken(token) {
  try {
    return jwt.decode(token, { complete: true });
  } catch (error) {
    console.error('JWT 令牌解码失败:', error);
    throw new Error('令牌解码失败');
  }
}

/**
 * 检查令牌是否即将过期
 * @param {string} token - 要检查的令牌
 * @param {number} thresholdMinutes - 过期阈值（分钟）
 * @returns {boolean} 是否即将过期
 */
function isTokenExpiringSoon(token, thresholdMinutes = 30) {
  try {
    const decoded = decodeToken(token);
    const now = Math.floor(Date.now() / 1000);
    const threshold = thresholdMinutes * 60;
    
    return decoded.payload.exp - now < threshold;
  } catch (error) {
    return true; // 如果无法解码，认为需要刷新
  }
}

/**
 * 生成刷新令牌
 * @param {Object} payload - 用户信息
 * @returns {string} 刷新令牌
 */
function generateRefreshToken(payload) {
  return generateToken(payload, {
    expiresIn: '30d' // 刷新令牌有效期更长
  });
}

/**
 * 从请求头中提取令牌
 * @param {Object} req - Express 请求对象
 * @returns {string|null} 提取的令牌
 */
function extractTokenFromRequest(req) {
  // 从 Authorization 头中提取
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }

  // 从查询参数中提取（用于某些特殊场景）
  if (req.query.token) {
    return req.query.token;
  }

  // 从 Cookie 中提取（如果使用 Cookie 存储）
  if (req.cookies && req.cookies.token) {
    return req.cookies.token;
  }

  return null;
}

/**
 * 创建用户令牌载荷
 * @param {Object} user - 用户对象
 * @returns {Object} 令牌载荷
 */
function createUserPayload(user) {
  return {
    id: user.id,
    email: user.email,
    isPremium: user.isPremium,
    premiumExpiresAt: user.premiumExpiresAt
  };
}

/**
 * 生成完整的认证响应
 * @param {Object} user - 用户对象
 * @returns {Object} 包含令牌和用户信息的响应
 */
function generateAuthResponse(user) {
  const payload = createUserPayload(user);
  const accessToken = generateToken(payload);
  const refreshToken = generateRefreshToken({ id: user.id });

  return {
    user: user.toSafeJSON ? user.toSafeJSON() : payload,
    accessToken,
    refreshToken,
    expiresIn: JWT_CONFIG.expiresIn
  };
}

module.exports = {
  JWT_CONFIG,
  generateToken,
  verifyToken,
  decodeToken,
  isTokenExpiringSoon,
  generateRefreshToken,
  extractTokenFromRequest,
  createUserPayload,
  generateAuthResponse
};