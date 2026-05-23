/**
 * 七牛云存储配置
 * 用于图片上传和 CDN 加速
 */

require('dotenv').config();

// 七牛云配置
const qiniuConfig = {
  // AccessKey
  accessKey: process.env.QINIU_ACCESS_KEY || '',
  
  // SecretKey
  secretKey: process.env.QINIU_SECRET_KEY || '',
  
  // 存储空间名称
  bucket: process.env.QINIU_BUCKET || '',
  
  // CDN 域名（包含协议）
  cdnDomain: process.env.QINIU_CDN_DOMAIN || '',
  
  // 存储区域
  // z0: 华东-浙江, z1: 华北-河北, z2: 华南-广东
  // na0: 北美, as0: 东南亚
  zone: process.env.QINIU_ZONE || 'z2',
  
  // 上传 Token 有效期（秒）
  tokenExpires: 3600, // 1小时
  
  // 允许的文件类型
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
  
  // 单文件最大大小（字节）
  maxFileSize: 10 * 1024 * 1024 // 10MB
};

// 存储配额配置
const storageQuotaConfig = {
  // 免费用户配额（字节）
  freeUserQuota: parseInt(process.env.STORAGE_QUOTA_FREE) || 50 * 1024 * 1024, // 50MB
  
  // 会员用户配额（字节）
  premiumUserQuota: parseInt(process.env.STORAGE_QUOTA_PREMIUM) || 5 * 1024 * 1024 * 1024, // 5GB
  
  // 警告阈值（百分比）
  warningThreshold: 80
};

/**
 * 验证七牛云配置是否完整
 * @returns {{ valid: boolean, missing: string[] }}
 */
function validateQiniuConfig() {
  const required = ['accessKey', 'secretKey', 'bucket', 'cdnDomain'];
  const missing = required.filter(key => !qiniuConfig[key]);
  
  return {
    valid: missing.length === 0,
    missing
  };
}

/**
 * 检查七牛云是否可用
 * @returns {boolean}
 */
function isQiniuEnabled() {
  const { valid } = validateQiniuConfig();
  return valid;
}

/**
 * 获取区域配置
 * @returns {string} 区域标识
 */
function getZone() {
  return qiniuConfig.zone;
}

/**
 * 格式化文件大小
 * @param {number} bytes - 字节数
 * @returns {string} 格式化后的大小
 */
function formatFileSize(bytes) {
  if (bytes === 0) return '0 B';
  
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const k = 1024;
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + units[i];
}

module.exports = {
  qiniuConfig,
  storageQuotaConfig,
  validateQiniuConfig,
  isQiniuEnabled,
  getZone,
  formatFileSize
};
