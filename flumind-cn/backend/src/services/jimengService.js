/**
 * @module jimengService.js
 * @description 即梦 AI 图片生成服务（火山引擎 即梦4.0）
 *   1. 异步接口：提交任务 → 轮询结果
 *   2. 文生图 / 图生图
 *   3. 自动七牛云转存
 *   4. 所有配置从 aiCapabilities 注册表读取
 * @入口 generateImage()
 * @核心能力 AI 图片生成
 */

const crypto = require('crypto');
const axios = require('axios');
const { getProviderConfig } = require('../config/aiCapabilities');

const _cfg = getProviderConfig('jimeng');
const HOST = new URL(_cfg.endpoint).hostname;
const REGION = _cfg.region;
const SERVICE = _cfg.service;
const ENDPOINT = _cfg.endpoint;
const VERSION = _cfg.version;

const POLL_INTERVAL_MS = _cfg.defaults.pollInterval;
const POLL_MAX_TIMES = _cfg.defaults.pollMaxTimes;

function hmacSHA256(key, msg) {
  return crypto.createHmac('sha256', key).update(msg, 'utf8').digest();
}

function getSigningKey(secretKey, dateStamp, region, service) {
  const kDate = hmacSHA256(Buffer.from(secretKey, 'utf8'), dateStamp);
  const kRegion = hmacSHA256(kDate, region);
  const kService = hmacSHA256(kRegion, service);
  return hmacSHA256(kService, 'request');
}

function signStringEncoder(str) {
  if (!str) return '';
  return encodeURIComponent(str).replace(/[!'()*]/g, c =>
    '%' + c.charCodeAt(0).toString(16).toUpperCase()
  );
}

/**
 * 发起签名请求
 */
async function callAPI(action, body) {
  const accessKey = _cfg.accessKeyId;
  const secretKey = _cfg.secretAccessKey;

  if (!accessKey || !secretKey) {
    throw new Error('火山引擎 AK/SK 未配置');
  }

  const bodyStr = JSON.stringify(body);
  const now = new Date();
  const xDate = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const dateStamp = xDate.substring(0, 8);
  const payloadHash = crypto.createHash('sha256').update(bodyStr, 'utf8').digest('hex');

  // query string（按 key 排序）
  const canonicalQueryString = `Action=${signStringEncoder(action)}&Version=${signStringEncoder(VERSION)}`;

  // canonical headers（顺序固定）
  const contentType = 'application/json';
  const canonicalHeaders =
    `host:${HOST}\n` +
    `x-date:${xDate}\n` +
    `x-content-sha256:${payloadHash}\n` +
    `content-type:${contentType}\n`;
  const signedHeaders = 'host;x-date;x-content-sha256;content-type';

  const canonicalRequest = [
    'POST', '/', canonicalQueryString,
    canonicalHeaders, signedHeaders, payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${REGION}/${SERVICE}/request`;
  const hashedCanonical = crypto.createHash('sha256').update(canonicalRequest, 'utf8').digest('hex');
  const stringToSign = ['HMAC-SHA256', xDate, credentialScope, hashedCanonical].join('\n');

  const signingKey = getSigningKey(secretKey, dateStamp, REGION, SERVICE);
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');

  const authorization = `HMAC-SHA256 Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const url = `${ENDPOINT}/?${canonicalQueryString}`;
  console.log(`[即梦] ${action} → ${url}`);
  console.log(`[即梦] 请求头:`, JSON.stringify({
    Host: HOST,
    'Content-Type': contentType,
    'X-Date': xDate,
    'X-Content-Sha256': payloadHash.substring(0, 16) + '...',
    Authorization: authorization.substring(0, 50) + '...',
  }, null, 2));

  try {
    const response = await axios.post(url, bodyStr, {
      headers: {
        'Host': HOST,
        'Content-Type': contentType,
        'X-Date': xDate,
        'X-Content-Sha256': payloadHash,
        'Authorization': authorization,
      },
      timeout: 30000,
    });
    return response.data;
  } catch (err) {
    console.error(`[即梦] ${action} 请求失败:`, err.message);
    console.error(`[即梦] ${action} 响应状态:`, err.response?.status);
    console.error(`[即梦] ${action} 响应数据:`, JSON.stringify(err.response?.data, null, 2));
    throw err;
  }
}

/**
 * 提交异步任务，返回 task_id
 * 遇到 429 限流时自动退避重试（最多 3 次）
 */
async function submitTask(reqBody) {
  console.log('[即梦] 提交任务，req_key:', reqBody.req_key);
  console.log('[即梦] 提交任务，完整请求体:', JSON.stringify(reqBody, null, 2).substring(0, 500));

  const MAX_RETRIES = 3;
  let result;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      result = await callAPI('CVSync2AsyncSubmitTask', reqBody);
      break;
    } catch (err) {
      const status = err.response?.status;
      const errData = err.response?.data;
      console.error(`[即梦] 提交失败 (第${attempt}次) status:`, status);
      console.error('[即梦] 提交失败 body:', JSON.stringify(errData, null, 2));
      console.error('[即梦] 提交失败 message:', err.message);
      if (status === 429 && attempt < MAX_RETRIES) {
        const waitMs = attempt * 3000;
        console.log(`[即梦] 触发限流，${waitMs / 1000}s 后重试...`);
        await new Promise(r => setTimeout(r, waitMs));
        continue;
      }
      const errMsg = errData?.message || err.message || '未知错误';
      throw new Error(`即梦 API 调用失败 (${status || 'N/A'}): ${errMsg}`);
    }
  }

  console.log('[即梦] 提交响应:', JSON.stringify(result));

  if (result.code !== 10000) {
    throw new Error(`即梦提交任务失败 (${result.code}): ${result.message}`);
  }

  const taskId = result.data?.task_id;
  if (!taskId) throw new Error('即梦未返回 task_id');

  console.log('[即梦] 任务已提交，task_id:', taskId);
  return taskId;
}

/**
 * 轮询查询任务结果，返回图片 URL（已转存七牛云）
 */
async function pollResult(taskId, userId, sourceCardId, boardId) {
  // req_json 按文档要求：JSON 序列化后的字符串
  const reqJson = JSON.stringify({ return_url: true, logo_info: { add_logo: false } });

  for (let i = 0; i < POLL_MAX_TIMES; i++) {
    await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));

    let result;
    try {
      result = await callAPI('CVSync2AsyncGetResult', {
        req_key: 'jimeng_t2i_v40',
        task_id: taskId,
        req_json: reqJson,
      });
    } catch (err) {
      const errData = err.response?.data;
      console.error(`[即梦] 查询第 ${i + 1} 次失败:`, errData);
      // 业务错误码直接报错，不要继续轮询
      if (errData?.code === 50413) {
        throw new Error('提示词内容未通过安全审核，请修改提示词后重试');
      }
      if (errData?.code === 50501) {
        throw new Error(`即梦参数错误: height or width invalid，请检查图片尺寸`);
      }
      continue;
    }

    const status = result.data?.status;
    console.log(`[即梦] 查询第 ${i + 1} 次，code: ${result.code}, status: ${status}`);

    if (result.code !== 10000) {
      // 50413 = 内容安全审核拦截，直接报错，不要继续轮询
      if (result.code === 50413) {
        throw new Error('提示词内容未通过安全审核（Post Text Risk Not Pass），请修改提示词后重试');
      }
      // 50501 = 宽高参数无效，直接报错
      if (result.code === 50501) {
        throw new Error(`即梦参数错误 (${result.code}): height or width invalid，请检查图片尺寸`);
      }
      throw new Error(`即梦查询失败 (${result.code}): ${result.message}`);
    }

    if (status === 'done') {
      // done 状态下收集所有图片 URL
      const urls = result.data?.image_urls?.filter(u => u) || [];
      if (urls.length > 0) {
        console.log(`[即梦] 生成成功，共 ${urls.length} 张图片`);
        console.log('[即梦] 原始图片 URLs:', urls);
        // 直接等待七牛云转存完成，返回 CDN 永久链接给前端
        // 这样前端拿到的就是永久链接，不需要后续更新
        try {
          const { uploadUrlsToQiniu } = require('./qiniuStorage');
          const cdnUrls = await uploadUrlsToQiniu(urls, userId);
          console.log('[即梦] 七牛云转存完成，CDN URLs:', cdnUrls);
          return cdnUrls;
        } catch (e) {
          // 转存失败则降级返回临时 URL，至少让用户能看到图片
          console.warn('[即梦] 七牛云转存失败，降级返回临时 URL:', e.message);
          return urls;
        }
      }
      const b64List = result.data?.binary_data_base64?.filter(b => b) || [];
      if (b64List.length > 0) {
        return b64List.map(b => `data:image/png;base64,${b}`);
      }
      console.log('[即梦] done 但无图片，完整响应:', JSON.stringify(result, null, 2));
      throw new Error('即梦任务完成但未返回图片数据');
    }

    if (status === 'not_found' || status === 'expired') {
      throw new Error(`即梦任务异常: ${status}`);
    }

    // in_queue / generating → 继续轮询
  }

  throw new Error(`即梦任务超时（已等待 ${POLL_MAX_TIMES * POLL_INTERVAL_MS / 1000} 秒）`);
}

/**
 * 获取图片尺寸（通过 HTTP HEAD + Content-Type 或下载小块）
 * 失败时返回 null，调用方降级到默认尺寸
 */
async function getImageSize(img) {
  const url = img?.url;
  if (!url || url.startsWith('data:')) return null;
  try {
    const response = await axios.get(url, { responseType: 'arraybuffer', timeout: 8000 });
    const buf = Buffer.from(response.data);
    // 读取 JPEG/PNG 尺寸
    if (buf[0] === 0xFF && buf[1] === 0xD8) {
      // JPEG：扫描 SOF 标记
      let i = 2;
      while (i < buf.length - 8) {
        if (buf[i] === 0xFF && (buf[i + 1] & 0xF0) === 0xC0 && buf[i + 1] !== 0xFF) {
          const h = buf.readUInt16BE(i + 5);
          const w = buf.readUInt16BE(i + 7);
          return { width: w, height: h };
        }
        i += 2 + buf.readUInt16BE(i + 2);
      }
    } else if (buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) {
      // PNG：固定偏移
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
  } catch (e) {
    console.warn('[即梦] 获取图片尺寸失败:', e.message);
  }
  return null;
}

/**
 * 从提示词中解析图片比例，返回即梦支持的 { width, height }
 * 官方推荐尺寸（来自文档）：
 * 1K:  1024x1024 (1:1)
 * 2K:  2048x2048 (1:1) | 2304x1728 (4:3) | 2496x1664 (3:2) | 2560x1440 (16:9) | 3024x1296 (21:9)
 * 4K:  4096x4096 (1:1) | 4694x3520 (4:3) | 4992x3328 (3:2) | 5404x3040 (16:9) | 6198x2656 (21:9)
 * 默认不传宽高时由即梦自动决定，传了必须符合规格
 * 规则：宽高乘积在 [1024*1024, 4096*4096]，宽高比在 [min_ratio, max_ratio]
 */
function parseAspectRatio(prompt) {
  // 优先使用 2K 档位（质量与速度平衡），4K 档位备用
  const SUPPORTED_SIZES = [
    // 横版
    { ratio: 21/9,  width: 3024,  height: 1296  },  // 2K 21:9
    { ratio: 16/9,  width: 2560,  height: 1440  },  // 2K 16:9
    { ratio: 3/2,   width: 2496,  height: 1664  },  // 2K 3:2
    { ratio: 4/3,   width: 2304,  height: 1728  },  // 2K 4:3
    { ratio: 1/1,   width: 2048,  height: 2048  },  // 2K 1:1
    // 竖版
    { ratio: 3/4,   width: 1728,  height: 2304  },  // 2K 3:4
    { ratio: 2/3,   width: 1664,  height: 2496  },  // 2K 2:3
    { ratio: 9/16,  width: 1440,  height: 2560  },  // 2K 9:16
    { ratio: 9/21,  width: 1296,  height: 3024  },  // 2K 9:21
  ];

  const ratioMatch = prompt.match(/(\d+)\s*[：:]\s*(\d+)/);
  if (!ratioMatch) return null; // 没有比例信息，不传宽高，让即梦自动决定

  const w = parseInt(ratioMatch[1]);
  const h = parseInt(ratioMatch[2]);
  if (!w || !h) return null;

  const targetRatio = w / h;
  let best = SUPPORTED_SIZES[0];
  let minDiff = Math.abs(SUPPORTED_SIZES[0].ratio - targetRatio);
  for (const size of SUPPORTED_SIZES) {
    const diff = Math.abs(size.ratio - targetRatio);
    if (diff < minDiff) { minDiff = diff; best = size; }
  }

  console.log(`[即梦] 解析比例 ${w}:${h} → ${best.width}x${best.height}`);
  return { width: best.width, height: best.height };
}

/**
 * 文生图（支持多图输出）
 * @param {string} prompt
 * @param {Object} options - { width, height, count }
 * @returns {Promise<string[]>} 图片 URL 数组
 */
async function generateImage(prompt, options = {}) {
  // 自动从提示词解析比例，options 里的 width/height 可覆盖；没有比例信息则不传宽高
  const parsedRatio = parseAspectRatio(prompt);
  const { width = parsedRatio?.width, height = parsedRatio?.height, count = 1, userId, sourceCardId, boardId } = options;
  console.log(`[即梦] 文生图，提示词: ${prompt.substring(0, 80)}，尺寸: ${width || '自动'}x${height || '自动'}，数量: ${count}`);

  const reqBody = {
    req_key: 'jimeng_t2i_v40',
    prompt,
  };
  // 只有明确指定宽高时才传，否则让即梦自动决定
  if (width && height) {
    reqBody.width = width;
    reqBody.height = height;
  }
  if (count === 1) reqBody.force_single = true;

  const taskId = await submitTask(reqBody);
  return await pollResult(taskId, userId, sourceCardId, boardId);
}

/**
 * 图生图（参考图 + 提示词，支持多图输出）
 * @param {string} prompt
 * @param {Array} images - [{ url, base64, mimeType }]
 * @param {Object} options - { count }
 * @returns {Promise<string[]>} 图片 URL 数组
 */
async function editImage(prompt, images, options = {}) {
  if (!images || images.length === 0) {
    throw new Error('图生图需要至少一张参考图片');
  }

  const { count = 1, width, height, userId, sourceCardId, boardId } = options;
  console.log(`[即梦] 图生图，参考图片数: ${images.length}，提示词: ${prompt.substring(0, 80)}，数量: ${count}`);

  const imageUrls = [];
  for (const img of images) {
    if (img.url) {
      imageUrls.push(img.url);
    } else if (img.base64) {
      console.warn('[即梦] 暂不支持 base64 图片直接传入，跳过');
    }
  }

  const reqBody = {
    req_key: 'jimeng_t2i_v40',
    prompt,
  };
  if (imageUrls.length > 0) reqBody.image_urls = imageUrls;
  // 传入尺寸（以场景图为准）
  if (width) reqBody.width = width;
  if (height) reqBody.height = height;
  if (count === 1) reqBody.force_single = true;

  const taskId = await submitTask(reqBody);
  return await pollResult(taskId, userId, sourceCardId, boardId);
}

module.exports = { generateImage, editImage, getImageSize };
