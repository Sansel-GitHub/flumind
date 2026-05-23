/**
 * 七牛云存储服务
 * 处理文件上传、删除、URL 生成等功能
 */

const qiniu = require('qiniu');
const crypto = require('crypto');
const { qiniuConfig, validateQiniuConfig, isQiniuEnabled, getZone } = require('../config/qiniu');

// 七牛云 SDK 配置
let mac = null;
let bucketManager = null;
let config = null;

/**
 * 初始化七牛云 SDK
 */
function initQiniu() {
  if (!isQiniuEnabled()) {
    console.warn('[Qiniu] 七牛云配置不完整，将使用本地存储模式');
    return false;
  }

  try {
    // 创建认证对象
    mac = new qiniu.auth.digest.Mac(qiniuConfig.accessKey, qiniuConfig.secretKey);
    
    // 创建配置对象
    config = new qiniu.conf.Config();
    
    // 设置存储区域
    const zoneMap = {
      'z0': qiniu.zone.Zone_z0,      // 华东-浙江
      'z1': qiniu.zone.Zone_z1,      // 华北-河北
      'z2': qiniu.zone.Zone_z2,      // 华南-广东
      'na0': qiniu.zone.Zone_na0,    // 北美
      'as0': qiniu.zone.Zone_as0     // 东南亚
    };
    config.zone = zoneMap[getZone()] || qiniu.zone.Zone_z2;
    
    // 创建资源管理对象
    bucketManager = new qiniu.rs.BucketManager(mac, config);
    
    console.log('[Qiniu] 七牛云服务初始化成功');
    console.log(`[Qiniu] Bucket: ${qiniuConfig.bucket}, Zone: ${getZone()}`);
    return true;
  } catch (error) {
    console.error('[Qiniu] 初始化失败:', error);
    return false;
  }
}

/**
 * 生成文件存储 Key
 * 格式: users/{userId}/images/{timestamp}_{random}.{ext}
 * @param {string} userId - 用户 ID
 * @param {string} originalFilename - 原始文件名
 * @returns {string} 文件 Key
 */
function generateFileKey(userId, originalFilename) {
  const timestamp = Date.now();
  const random = crypto.randomBytes(8).toString('hex');
  
  // 获取文件扩展名
  const ext = originalFilename ? originalFilename.split('.').pop().toLowerCase() : 'jpg';
  const safeExt = ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext) ? ext : 'jpg';
  
  return `users/${userId}/images/${timestamp}_${random}.${safeExt}`;
}

/**
 * 生成上传凭证
 * @param {string} userId - 用户 ID
 * @param {Object} options - 选项
 * @param {string} options.filename - 原始文件名
 * @param {number} options.fileSize - 文件大小（字节）
 * @returns {{ token: string, key: string, uploadUrl: string, expires: number } | null}
 */
function generateUploadToken(userId, options = {}) {
  if (!isQiniuEnabled() || !mac) {
    console.warn('[Qiniu] 服务未初始化，无法生成上传凭证');
    return null;
  }

  try {
    const { filename = 'image.jpg' } = options;
    
    // 生成文件 Key
    const key = generateFileKey(userId, filename);
    
    // 上传策略
    const putPolicy = new qiniu.rs.PutPolicy({
      scope: `${qiniuConfig.bucket}:${key}`, // 指定 key，覆盖上传
      expires: qiniuConfig.tokenExpires,
      // 限制文件类型
      mimeLimit: qiniuConfig.allowedMimeTypes.join(';'),
      // 限制文件大小
      fsizeLimit: qiniuConfig.maxFileSize,
      // 返回信息
      returnBody: JSON.stringify({
        key: '$(key)',
        hash: '$(etag)',
        size: '$(fsize)',
        mimeType: '$(mimeType)'
      })
    });
    
    // 生成上传 Token
    const token = putPolicy.uploadToken(mac);
    
    // 获取上传地址
    const uploadUrl = getUploadUrl();
    
    return {
      token,
      key,
      uploadUrl,
      expires: qiniuConfig.tokenExpires
    };
  } catch (error) {
    console.error('[Qiniu] 生成上传凭证失败:', error);
    return null;
  }
}

/**
 * 获取上传地址
 * @returns {string} 上传 URL
 */
function getUploadUrl() {
  const zoneUploadUrls = {
    'z0': 'https://up.qiniup.com',      // 华东-浙江
    'z1': 'https://up-z1.qiniup.com',   // 华北-河北
    'z2': 'https://up-z2.qiniup.com',   // 华南-广东
    'na0': 'https://up-na0.qiniup.com', // 北美
    'as0': 'https://up-as0.qiniup.com'  // 东南亚
  };
  
  return zoneUploadUrls[getZone()] || zoneUploadUrls['z2'];
}

/**
 * 生成 CDN 访问 URL
 * @param {string} key - 文件 Key
 * @returns {string} CDN URL
 */
function generateCdnUrl(key) {
  if (!key) return '';
  
  // 确保域名以 / 结尾
  let domain = qiniuConfig.cdnDomain;
  if (!domain.endsWith('/')) {
    domain += '/';
  }
  
  // 确保 key 不以 / 开头
  const cleanKey = key.startsWith('/') ? key.slice(1) : key;
  
  return `${domain}${cleanKey}`;
}

/**
 * 从远程 URL 下载图片并上传到七牛云（用于保存即梦等临时图片）
 * @param {string} remoteUrl - 远程图片 URL
 * @param {string} userId - 用户 ID
 * @returns {Promise<string>} 七牛云永久 CDN URL
 */
async function uploadFromUrl(remoteUrl, userId) {
  if (!isQiniuEnabled() || !mac) {
    throw new Error('七牛云服务未初始化');
  }

  const axios = require('axios');

  console.log('[Qiniu] uploadFromUrl 开始，remoteUrl:', remoteUrl?.substring(0, 100));

  // 1. 下载图片为 Buffer
  const response = await axios.get(remoteUrl, {
    responseType: 'arraybuffer',
    timeout: 30000,
    headers: { 'User-Agent': 'Flumind/1.0' }
  });

  const buffer = Buffer.from(response.data);
  const mimeType = response.headers['content-type'] || 'image/png';
  console.log('[Qiniu] 响应 Content-Type:', mimeType);
  
  // 从 MIME 类型推断扩展名
  let ext = 'png';
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) {
    ext = 'jpg';
  } else if (mimeType.includes('webp')) {
    ext = 'webp';
  } else if (mimeType.includes('gif')) {
    ext = 'gif';
  } else if (mimeType.includes('png')) {
    ext = 'png';
  }
  
  // 尝试从 URL 中提取扩展名作为备选
  try {
    const urlPath = new URL(remoteUrl).pathname;
    const urlExt = urlPath.split('.').pop()?.toLowerCase();
    console.log('[Qiniu] URL 路径:', urlPath, '提取的扩展名:', urlExt);
    if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(urlExt)) {
      ext = urlExt === 'jpeg' ? 'jpg' : urlExt;
    }
  } catch (e) {
    // URL 解析失败，使用 MIME 推断的扩展名
  }

  console.log('[Qiniu] 最终使用的扩展名:', ext);

  // 2. 生成文件 Key
  const key = generateFileKey(userId, `jimeng_${Date.now()}.${ext}`);
  console.log('[Qiniu] 生成的 key:', key);

  // 3. 生成上传 token（服务端上传不限制 mimeLimit/fsizeLimit）
  const putPolicy = new qiniu.rs.PutPolicy({
    scope: `${qiniuConfig.bucket}:${key}`,
    expires: 3600
  });
  const token = putPolicy.uploadToken(mac);

  // 4. 用 FormUploader 上传 Buffer
  const formUploader = new qiniu.form_up.FormUploader(config);
  const putExtra = new qiniu.form_up.PutExtra();

  return new Promise((resolve, reject) => {
    formUploader.put(token, key, buffer, putExtra, (err, body, info) => {
      if (err) {
        console.error('[Qiniu] uploadFromUrl 失败:', err);
        return reject(err);
      }
      if (info.statusCode !== 200) {
        return reject(new Error(`七牛云上传失败: HTTP ${info.statusCode}`));
      }
      const cdnUrl = generateCdnUrl(key);
      console.log(`[Qiniu] 图片已保存到七牛云: ${cdnUrl}`);
      resolve(cdnUrl);
    });
  });
}

/**
 * 批量将远程 URL 上传到七牛云
 * @param {string[]} urls - 远程 URL 数组
 * @param {string} userId - 用户 ID
 * @returns {Promise<string[]>} 七牛云永久 CDN URL 数组
 */
async function uploadUrlsToQiniu(urls, userId) {
  const results = await Promise.allSettled(
    urls.map(url => uploadFromUrl(url, userId))
  );
  return results.map((r, i) => {
    if (r.status === 'fulfilled') return r.value;
    console.warn(`[Qiniu] 第 ${i + 1} 张图片上传失败，保留原始 URL:`, r.reason?.message);
    return urls[i]; // 失败时降级保留原始 URL
  });
}

/**
 * 删除文件
 * @param {string} key - 文件 Key
 * @returns {Promise<{ success: boolean, error?: string }>}
 */
async function deleteFile(key) {
  if (!isQiniuEnabled() || !bucketManager) {
    return { success: false, error: '七牛云服务未初始化' };
  }

  return new Promise((resolve) => {
    bucketManager.delete(qiniuConfig.bucket, key, (err, respBody, respInfo) => {
      if (err) {
        console.error('[Qiniu] 删除文件失败:', err);
        resolve({ success: false, error: err.message });
        return;
      }
      
      if (respInfo.statusCode === 200 || respInfo.statusCode === 612) {
        // 612 表示文件不存在，也视为删除成功
        console.log(`[Qiniu] 文件删除成功: ${key}`);
        resolve({ success: true });
      } else {
        console.error('[Qiniu] 删除文件失败:', respInfo);
        resolve({ success: false, error: `HTTP ${respInfo.statusCode}` });
      }
    });
  });
}

/**
 * 获取文件信息
 * @param {string} key - 文件 Key
 * @returns {Promise<{ exists: boolean, size?: number, mimeType?: string, hash?: string }>}
 */
async function getFileInfo(key) {
  if (!isQiniuEnabled() || !bucketManager) {
    return { exists: false };
  }

  return new Promise((resolve) => {
    bucketManager.stat(qiniuConfig.bucket, key, (err, respBody, respInfo) => {
      if (err || respInfo.statusCode !== 200) {
        resolve({ exists: false });
        return;
      }
      
      resolve({
        exists: true,
        size: respBody.fsize,
        mimeType: respBody.mimeType,
        hash: respBody.hash,
        putTime: respBody.putTime
      });
    });
  });
}

/**
 * 批量删除文件
 * @param {string[]} keys - 文件 Key 数组
 * @returns {Promise<{ success: number, failed: number }>}
 */
async function deleteFiles(keys) {
  if (!isQiniuEnabled() || !bucketManager || !keys || keys.length === 0) {
    return { success: 0, failed: keys ? keys.length : 0 };
  }

  // 构建删除操作
  const deleteOperations = keys.map(key => 
    qiniu.rs.deleteOp(qiniuConfig.bucket, key)
  );

  return new Promise((resolve) => {
    bucketManager.batch(deleteOperations, (err, respBody, respInfo) => {
      if (err) {
        console.error('[Qiniu] 批量删除失败:', err);
        resolve({ success: 0, failed: keys.length });
        return;
      }

      let success = 0;
      let failed = 0;

      if (respBody) {
        respBody.forEach((item, index) => {
          if (item.code === 200 || item.code === 612) {
            success++;
          } else {
            failed++;
            console.warn(`[Qiniu] 删除失败 ${keys[index]}: ${item.code}`);
          }
        });
      }

      resolve({ success, failed });
    });
  });
}

/**
 * 从 URL 提取文件 Key
 * @param {string} url - CDN URL
 * @returns {string | null} 文件 Key
 */
function extractKeyFromUrl(url) {
  if (!url) return null;
  
  try {
    // 移除域名部分
    let domain = qiniuConfig.cdnDomain;
    if (url.startsWith(domain)) {
      let key = url.slice(domain.length);
      // 移除开头的 /
      if (key.startsWith('/')) {
        key = key.slice(1);
      }
      return key;
    }
    
    // 尝试从 URL 路径提取
    const urlObj = new URL(url);
    let pathname = urlObj.pathname;
    if (pathname.startsWith('/')) {
      pathname = pathname.slice(1);
    }
    return pathname;
  } catch (error) {
    console.error('[Qiniu] 提取 Key 失败:', error);
    return null;
  }
}

// 初始化
const initialized = initQiniu();

module.exports = {
  // 状态
  isQiniuEnabled,
  initialized,
  
  // 核心功能
  generateUploadToken,
  generateCdnUrl,
  deleteFile,
  deleteFiles,
  getFileInfo,
  uploadFromUrl,       // 后端从 URL 下载并上传
  uploadUrlsToQiniu,   // 批量版本
  
  // 工具函数
  generateFileKey,
  getUploadUrl,
  extractKeyFromUrl,
  
  // 重新初始化（用于测试）
  initQiniu
};
