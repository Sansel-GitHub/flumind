/**
 * 存储配额服务
 */

const storageQuotaConfig = {
  freeUserQuota: 50 * 1024 * 1024,    // 50MB
  warningThreshold: 80                  // 80% 警告
};

function formatFileSize(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return (bytes / Math.pow(1024, i)).toFixed(1) + ' ' + units[i];
}

class StorageQuotaService {
  constructor(userModel) {
    this.User = userModel;
  }

  async checkQuota(userId, fileSize) {
    try {
      const user = await this.User.findByPk(userId);
      if (!user) return { allowed: false, remaining: 0, used: 0, quota: 0, message: '用户不存在' };
      const used = parseInt(user.storageUsed) || 0;
      const quota = parseInt(user.storageQuota) || storageQuotaConfig.freeUserQuota;
      const remaining = Math.max(0, quota - used);
      const allowed = fileSize <= remaining;
      return { allowed, remaining, used, quota, message: allowed ? null : `存储空间不足，剩余 ${formatFileSize(remaining)}，需要 ${formatFileSize(fileSize)}` };
    } catch (error) {
      console.error('[StorageQuota] 检查配额失败:', error);
      throw error;
    }
  }

  async increaseUsage(userId, fileSize) {
    try {
      const user = await this.User.findByPk(userId);
      if (!user) return { success: false, newUsed: 0 };
      const currentUsed = parseInt(user.storageUsed) || 0;
      const newUsed = currentUsed + fileSize;
      await user.update({ storageUsed: newUsed });
      return { success: true, newUsed };
    } catch (error) {
      console.error('[StorageQuota] 增加使用量失败:', error);
      throw error;
    }
  }

  async decreaseUsage(userId, fileSize) {
    try {
      const user = await this.User.findByPk(userId);
      if (!user) return { success: false, newUsed: 0 };
      const currentUsed = parseInt(user.storageUsed) || 0;
      const newUsed = Math.max(0, currentUsed - fileSize);
      await user.update({ storageUsed: newUsed });
      return { success: true, newUsed };
    } catch (error) {
      console.error('[StorageQuota] 减少使用量失败:', error);
      throw error;
    }
  }

  async getUsageStats(userId) {
    try {
      const user = await this.User.findByPk(userId);
      const defaultQuota = storageQuotaConfig.freeUserQuota;
      if (!user) {
        return { used: 0, quota: defaultQuota, percentage: 0, usedFormatted: '0 B', quotaFormatted: formatFileSize(defaultQuota), remaining: defaultQuota, remainingFormatted: formatFileSize(defaultQuota), isWarning: false, isFull: false };
      }
      const used = parseInt(user.storageUsed) || 0;
      const quota = parseInt(user.storageQuota) || defaultQuota;
      const percentage = quota > 0 ? Math.round((used / quota) * 100) : 0;
      const remaining = Math.max(0, quota - used);
      return { used, quota, percentage, usedFormatted: formatFileSize(used), quotaFormatted: formatFileSize(quota), remaining, remainingFormatted: formatFileSize(remaining), isWarning: percentage >= storageQuotaConfig.warningThreshold, isFull: used >= quota };
    } catch (error) {
      console.error('[StorageQuota] 获取使用情况失败:', error);
      throw error;
    }
  }
}

let instance = null;
function createStorageQuotaService(userModel) {
  if (!instance) instance = new StorageQuotaService(userModel);
  return instance;
}
function getStorageQuotaService() {
  if (!instance) throw new Error('StorageQuotaService 未初始化');
  return instance;
}

module.exports = { StorageQuotaService, createStorageQuotaService, getStorageQuotaService };
