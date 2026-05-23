/**
 * 存储配额服务
 * 管理用户存储空间使用量和配额
 */

const { storageQuotaConfig, formatFileSize } = require('../config/qiniu');

/**
 * 存储配额服务类
 */
class StorageQuotaService {
  constructor(userModel) {
    this.User = userModel;
  }

  /**
   * 检查用户是否有足够的存储空间
   * @param {string} userId - 用户 ID
   * @param {number} fileSize - 文件大小（字节）
   * @returns {Promise<{ allowed: boolean, remaining: number, used: number, quota: number, message?: string }>}
   */
  async checkQuota(userId, fileSize) {
    try {
      const user = await this.User.findByPk(userId);
      
      if (!user) {
        return {
          allowed: false,
          remaining: 0,
          used: 0,
          quota: 0,
          message: '用户不存在'
        };
      }

      const used = parseInt(user.storageUsed) || 0;
      const quota = parseInt(user.storageQuota) || storageQuotaConfig.freeUserQuota;
      const remaining = Math.max(0, quota - used);
      
      const allowed = fileSize <= remaining;
      
      return {
        allowed,
        remaining,
        used,
        quota,
        message: allowed ? null : `存储空间不足，剩余 ${formatFileSize(remaining)}，需要 ${formatFileSize(fileSize)}`
      };
    } catch (error) {
      console.error('[StorageQuota] 检查配额失败:', error);
      throw error;
    }
  }

  /**
   * 增加用户存储使用量
   * @param {string} userId - 用户 ID
   * @param {number} fileSize - 文件大小（字节）
   * @returns {Promise<{ success: boolean, newUsed: number }>}
   */
  async increaseUsage(userId, fileSize) {
    try {
      const user = await this.User.findByPk(userId);
      
      if (!user) {
        return { success: false, newUsed: 0 };
      }

      const currentUsed = parseInt(user.storageUsed) || 0;
      const newUsed = currentUsed + fileSize;
      
      await user.update({ storageUsed: newUsed });
      
      console.log(`[StorageQuota] 用户 ${userId} 存储使用量增加 ${formatFileSize(fileSize)}，当前 ${formatFileSize(newUsed)}`);
      
      return { success: true, newUsed };
    } catch (error) {
      console.error('[StorageQuota] 增加使用量失败:', error);
      throw error;
    }
  }

  /**
   * 减少用户存储使用量
   * @param {string} userId - 用户 ID
   * @param {number} fileSize - 文件大小（字节）
   * @returns {Promise<{ success: boolean, newUsed: number }>}
   */
  async decreaseUsage(userId, fileSize) {
    try {
      const user = await this.User.findByPk(userId);
      
      if (!user) {
        return { success: false, newUsed: 0 };
      }

      const currentUsed = parseInt(user.storageUsed) || 0;
      const newUsed = Math.max(0, currentUsed - fileSize); // 确保不会变成负数
      
      await user.update({ storageUsed: newUsed });
      
      console.log(`[StorageQuota] 用户 ${userId} 存储使用量减少 ${formatFileSize(fileSize)}，当前 ${formatFileSize(newUsed)}`);
      
      return { success: true, newUsed };
    } catch (error) {
      console.error('[StorageQuota] 减少使用量失败:', error);
      throw error;
    }
  }

  /**
   * 获取用户存储使用情况
   * @param {string} userId - 用户 ID
   * @returns {Promise<{ used: number, quota: number, percentage: number, usedFormatted: string, quotaFormatted: string, isWarning: boolean, isFull: boolean }>}
   */
  async getUsageStats(userId) {
    try {
      const user = await this.User.findByPk(userId);
      
      if (!user) {
        return {
          used: 0,
          quota: storageQuotaConfig.freeUserQuota,
          percentage: 0,
          usedFormatted: '0 B',
          quotaFormatted: formatFileSize(storageQuotaConfig.freeUserQuota),
          remaining: storageQuotaConfig.freeUserQuota,
          remainingFormatted: formatFileSize(storageQuotaConfig.freeUserQuota),
          isWarning: false,
          isFull: false
        };
      }

      const used = parseInt(user.storageUsed) || 0;
      const quota = parseInt(user.storageQuota) || storageQuotaConfig.freeUserQuota;
      const percentage = quota > 0 ? Math.round((used / quota) * 100) : 0;
      const remaining = Math.max(0, quota - used);
      
      return {
        used,
        quota,
        percentage,
        usedFormatted: formatFileSize(used),
        quotaFormatted: formatFileSize(quota),
        remaining,
        remainingFormatted: formatFileSize(remaining),
        isWarning: percentage >= storageQuotaConfig.warningThreshold,
        isFull: used >= quota
      };
    } catch (error) {
      console.error('[StorageQuota] 获取使用情况失败:', error);
      throw error;
    }
  }

  /**
   * 升级用户存储配额（会员升级时调用）
   * @param {string} userId - 用户 ID
   * @param {boolean} isPremium - 是否为会员
   * @returns {Promise<{ success: boolean, newQuota: number }>}
   */
  async upgradeQuota(userId, isPremium = true) {
    try {
      const user = await this.User.findByPk(userId);
      
      if (!user) {
        return { success: false, newQuota: 0 };
      }

      const newQuota = isPremium 
        ? storageQuotaConfig.premiumUserQuota 
        : storageQuotaConfig.freeUserQuota;
      
      await user.update({ storageQuota: newQuota });
      
      console.log(`[StorageQuota] 用户 ${userId} 配额更新为 ${formatFileSize(newQuota)}`);
      
      return { success: true, newQuota };
    } catch (error) {
      console.error('[StorageQuota] 升级配额失败:', error);
      throw error;
    }
  }

  /**
   * 重新计算用户存储使用量（用于数据修复）
   * @param {string} userId - 用户 ID
   * @param {number} actualUsed - 实际使用量
   * @returns {Promise<{ success: boolean, newUsed: number }>}
   */
  async recalculateUsage(userId, actualUsed) {
    try {
      const user = await this.User.findByPk(userId);
      
      if (!user) {
        return { success: false, newUsed: 0 };
      }

      await user.update({ storageUsed: actualUsed });
      
      console.log(`[StorageQuota] 用户 ${userId} 存储使用量重新计算为 ${formatFileSize(actualUsed)}`);
      
      return { success: true, newUsed: actualUsed };
    } catch (error) {
      console.error('[StorageQuota] 重新计算使用量失败:', error);
      throw error;
    }
  }
}

// 创建单例实例的工厂函数
let instance = null;

function createStorageQuotaService(userModel) {
  if (!instance) {
    instance = new StorageQuotaService(userModel);
  }
  return instance;
}

function getStorageQuotaService() {
  if (!instance) {
    throw new Error('StorageQuotaService 未初始化，请先调用 createStorageQuotaService');
  }
  return instance;
}

module.exports = {
  StorageQuotaService,
  createStorageQuotaService,
  getStorageQuotaService
};
