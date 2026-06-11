/**
 * 文件存储服务
 * 处理文件上传、存储、访问等功能
 */

const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const crypto = require('crypto');
const { generateUUID } = require('../utils/crypto');

// 文件存储配置
const STORAGE_CONFIG = {
  uploadDir: process.env.UPLOAD_DIR || './uploads',
  maxFileSize: parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024, // 5MB
  allowedMimeTypes: (process.env.ALLOWED_FILE_TYPES || 'image/jpeg,image/png,image/gif,image/webp').split(','),
  maxFiles: 10 // 单次最多上传文件数
};

/**
 * 确保上传目录存在
 */
async function ensureUploadDir() {
  try {
    await fs.access(STORAGE_CONFIG.uploadDir);
  } catch (error) {
    // 目录不存在，创建它
    await fs.mkdir(STORAGE_CONFIG.uploadDir, { recursive: true });
    console.log(`✅ 创建上传目录: ${STORAGE_CONFIG.uploadDir}`);
  }
}

/**
 * 生成唯一文件名
 * @param {string} originalName - 原始文件名
 * @returns {string} 唯一文件名
 */
function generateUniqueFileName(originalName) {
  const ext = path.extname(originalName).toLowerCase();
  const timestamp = Date.now();
  const randomId = generateUUID().substring(0, 8);
  return `${timestamp}-${randomId}${ext}`;
}

/**
 * 验证文件类型
 * @param {string} mimetype - 文件MIME类型
 * @returns {boolean} 是否允许的类型
 */
function isAllowedFileType(mimetype) {
  return STORAGE_CONFIG.allowedMimeTypes.includes(mimetype);
}

/**
 * 获取文件信息
 * @param {string} filename - 文件名
 * @returns {Object} 文件信息
 */
async function getFileInfo(filename) {
  try {
    const filePath = path.join(STORAGE_CONFIG.uploadDir, filename);
    const stats = await fs.stat(filePath);
    
    return {
      filename,
      size: stats.size,
      createdAt: stats.birthtime,
      modifiedAt: stats.mtime,
      exists: true
    };
  } catch (error) {
    return {
      filename,
      exists: false
    };
  }
}

/**
 * 删除文件
 * @param {string} filename - 文件名
 * @returns {boolean} 删除是否成功
 */
async function deleteFile(filename) {
  try {
    const filePath = path.join(STORAGE_CONFIG.uploadDir, filename);
    await fs.unlink(filePath);
    return true;
  } catch (error) {
    console.error('删除文件失败:', error);
    return false;
  }
}

/**
 * 计算文件哈希
 * @param {string} filePath - 文件路径
 * @returns {string} 文件SHA256哈希
 */
async function calculateFileHash(filePath) {
  try {
    const fileBuffer = await fs.readFile(filePath);
    return crypto.createHash('sha256').update(fileBuffer).digest('hex');
  } catch (error) {
    console.error('计算文件哈希失败:', error);
    return null;
  }
}

/**
 * 清理过期文件
 * @param {number} maxAgeHours - 文件最大保存时间（小时）
 * @returns {number} 清理的文件数量
 */
async function cleanupOldFiles(maxAgeHours = 24 * 7) { // 默认7天
  try {
    const files = await fs.readdir(STORAGE_CONFIG.uploadDir);
    const cutoffTime = Date.now() - (maxAgeHours * 60 * 60 * 1000);
    let cleanedCount = 0;

    for (const file of files) {
      const filePath = path.join(STORAGE_CONFIG.uploadDir, file);
      const stats = await fs.stat(filePath);
      
      if (stats.birthtime.getTime() < cutoffTime) {
        await fs.unlink(filePath);
        cleanedCount++;
        console.log(`清理过期文件: ${file}`);
      }
    }

    return cleanedCount;
  } catch (error) {
    console.error('清理过期文件失败:', error);
    return 0;
  }
}

/**
 * 获取存储统计信息
 * @returns {Object} 存储统计
 */
async function getStorageStats() {
  try {
    const files = await fs.readdir(STORAGE_CONFIG.uploadDir);
    let totalSize = 0;
    let fileCount = 0;

    for (const file of files) {
      const filePath = path.join(STORAGE_CONFIG.uploadDir, file);
      const stats = await fs.stat(filePath);
      totalSize += stats.size;
      fileCount++;
    }

    return {
      fileCount,
      totalSize,
      totalSizeMB: Math.round(totalSize / (1024 * 1024) * 100) / 100,
      uploadDir: STORAGE_CONFIG.uploadDir
    };
  } catch (error) {
    console.error('获取存储统计失败:', error);
    return {
      fileCount: 0,
      totalSize: 0,
      totalSizeMB: 0,
      uploadDir: STORAGE_CONFIG.uploadDir
    };
  }
}

/**
 * 配置 Multer 存储
 */
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    try {
      await ensureUploadDir();
      cb(null, STORAGE_CONFIG.uploadDir);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    const uniqueName = generateUniqueFileName(file.originalname);
    cb(null, uniqueName);
  }
});

/**
 * 文件过滤器
 */
const fileFilter = (req, file, cb) => {
  // 检查文件类型
  if (!isAllowedFileType(file.mimetype)) {
    const error = new Error(`不支持的文件类型: ${file.mimetype}`);
    error.code = 'INVALID_FILE_TYPE';
    return cb(error, false);
  }

  // 检查文件名
  if (!file.originalname || file.originalname.length > 255) {
    const error = new Error('文件名无效或过长');
    error.code = 'INVALID_FILENAME';
    return cb(error, false);
  }

  cb(null, true);
};

/**
 * 创建 Multer 实例
 */
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: STORAGE_CONFIG.maxFileSize,
    files: STORAGE_CONFIG.maxFiles
  }
});

/**
 * 单文件上传中间件
 */
const uploadSingle = upload.single('image');

/**
 * 多文件上传中间件
 */
const uploadMultiple = upload.array('images', STORAGE_CONFIG.maxFiles);

/**
 * 处理上传错误的中间件
 */
function handleUploadError(error, req, res, next) {
  if (error instanceof multer.MulterError) {
    switch (error.code) {
      case 'LIMIT_FILE_SIZE':
        return res.status(400).json({
          success: false,
          error: {
            code: 'FILE_TOO_LARGE',
            message: `文件大小超过限制 (${Math.round(STORAGE_CONFIG.maxFileSize / 1024 / 1024)}MB)`
          }
        });
      case 'LIMIT_FILE_COUNT':
        return res.status(400).json({
          success: false,
          error: {
            code: 'TOO_MANY_FILES',
            message: `文件数量超过限制 (${STORAGE_CONFIG.maxFiles}个)`
          }
        });
      case 'LIMIT_UNEXPECTED_FILE':
        return res.status(400).json({
          success: false,
          error: {
            code: 'UNEXPECTED_FIELD',
            message: '意外的文件字段'
          }
        });
      default:
        return res.status(400).json({
          success: false,
          error: {
            code: 'UPLOAD_ERROR',
            message: error.message || '文件上传失败'
          }
        });
    }
  } else if (error.code === 'INVALID_FILE_TYPE') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_FILE_TYPE',
        message: error.message,
        details: {
          allowedTypes: STORAGE_CONFIG.allowedMimeTypes
        }
      }
    });
  } else if (error.code === 'INVALID_FILENAME') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_FILENAME',
        message: error.message
      }
    });
  }

  next(error);
}

/**
 * 生成文件访问URL
 * @param {string} filename - 文件名
 * @param {Object} req - Express请求对象
 * @returns {string} 文件访问URL
 */
function generateFileUrl(filename, req) {
  const protocol = req.protocol;
  const host = req.get('host');
  return `${protocol}://${host}/api/upload/files/${filename}`;
}

module.exports = {
  STORAGE_CONFIG,
  uploadSingle,
  uploadMultiple,
  handleUploadError,
  generateFileUrl,
  getFileInfo,
  deleteFile,
  calculateFileHash,
  cleanupOldFiles,
  getStorageStats,
  ensureUploadDir,
  generateUniqueFileName,
  isAllowedFileType
};