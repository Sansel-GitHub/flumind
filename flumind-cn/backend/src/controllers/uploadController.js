/**
 * 文件上传控制器
 * 处理文件上传、访问、管理等功能
 */

const path = require('path');
const fs = require('fs').promises;
const {
  uploadSingle,
  uploadMultiple,
  handleUploadError,
  generateFileUrl,
  getFileInfo,
  deleteFile,
  calculateFileHash,
  cleanupOldFiles,
  getStorageStats,
  STORAGE_CONFIG
} = require('../services/fileStorage');

/**
 * 单文件上传
 */
async function uploadSingleFile(req, res) {
  try {
    uploadSingle(req, res, async (error) => {
      if (error) {
        return handleUploadError(error, req, res, () => {
          return res.status(500).json({
            success: false,
            error: {
              code: 'UPLOAD_ERROR',
              message: '文件上传失败'
            }
          });
        });
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'NO_FILE',
            message: '未选择文件'
          }
        });
      }

      try {
        // 计算文件哈希
        const filePath = path.join(STORAGE_CONFIG.uploadDir, req.file.filename);
        const fileHash = await calculateFileHash(filePath);

        // 生成文件访问URL
        const fileUrl = generateFileUrl(req.file.filename, req);

        // 返回上传结果
        return res.status(201).json({
          success: true,
          data: {
            filename: req.file.filename,
            originalName: req.file.originalname,
            mimetype: req.file.mimetype,
            size: req.file.size,
            url: fileUrl,
            hash: fileHash,
            uploadedAt: new Date().toISOString()
          }
        });
      } catch (error) {
        console.error('处理上传文件失败:', error);
        
        // 清理已上传的文件
        if (req.file && req.file.filename) {
          await deleteFile(req.file.filename);
        }

        return res.status(500).json({
          success: false,
          error: {
            code: 'PROCESS_ERROR',
            message: '处理上传文件时发生错误'
          }
        });
      }
    });
  } catch (error) {
    console.error('上传控制器错误:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'CONTROLLER_ERROR',
        message: '上传控制器发生错误'
      }
    });
  }
}

/**
 * 多文件上传
 */
async function uploadMultipleFiles(req, res) {
  try {
    uploadMultiple(req, res, async (error) => {
      if (error) {
        return handleUploadError(error, req, res, () => {
          return res.status(500).json({
            success: false,
            error: {
              code: 'UPLOAD_ERROR',
              message: '文件上传失败'
            }
          });
        });
      }

      if (!req.files || req.files.length === 0) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'NO_FILES',
            message: '未选择文件'
          }
        });
      }

      try {
        const uploadedFiles = [];
        const failedFiles = [];

        // 处理每个上传的文件
        for (const file of req.files) {
          try {
            const filePath = path.join(STORAGE_CONFIG.uploadDir, file.filename);
            const fileHash = await calculateFileHash(filePath);
            const fileUrl = generateFileUrl(file.filename, req);

            uploadedFiles.push({
              filename: file.filename,
              originalName: file.originalname,
              mimetype: file.mimetype,
              size: file.size,
              url: fileUrl,
              hash: fileHash,
              uploadedAt: new Date().toISOString()
            });
          } catch (error) {
            console.error(`处理文件 ${file.filename} 失败:`, error);
            
            // 清理失败的文件
            await deleteFile(file.filename);
            
            failedFiles.push({
              originalName: file.originalname,
              error: '处理文件失败'
            });
          }
        }

        return res.status(201).json({
          success: true,
          data: {
            uploaded: uploadedFiles,
            failed: failedFiles,
            summary: {
              total: req.files.length,
              successful: uploadedFiles.length,
              failed: failedFiles.length
            }
          }
        });
      } catch (error) {
        console.error('处理多文件上传失败:', error);
        
        // 清理所有已上传的文件
        if (req.files) {
          for (const file of req.files) {
            await deleteFile(file.filename);
          }
        }

        return res.status(500).json({
          success: false,
          error: {
            code: 'PROCESS_ERROR',
            message: '处理上传文件时发生错误'
          }
        });
      }
    });
  } catch (error) {
    console.error('多文件上传控制器错误:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'CONTROLLER_ERROR',
        message: '上传控制器发生错误'
      }
    });
  }
}

/**
 * 获取文件信息
 */
async function getFileDetails(req, res) {
  try {
    const { filename } = req.params;

    if (!filename) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_FILENAME',
          message: '缺少文件名'
        }
      });
    }

    const fileInfo = await getFileInfo(filename);

    if (!fileInfo.exists) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'FILE_NOT_FOUND',
          message: '文件不存在'
        }
      });
    }

    // 生成文件访问URL
    const fileUrl = generateFileUrl(filename, req);

    return res.json({
      success: true,
      data: {
        ...fileInfo,
        url: fileUrl
      }
    });
  } catch (error) {
    console.error('获取文件信息失败:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'GET_FILE_INFO_ERROR',
        message: '获取文件信息失败'
      }
    });
  }
}

/**
 * 删除文件
 */
async function removeFile(req, res) {
  try {
    const { filename } = req.params;

    if (!filename) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_FILENAME',
          message: '缺少文件名'
        }
      });
    }

    // 检查文件是否存在
    const fileInfo = await getFileInfo(filename);
    if (!fileInfo.exists) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'FILE_NOT_FOUND',
          message: '文件不存在'
        }
      });
    }

    // 删除文件
    const deleted = await deleteFile(filename);

    if (!deleted) {
      return res.status(500).json({
        success: false,
        error: {
          code: 'DELETE_FAILED',
          message: '删除文件失败'
        }
      });
    }

    return res.json({
      success: true,
      data: {
        filename,
        message: '文件删除成功'
      }
    });
  } catch (error) {
    console.error('删除文件失败:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'DELETE_ERROR',
        message: '删除文件时发生错误'
      }
    });
  }
}

/**
 * 获取存储统计信息
 */
async function getStats(req, res) {
  try {
    const stats = await getStorageStats();

    return res.json({
      success: true,
      data: {
        ...stats,
        config: {
          maxFileSize: STORAGE_CONFIG.maxFileSize,
          maxFileSizeMB: Math.round(STORAGE_CONFIG.maxFileSize / 1024 / 1024 * 100) / 100,
          allowedMimeTypes: STORAGE_CONFIG.allowedMimeTypes,
          maxFiles: STORAGE_CONFIG.maxFiles
        }
      }
    });
  } catch (error) {
    console.error('获取存储统计失败:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'STATS_ERROR',
        message: '获取存储统计失败'
      }
    });
  }
}

/**
 * 清理过期文件
 */
async function cleanup(req, res) {
  try {
    const { maxAgeHours } = req.query;
    const maxAge = maxAgeHours ? parseInt(maxAgeHours) : 24 * 7; // 默认7天

    if (isNaN(maxAge) || maxAge <= 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_MAX_AGE',
          message: '无效的最大保存时间'
        }
      });
    }

    const cleanedCount = await cleanupOldFiles(maxAge);

    return res.json({
      success: true,
      data: {
        cleanedCount,
        maxAgeHours: maxAge,
        message: `清理了 ${cleanedCount} 个过期文件`
      }
    });
  } catch (error) {
    console.error('清理过期文件失败:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'CLEANUP_ERROR',
        message: '清理过期文件失败'
      }
    });
  }
}

/**
 * 提供静态文件访问
 */
async function serveFile(req, res) {
  try {
    const { filename } = req.params;

    if (!filename) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_FILENAME',
          message: '缺少文件名'
        }
      });
    }

    const filePath = path.join(STORAGE_CONFIG.uploadDir, filename);

    try {
      // 检查文件是否存在
      await fs.access(filePath);
      
      // 设置适当的 Content-Type
      const ext = path.extname(filename).toLowerCase();
      const mimeTypes = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.gif': 'image/gif',
        '.webp': 'image/webp'
      };
      
      const contentType = mimeTypes[ext] || 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      
      // 设置缓存头
      res.setHeader('Cache-Control', 'public, max-age=31536000'); // 1年
      res.setHeader('ETag', `"${filename}"`);
      
      // 发送文件
      return res.sendFile(path.resolve(filePath));
    } catch (error) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'FILE_NOT_FOUND',
          message: '文件不存在'
        }
      });
    }
  } catch (error) {
    console.error('提供文件服务失败:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'SERVE_ERROR',
        message: '提供文件服务失败'
      }
    });
  }
}

const { createStorageQuotaService } = require('../services/storageQuota');

let storageQuotaService = null;

function getStorageQuotaServiceInstance() {
  if (!storageQuotaService) {
    const { User } = require('../models');
    storageQuotaService = createStorageQuotaService(User);
  }
  return storageQuotaService;
}

async function getUserStorage(req, res) {
  try {
    const userId = req.user?.id || 'local';
    const quotaService = getStorageQuotaServiceInstance();
    const stats = await quotaService.getUsageStats(userId);
    return res.json({ success: true, data: { ...stats, storageMode: 'local', isStorageHealthy: true } });
  } catch (error) {
    console.error('获取存储使用情况失败:', error);
    return res.status(500).json({ success: false, error: { code: 'STORAGE_STATS_ERROR', message: '获取存储使用情况失败' } });
  }
}

module.exports = {
  uploadSingleFile,
  uploadMultipleFiles,
  getFileDetails,
  removeFile,
  getStats,
  cleanup,
  serveFile,
  getUserStorage
};