/**
 * 加密和安全工具函数
 * 提供密码加密、随机字符串生成等功能
 */

const bcrypt = require('bcryptjs');
const crypto = require('crypto');

/**
 * 密码加密配置
 */
const BCRYPT_CONFIG = {
  saltRounds: 12 // 加密强度，12 是推荐值
};

/**
 * 加密密码
 * @param {string} password - 原始密码
 * @returns {Promise<string>} 加密后的密码哈希
 */
async function hashPassword(password) {
  try {
    if (!password || typeof password !== 'string') {
      throw new Error('密码必须是非空字符串');
    }

    if (password.length < 6) {
      throw new Error('密码长度至少为 6 个字符');
    }

    return await bcrypt.hash(password, BCRYPT_CONFIG.saltRounds);
  } catch (error) {
    console.error('密码加密失败:', error);
    throw error;
  }
}

/**
 * 验证密码
 * @param {string} password - 原始密码
 * @param {string} hash - 存储的密码哈希
 * @returns {Promise<boolean>} 密码是否匹配
 */
async function verifyPassword(password, hash) {
  try {
    if (!password || !hash) {
      return false;
    }

    return await bcrypt.compare(password, hash);
  } catch (error) {
    console.error('密码验证失败:', error);
    return false;
  }
}

/**
 * 生成随机字符串
 * @param {number} length - 字符串长度
 * @param {string} charset - 字符集
 * @returns {string} 随机字符串
 */
function generateRandomString(length = 32, charset = 'hex') {
  try {
    const buffer = crypto.randomBytes(Math.ceil(length / 2));
    
    switch (charset) {
      case 'hex':
        return buffer.toString('hex').substring(0, length);
      case 'base64':
        return buffer.toString('base64').substring(0, length);
      case 'alphanumeric':
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        let result = '';
        for (let i = 0; i < length; i++) {
          result += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return result;
      default:
        return buffer.toString('hex').substring(0, length);
    }
  } catch (error) {
    console.error('随机字符串生成失败:', error);
    throw new Error('随机字符串生成失败');
  }
}

/**
 * 生成安全的随机令牌
 * @param {number} length - 令牌长度
 * @returns {string} 随机令牌
 */
function generateSecureToken(length = 64) {
  return generateRandomString(length, 'hex');
}

/**
 * 生成 UUID v4
 * @returns {string} UUID 字符串
 */
function generateUUID() {
  return crypto.randomUUID();
}

/**
 * 创建 HMAC 签名
 * @param {string} data - 要签名的数据
 * @param {string} secret - 签名密钥
 * @param {string} algorithm - 哈希算法
 * @returns {string} HMAC 签名
 */
function createHMAC(data, secret, algorithm = 'sha256') {
  try {
    return crypto
      .createHmac(algorithm, secret)
      .update(data)
      .digest('hex');
  } catch (error) {
    console.error('HMAC 签名创建失败:', error);
    throw new Error('签名创建失败');
  }
}

/**
 * 验证 HMAC 签名
 * @param {string} data - 原始数据
 * @param {string} signature - 要验证的签名
 * @param {string} secret - 签名密钥
 * @param {string} algorithm - 哈希算法
 * @returns {boolean} 签名是否有效
 */
function verifyHMAC(data, signature, secret, algorithm = 'sha256') {
  try {
    const expectedSignature = createHMAC(data, secret, algorithm);
    return crypto.timingSafeEqual(
      Buffer.from(signature, 'hex'),
      Buffer.from(expectedSignature, 'hex')
    );
  } catch (error) {
    console.error('HMAC 签名验证失败:', error);
    return false;
  }
}

/**
 * 创建 SHA256 哈希
 * @param {string} data - 要哈希的数据
 * @returns {string} 哈希值
 */
function createSHA256Hash(data) {
  try {
    return crypto
      .createHash('sha256')
      .update(data)
      .digest('hex');
  } catch (error) {
    console.error('SHA256 哈希创建失败:', error);
    throw new Error('哈希创建失败');
  }
}

/**
 * 加密数据（AES-256-GCM）
 * @param {string} text - 要加密的文本
 * @param {string} key - 加密密钥
 * @returns {Object} 包含加密数据和 IV 的对象
 */
function encryptData(text, key) {
  try {
    const algorithm = 'aes-256-gcm';
    const iv = crypto.randomBytes(16);
    const keyBuffer = crypto.scryptSync(key, 'salt', 32);
    
    const cipher = crypto.createCipher(algorithm, keyBuffer, iv);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();
    
    return {
      encrypted,
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex')
    };
  } catch (error) {
    console.error('数据加密失败:', error);
    throw new Error('数据加密失败');
  }
}

/**
 * 解密数据（AES-256-GCM）
 * @param {Object} encryptedData - 加密数据对象
 * @param {string} key - 解密密钥
 * @returns {string} 解密后的文本
 */
function decryptData(encryptedData, key) {
  try {
    const algorithm = 'aes-256-gcm';
    const { encrypted, iv, authTag } = encryptedData;
    const keyBuffer = crypto.scryptSync(key, 'salt', 32);
    
    const decipher = crypto.createDecipher(algorithm, keyBuffer, Buffer.from(iv, 'hex'));
    decipher.setAuthTag(Buffer.from(authTag, 'hex'));
    
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (error) {
    console.error('数据解密失败:', error);
    throw new Error('数据解密失败');
  }
}

/**
 * 验证密码强度
 * @param {string} password - 要验证的密码
 * @returns {Object} 验证结果
 */
function validatePasswordStrength(password) {
  const result = {
    isValid: true,
    score: 0,
    feedback: []
  };

  if (!password) {
    result.isValid = false;
    result.feedback.push('密码不能为空');
    return result;
  }

  // 长度检查
  if (password.length < 8) {
    result.isValid = false;
    result.feedback.push('密码长度至少为 8 个字符');
  } else if (password.length >= 12) {
    result.score += 2;
  } else {
    result.score += 1;
  }

  // 包含小写字母
  if (/[a-z]/.test(password)) {
    result.score += 1;
  } else {
    result.feedback.push('密码应包含小写字母');
  }

  // 包含大写字母
  if (/[A-Z]/.test(password)) {
    result.score += 1;
  } else {
    result.feedback.push('密码应包含大写字母');
  }

  // 包含数字
  if (/\d/.test(password)) {
    result.score += 1;
  } else {
    result.feedback.push('密码应包含数字');
  }

  // 包含特殊字符
  if (/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
    result.score += 2;
  } else {
    result.feedback.push('密码应包含特殊字符');
  }

  // 检查常见弱密码
  const commonPasswords = ['password', '123456', 'qwerty', 'admin'];
  if (commonPasswords.includes(password.toLowerCase())) {
    result.isValid = false;
    result.score = 0;
    result.feedback.push('不能使用常见的弱密码');
  }

  return result;
}

module.exports = {
  hashPassword,
  verifyPassword,
  generateRandomString,
  generateSecureToken,
  generateUUID,
  createHMAC,
  verifyHMAC,
  createSHA256Hash,
  encryptData,
  decryptData,
  validatePasswordStrength,
  BCRYPT_CONFIG
};