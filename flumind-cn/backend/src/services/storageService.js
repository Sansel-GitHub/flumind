/**
 * 存储服务
 * 处理用户存储配额管理、文件上传权限验证
 * 
 * 需求：5.1, 5.2, 5.3, 5.5
 */

const { User } = require('../models');

class StorageService {
  /**
   * 获取用户存储配额信息
   * @param {string} userId - 用户ID
   * @returns {Promise<{baseQuota: number, bonusStorage: number, totalQuota: number, usedStorage: number, availableStorage: number}>}
   */
  async getStorageQuota(userId) {
    try {
      const user = await User.findByPk(userId);
      if (!user) {
        throw new Error('用户不存在');
      }

      const baseQuota = parseInt(user.baseStorageQuota) || (50 * 1024 * 1024); // 默认 50MB
      const bonusStorage = parseInt(user.bonusStorage) || 0;
      const totalQuota = baseQuota + bonusStorage;
      const usedStorage = parseInt(user.usedStorage) || 0;
      const availableStorage = Math.max(0, totalQuota - usedStorage);

      return {
        baseQuota,
        bonusStorage,
        totalQuota,
        usedStorage,
        availableStorage
      };
    } catch (error) {
      console.error('[Storage] 获取存储配额失败:', error);
      throw error;
    }
  }

  /**
   * 检查是否可以上传文件
   * @param {string} userId - 用户ID
   * @param {number} fileSize - 文件大小（字节）
   * @returns {Promise<{allowed: boolean, reason?: string}>}
   */
  async canUploadFile(userId, fileSize) {
    try {
      const quota = await this.getStorageQuota(userId);

      if (fileSize > quota.availableStorage) {
        return {
          allowed: false,
          reason: '存储空间不足，请删除文件或邀请好友获取更多空间'
        };
      }

      return {
        allowed: true
      };
    } catch (error) {
      console.error('[Storage] 检查文件上传权限失败:', error);
      throw error;
    }
  }

  /**
   * 更新已使用存储空间
   * @param {string} userId - 用户ID
   * @param {number} delta - 变化量（正数为增加，负数为减少）
   * @returns {Promise<void>}
   */
  async updateUsedStorage(userId, delta) {
    try {
      const user = await User.findByPk(userId);
      if (!user) {
        throw new Error('用户不存在');
      }

      // 更新已使用存储空间
      const newUsedStorage = Math.max(0, (parseInt(user.usedStorage) || 0) + delta);
      await user.update({ usedStorage: newUsedStorage });

      console.log(`[Storage] 用户 ${userId} 存储空间更新: ${delta > 0 ? '+' : ''}${delta} 字节，当前使用: ${newUsedStorage} 字节`);
    } catch (error) {
      console.error('[Storage] 更新存储空间失败:', error);
      throw error;
    }
  }

  /**
   * 格式化存储空间大小（字节转可读格式）
   * @param {number} bytes - 字节数
   * @returns {string}
   */
  formatStorageSize(bytes) {
    if (bytes === 0) return '0 B';
    
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * 获取用户存储配额详情（包含格式化信息）
   * @param {string} userId - 用户ID
   * @returns {Promise<Object>}
   */
  async getStorageQuotaDetails(userId) {
    try {
      const quota = await this.getStorageQuota(userId);

      return {
        ...quota,
        baseQuotaFormatted: this.formatStorageSize(quota.baseQuota),
        bonusStorageFormatted: this.formatStorageSize(quota.bonusStorage),
        totalQuotaFormatted: this.formatStorageSize(quota.totalQuota),
        usedStorageFormatted: this.formatStorageSize(quota.usedStorage),
        availableStorageFormatted: this.formatStorageSize(quota.availableStorage),
        usagePercentage: quota.totalQuota > 0 
          ? Math.round((quota.usedStorage / quota.totalQuota) * 100) 
          : 0
      };
    } catch (error) {
      console.error('[Storage] 获取存储配额详情失败:', error);
      throw error;
    }
  }
}

module.exports = new StorageService();
