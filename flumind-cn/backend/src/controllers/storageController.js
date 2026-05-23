/**
 * 存储控制器
 * 处理存储配额相关的 HTTP 请求
 * 
 * 需求：5.4
 */

const storageService = require('../services/storageService');

class StorageController {
  /**
   * 获取存储配额详情
   * GET /api/storage/quota
   */
  async getStorageQuota(req, res) {
    try {
      const userId = req.user.id;

      const quota = await storageService.getStorageQuotaDetails(userId);

      res.json({
        success: true,
        data: quota
      });
    } catch (error) {
      console.error('[StorageController] 获取存储配额失败:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_STORAGE_QUOTA_ERROR',
          message: error.message || '获取存储配额失败'
        }
      });
    }
  }
}

module.exports = new StorageController();
