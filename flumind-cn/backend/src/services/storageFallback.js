/**
 * 存储服务降级管理
 * 当七牛云服务不可用时，自动切换到本地存储
 */

const { isQiniuEnabled } = require('../config/qiniu');
const { generateFileUrl, STORAGE_CONFIG } = require('./fileStorage');

// 降级状态
let fallbackState = {
  isInFallbackMode: false,
  fallbackReason: null,
  fallbackStartTime: null,
  lastHealthCheck: null,
  healthCheckInterval: null
};

// 健康检查间隔（毫秒）
const HEALTH_CHECK_INTERVAL = 60 * 1000; // 1分钟

/**
 * 检查是否应该使用降级模式
 * @returns {{ useFallback: boolean, reason: string | null }}
 */
function checkFallbackStatus() {
  // 检查七牛云配置
  if (!isQiniuEnabled()) {
    return {
      useFallback: true,
      reason: 'QINIU_CONFIG_INVALID'
    };
  }

  // 检查是否在降级模式中
  if (fallbackState.isInFallbackMode) {
    return {
      useFallback: true,
      reason: fallbackState.fallbackReason
    };
  }

  return {
    useFallback: false,
    reason: null
  };
}

/**
 * 进入降级模式
 * @param {string} reason - 降级原因
 */
function enterFallbackMode(reason) {
  if (!fallbackState.isInFallbackMode) {
    fallbackState.isInFallbackMode = true;
    fallbackState.fallbackReason = reason;
    fallbackState.fallbackStartTime = new Date();
    
    console.warn(`[StorageFallback] ⚠️ 进入降级模式: ${reason}`);
    console.warn(`[StorageFallback] 将使用本地存储作为备用方案`);
    
    // 启动健康检查
    startHealthCheck();
  }
}

/**
 * 退出降级模式
 */
function exitFallbackMode() {
  if (fallbackState.isInFallbackMode) {
    const duration = Date.now() - fallbackState.fallbackStartTime.getTime();
    
    console.log(`[StorageFallback] ✅ 退出降级模式，持续时间: ${Math.round(duration / 1000)}秒`);
    
    fallbackState.isInFallbackMode = false;
    fallbackState.fallbackReason = null;
    fallbackState.fallbackStartTime = null;
    
    // 停止健康检查
    stopHealthCheck();
  }
}

/**
 * 启动健康检查
 */
function startHealthCheck() {
  if (fallbackState.healthCheckInterval) {
    return; // 已经在运行
  }
  
  console.log('[StorageFallback] 启动七牛云健康检查...');
  
  fallbackState.healthCheckInterval = setInterval(async () => {
    await performHealthCheck();
  }, HEALTH_CHECK_INTERVAL);
}

/**
 * 停止健康检查
 */
function stopHealthCheck() {
  if (fallbackState.healthCheckInterval) {
    clearInterval(fallbackState.healthCheckInterval);
    fallbackState.healthCheckInterval = null;
    console.log('[StorageFallback] 停止健康检查');
  }
}

/**
 * 执行健康检查
 */
async function performHealthCheck() {
  fallbackState.lastHealthCheck = new Date();
  
  // 检查七牛云配置是否有效
  if (isQiniuEnabled()) {
    console.log('[StorageFallback] 七牛云服务恢复正常');
    exitFallbackMode();
  } else {
    console.log('[StorageFallback] 七牛云服务仍不可用');
  }
}

/**
 * 处理上传错误，决定是否降级
 * @param {Error} error - 错误对象
 * @returns {{ shouldFallback: boolean, reason: string }}
 */
function handleUploadError(error) {
  const errorMessage = error.message || '';
  
  // 网络错误
  if (errorMessage.includes('ECONNREFUSED') || 
      errorMessage.includes('ETIMEDOUT') ||
      errorMessage.includes('ENOTFOUND')) {
    enterFallbackMode('NETWORK_ERROR');
    return { shouldFallback: true, reason: 'NETWORK_ERROR' };
  }
  
  // 认证错误
  if (errorMessage.includes('401') || errorMessage.includes('403')) {
    enterFallbackMode('AUTH_ERROR');
    return { shouldFallback: true, reason: 'AUTH_ERROR' };
  }
  
  // 服务不可用
  if (errorMessage.includes('503') || errorMessage.includes('502')) {
    enterFallbackMode('SERVICE_UNAVAILABLE');
    return { shouldFallback: true, reason: 'SERVICE_UNAVAILABLE' };
  }
  
  // 其他错误不触发降级
  return { shouldFallback: false, reason: null };
}

/**
 * 获取当前存储模式信息
 * @returns {{ mode: string, isHealthy: boolean, fallbackReason: string | null, fallbackDuration: number | null }}
 */
function getStorageStatus() {
  const status = checkFallbackStatus();
  
  return {
    mode: status.useFallback ? 'local' : 'qiniu',
    isHealthy: !status.useFallback,
    fallbackReason: status.reason,
    fallbackDuration: fallbackState.fallbackStartTime 
      ? Date.now() - fallbackState.fallbackStartTime.getTime()
      : null,
    lastHealthCheck: fallbackState.lastHealthCheck
  };
}

/**
 * 生成文件 URL（根据当前模式）
 * @param {string} key - 七牛云文件 Key 或本地文件名
 * @param {Object} req - Express 请求对象（用于生成本地 URL）
 * @param {string} cdnUrl - 七牛云 CDN URL
 * @returns {string} 文件访问 URL
 */
function getFileUrl(key, req, cdnUrl) {
  const status = checkFallbackStatus();
  
  if (status.useFallback) {
    // 降级模式：使用本地 URL
    return generateFileUrl(key, req);
  }
  
  // 正常模式：使用 CDN URL
  return cdnUrl;
}

module.exports = {
  checkFallbackStatus,
  enterFallbackMode,
  exitFallbackMode,
  handleUploadError,
  getStorageStatus,
  getFileUrl,
  performHealthCheck
};
