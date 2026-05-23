/**
 * @module siliconflowService.js
 * @description 硅基流动 API 服务
 *   1. Vision 图片理解（支持多图 + 文字混合输入）
 *   2. 图片生成（文生图）
 *   3. 图片编辑（图生图）
 *   4. 所有配置从 aiCapabilities 注册表读取
 * @入口 analyzeImages()
 * @核心能力 图片理解与生成
 */

const axios = require('axios');
const { getProviderConfig, getProviderModel } = require('../config/aiCapabilities');

const _cfg = getProviderConfig('siliconflow');
const BASE_URL = _cfg.endpoint;
const API_KEY = _cfg.apiKey;
const VISION_MODEL = getProviderModel('siliconflow', 'vision');
const IMAGE_GEN_MODEL = getProviderModel('siliconflow', 'imageGen');
const IMAGE_EDIT_MODEL = getProviderModel('siliconflow', 'imageEdit');

// 创建 axios 实例
const client = axios.create({
  baseURL: BASE_URL,
  timeout: 300000,
  headers: {
    'Authorization': `Bearer ${API_KEY}`,
    'Content-Type': 'application/json'
  }
});

/**
 * Vision：理解图片内容（支持多张图片 + 文字混合输入）
 * @param {string} prompt - 用户提示词
 * @param {Array} images - 图片数组，每项为 { url } 或 { base64, mimeType }
 * @param {string} textContext - 额外的文字上下文
 * @returns {Promise<string>} AI 理解结果
 */
async function analyzeImages(prompt, images = [], textContext = '') {
  if (!API_KEY) throw new Error('SILICONFLOW_API_KEY 未配置');

  // 构建消息内容（文字 + 图片混合）
  const content = [];

  // 先加文字上下文
  if (textContext) {
    content.push({ type: 'text', text: textContext });
  }

  // 加入图片，支持公网 URL 和 base64 两种格式
  for (const img of images) {
    // 优先处理 base64 格式（前端传来的本地图片）
    if (img.base64) {
      const mimeType = img.mimeType || 'image/webp';
      const dataUrl = `data:${mimeType};base64,${img.base64}`;
      console.log(`[SiliconFlow] 添加 base64 图片: ${mimeType}, 大小约 ${Math.round(img.base64.length * 0.75 / 1024)}KB`);
      content.push({
        type: 'image_url',
        image_url: { url: dataUrl }
      });
      continue;
    }

    const imageUrl = img.url || '';

    // 处理本地后端 URL（localhost 或相对路径，硅基流动无法访问）
    if (imageUrl.includes('localhost') || imageUrl.includes('127.0.0.1')) {
      console.log('[SiliconFlow] 检测到本地 URL，尝试读取文件转 base64:', imageUrl);
      try {
        const path = require('path');
        const fs = require('fs');
        // 从 URL 提取文件名，例如 http://localhost:3000/api/upload/files/xxx.webp
        const urlPath = new URL(imageUrl).pathname; // /api/upload/files/xxx.webp
        const filename = urlPath.split('/').pop();
        const uploadDir = process.env.UPLOAD_DIR || './uploads';
        const filePath = path.resolve(uploadDir, filename);
        if (fs.existsSync(filePath)) {
          const fileBuffer = fs.readFileSync(filePath);
          const base64 = fileBuffer.toString('base64');
          // 根据扩展名判断 mimeType
          const ext = filename.split('.').pop().toLowerCase();
          const mimeMap = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
          const mimeType = mimeMap[ext] || 'image/jpeg';
          const dataUrl = `data:${mimeType};base64,${base64}`;
          console.log(`[SiliconFlow] 本地文件转 base64 成功: ${filename}, ${mimeType}, 约${Math.round(base64.length * 0.75 / 1024)}KB`);
          content.push({ type: 'image_url', image_url: { url: dataUrl } });
        } else {
          console.warn('[SiliconFlow] 本地文件不存在:', filePath);
        }
      } catch (e) {
        console.warn('[SiliconFlow] 本地 URL 处理失败:', e.message);
      }
      continue;
    }

    // 过滤掉 blob URL（后端无法访问）
    if (imageUrl.startsWith('blob:')) {
      console.warn('[SiliconFlow] 跳过 blob URL（后端无法访问）:', imageUrl.substring(0, 50));
      continue;
    }

    // 过滤掉相对路径
    if (imageUrl.startsWith('/') || imageUrl.startsWith('./')) {
      console.warn('[SiliconFlow] 跳过相对路径图片:', imageUrl);
      continue;
    }

    // 过滤掉空 URL 或非 http URL
    if (!imageUrl || !imageUrl.startsWith('http')) {
      console.warn('[SiliconFlow] 跳过无效图片 URL:', imageUrl);
      continue;
    }

    console.log('[SiliconFlow] 添加公网图片:', imageUrl.substring(0, 80));
    content.push({
      type: 'image_url',
      image_url: { url: imageUrl }
    });
  }

  // 加入主提示词
  content.push({ type: 'text', text: prompt });

  // 如果没有有效图片，降级为纯文字
  const hasImages = content.some(c => c.type === 'image_url');
  if (!hasImages) {
    console.warn('[SiliconFlow] 没有有效图片，降级为纯文字模式');
    // 用智谱 AI 处理纯文字
    const axios = require('axios');
    const zhipuKey = process.env.ZHIPU_API_KEY;
    const zhipuEndpoint = process.env.ZHIPU_ENDPOINT || 'https://open.bigmodel.cn/api/paas/v4/chat/completions';
    const zhipuModel = process.env.ZHIPU_MODEL || 'glm-4-flash';
    const textPrompt = textContext ? `${textContext}\n\n${prompt}` : prompt;
    const resp = await axios.post(zhipuEndpoint, {
      model: zhipuModel,
      messages: [{ role: 'user', content: textPrompt }],
      max_tokens: 2048
    }, {
      headers: { 'Authorization': `Bearer ${zhipuKey}`, 'Content-Type': 'application/json' },
      timeout: 60000
    });
    return resp.data.choices[0].message.content;
  }

  console.log(`[SiliconFlow] Vision 请求: model=${VISION_MODEL}, 图片数=${content.filter(c => c.type === 'image_url').length}`);
  console.log('[SiliconFlow] content 详情:', JSON.stringify(content.map(c => c.type === 'image_url' ? { type: 'image_url', url: c.image_url.url.substring(0, 80) } : c)));

  let response;
  try {
    response = await client.post('/chat/completions', {
      model: VISION_MODEL,
      messages: [{ role: 'user', content }],
      max_tokens: 2048,
      temperature: 0.7
    });
  } catch (err) {
    // 打印硅基流动返回的具体错误信息
    console.error('[SiliconFlow] 400 错误详情:', JSON.stringify(err.response?.data));
    throw err;
  }

  return response.data.choices[0].message.content;
}

/**
 * 图片生成（文生图）
 * @param {string} prompt - 图片描述提示词
 * @param {Object} options - 可选参数
 * @returns {Promise<string>} 生成图片的 URL
 */
async function generateImage(prompt, options = {}) {
  if (!API_KEY) throw new Error('SILICONFLOW_API_KEY 未配置');

  const {
    width = 1024,
    height = 1024,
    steps = 4,  // FLUX.1-schnell 推荐 4 步
    guidance_scale = 3.5
  } = options;

  const response = await client.post('/images/generations', {
    model: IMAGE_GEN_MODEL,
    prompt,
    image_size: `${width}x${height}`,
    num_inference_steps: steps,
    guidance_scale
  });

  const imageUrl = response.data.images?.[0]?.url;
  if (!imageUrl) throw new Error('图片生成失败：未返回图片 URL');

  return imageUrl;
}

/**
 * 图片编辑（图生图，支持把元素合成到场景中）
 * @param {string} prompt - 编辑指令
 * @param {Array} inputImages - 输入图片数组 [{ url }]
 * @returns {Promise<string>} 编辑后图片的 URL
 */
async function editImage(prompt, inputImages = []) {
  if (!API_KEY) throw new Error('SILICONFLOW_API_KEY 未配置');
  if (inputImages.length === 0) throw new Error('图片编辑需要至少一张输入图片');

  // 多张图片时：先用 Vision 理解所有图片内容，再生成合成图
  if (inputImages.length > 1) {
    // 第一步：用 Vision 理解所有图片
    const visionPrompt = '请详细描述这些图片的内容，包括主体、风格、颜色、背景等细节。';
    const descriptions = await analyzeImages(visionPrompt, inputImages);

    // 第二步：构建合成提示词，用图片生成 API 生成结果
    const compositePrompt = `${prompt}\n\n参考图片内容：${descriptions}`;
    return await generateImage(compositePrompt);
  }

  // 单张图片：直接用 Qwen-Image-Edit 编辑
  const response = await client.post('/images/generations', {
    model: IMAGE_EDIT_MODEL,
    prompt,
    image: inputImages[0].url,
    image_size: '1024x1024'
  });

  const imageUrl = response.data.images?.[0]?.url;
  if (!imageUrl) throw new Error('图片编辑失败：未返回图片 URL');

  return imageUrl;
}

/**
 * 检查 API 连通性
 */
async function checkHealth() {
  if (!API_KEY) return { healthy: false, error: 'API Key 未配置' };

  try {
    await client.get('/models', { timeout: 5000 });
    return { healthy: true };
  } catch (error) {
    return { healthy: false, error: error.message };
  }
}

module.exports = {
  analyzeImages,
  generateImage,
  editImage,
  checkHealth
};
