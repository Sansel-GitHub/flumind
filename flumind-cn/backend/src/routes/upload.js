/**
 * 文件上传路由
 * 处理文件上传相关的 API 端点
 * 支持七牛云直传和本地存储两种模式
 */

const express = require('express');
const { authenticateToken, requirePremium, createUserRateLimit } = require('../middlewares/auth');
const {
  uploadSingleFile,
  uploadMultipleFiles,
  getFileDetails,
  removeFile,
  getStats,
  cleanup,
  serveFile,
  // 七牛云相关
  getUploadToken,
  uploadCallback,
  deleteQiniuFile,
  getUserStorage
} = require('../controllers/uploadController');

const router = express.Router();

// 创建用户级别的速率限制
const uploadRateLimit = createUserRateLimit(50, 15 * 60 * 1000); // 15分钟内最多50次上传

// ===== 七牛云直传接口 =====

/**
 * @route POST /api/upload/token
 * @desc 获取七牛云上传凭证
 * @access Private
 */
router.post('/token',
  authenticateToken,
  uploadRateLimit,
  getUploadToken
);

/**
 * @route POST /api/upload/callback
 * @desc 七牛云上传回调（更新存储使用量）
 * @access Private
 */
router.post('/callback',
  authenticateToken,
  uploadCallback
);

/**
 * @route DELETE /api/upload/qiniu/:key
 * @desc 删除七牛云文件
 * @access Private
 */
router.delete('/qiniu/*',
  authenticateToken,
  deleteQiniuFile
);

/**
 * @route GET /api/upload/storage
 * @desc 获取用户存储使用情况
 * @access Private
 */
router.get('/storage',
  authenticateToken,
  getUserStorage
);

// ===== 本地存储接口（降级模式）=====

/**
 * @route POST /api/upload/single
 * @desc 单文件上传
 * @access Private
 */
router.post('/single', 
  authenticateToken,
  uploadRateLimit,
  uploadSingleFile
);

/**
 * @route POST /api/upload/image
 * @desc 图片上传（兼容前端调用）
 * @access Private
 */
router.post('/image', 
  authenticateToken,
  uploadRateLimit,
  uploadSingleFile
);

/**
 * @route POST /api/upload/multiple
 * @desc 多文件上传
 * @access Private (Premium)
 */
router.post('/multiple',
  authenticateToken,
  requirePremium,
  uploadRateLimit,
  uploadMultipleFiles
);

/**
 * @route GET /api/upload/files/:filename
 * @desc 获取文件（静态文件服务）
 * @access Public
 */
router.get('/files/:filename', serveFile);

/**
 * @route GET /api/upload/info/:filename
 * @desc 获取文件信息
 * @access Private
 */
router.get('/info/:filename',
  authenticateToken,
  getFileDetails
);

/**
 * @route DELETE /api/upload/:filename
 * @desc 删除文件
 * @access Private
 */
router.delete('/:filename',
  authenticateToken,
  removeFile
);

/**
 * @route GET /api/upload/stats
 * @desc 获取存储统计信息
 * @access Private (Premium)
 */
router.get('/stats',
  authenticateToken,
  requirePremium,
  getStats
);

/**
 * @route POST /api/upload/cleanup
 * @desc 清理过期文件
 * @access Private (Premium)
 */
router.post('/cleanup',
  authenticateToken,
  requirePremium,
  cleanup
);

module.exports = router;