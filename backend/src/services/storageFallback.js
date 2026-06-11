/**
 * 存储服务 - 本地存储模式
 */

const { generateFileUrl, STORAGE_CONFIG } = require('./fileStorage');

function checkFallbackStatus() {
  return { useFallback: true, reason: 'LOCAL_ONLY' };
}

function getStorageStatus() {
  return { mode: 'local', isHealthy: true, fallbackReason: null, fallbackDuration: null, lastHealthCheck: null };
}

function getFileUrl(key, req, cdnUrl) {
  return generateFileUrl(key, req);
}

module.exports = {
  checkFallbackStatus,
  getStorageStatus,
  getFileUrl
};
