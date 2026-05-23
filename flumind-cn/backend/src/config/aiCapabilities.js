/**
 * @module aiCapabilities.js
 * @description AI 能力注册表 - 所有 AI 服务的唯一配置源
 *   1. 声明式定义所有 AI 服务商（provider）的连接参数和可用模型
 *   2. 声明式定义路由规则（什么场景走什么服务商）
 *   3. 提供统一的查询接口：getProvider / getRoute / getAvailableProviders
 *   4. 所有 AI 相关的服务文件只从这里读取配置，不再各自硬编码
 * @入口 getProviderConfig(providerId)
 * @核心能力 一处定义、全局生效的 AI 能力管理
 */

require('dotenv').config();

// ============================================================
// 1. Provider 定义：每个 AI 服务商的连接参数和模型列表
// ============================================================

const PROVIDERS = {
  zhipu: {
    id: 'zhipu',
    name: '智谱 AI',
    description: 'GLM 系列大模型，文生文（降级备用）',
    apiKey: process.env.ZHIPU_API_KEY || '',
    endpoint: process.env.ZHIPU_ENDPOINT || 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    models: {
      chat: {
        primary: process.env.ZHIPU_MODEL || 'glm-4-flash',
        available: [
          { id: 'glm-4-plus', label: 'GLM-4-Plus（推荐）', tier: 'pro' },
          { id: 'glm-4-0520', label: 'GLM-4-0520', tier: 'pro' },
          { id: 'glm-4', label: 'GLM-4', tier: 'standard' },
          { id: 'glm-4-air', label: 'GLM-4-Air', tier: 'standard' },
          { id: 'glm-4-airx', label: 'GLM-4-AirX', tier: 'standard' },
          { id: 'glm-4-flash', label: 'GLM-4-Flash（免费快速）', tier: 'free' }
        ]
      },
      vision: {
        primary: 'glm-4.6v',
        available: [
          { id: 'glm-4.6v', label: 'GLM-4.6V（最新）', tier: 'pro' }
        ]
      }
    },
    defaults: {
      maxTokens: parseInt(process.env.AI_MAX_TOKENS || '32000'),
      temperature: parseFloat(process.env.AI_TEMPERATURE || '0.7'),
      timeout: parseInt(process.env.AI_TIMEOUT || '90000')
    }
  },

  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    description: 'DeepSeek 大模型，文生文',
    apiKey: process.env.DEEPSEEK_API_KEY || '',
    endpoint: 'https://api.deepseek.com/v1/chat/completions',
    models: {
      chat: {
        primary: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
        available: [
          { id: 'deepseek-chat', label: 'DeepSeek-Chat（推荐）', tier: 'pro' },
          { id: 'deepseek-reasoner', label: 'DeepSeek-Reasoner', tier: 'pro' }
        ]
      }
    },
    defaults: {
      maxTokens: parseInt(process.env.AI_MAX_TOKENS || '32000'),
      temperature: parseFloat(process.env.AI_TEMPERATURE || '0.7'),
      timeout: parseInt(process.env.AI_TIMEOUT || '90000')
    }
  },

  jimeng: {
    id: 'jimeng',
    name: '即梦（火山引擎）',
    description: '文生图 / 图生图',
    apiKey: '',
    accessKeyId: process.env.VOLCENGINE_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.VOLCENGINE_SECRET_ACCESS_KEY || '',
    endpoint: 'https://visual.volcengineapi.com',
    region: 'cn-north-1',
    service: 'cv',
    version: '2022-08-31',
    reqKey: 'jimeng_t2i_v40',
    models: {
      imageGen: {
        primary: 'jimeng-4.0',
        available: [
          { id: 'jimeng-4.0', label: '即梦 4.0（推荐）', tier: 'pro' }
        ]
      }
    },
    defaults: {
      pollInterval: 2000,
      pollMaxTimes: 30,
      timeout: 60000
    }
  },

  siliconflow: {
    id: 'siliconflow',
    name: '硅基流动',
    description: 'Vision 图片识别 / 图片生成 / 图片编辑',
    apiKey: process.env.SILICONFLOW_API_KEY || '',
    endpoint: process.env.SILICONFLOW_BASE_URL || 'https://api.siliconflow.cn/v1',
    models: {
      chat: {
        primary: process.env.SILICONFLOW_CHAT_MODEL || 'Qwen/Qwen3-8B',
        available: [
          { id: 'Qwen/Qwen3-8B', label: 'Qwen3-8B（推荐）', tier: 'free' }
        ]
      },
      vision: {
        primary: process.env.SILICONFLOW_VISION_MODEL || 'Qwen/Qwen2.5-VL-32B-Instruct',
        available: [
          { id: 'Qwen/Qwen2.5-VL-32B-Instruct', label: 'Qwen2.5-VL-32B（推荐）', tier: 'pro' }
        ]
      },
      imageGen: {
        primary: process.env.SILICONFLOW_IMAGE_GEN_MODEL || 'black-forest-labs/FLUX.1-schnell',
        available: [
          { id: 'black-forest-labs/FLUX.1-schnell', label: 'FLUX.1-schnell', tier: 'free' }
        ]
      },
      imageEdit: {
        primary: process.env.SILICONFLOW_IMAGE_EDIT_MODEL || 'Qwen/Qwen-Image-Edit-2509',
        available: [
          { id: 'Qwen/Qwen-Image-Edit-2509', label: 'Qwen-Image-Edit', tier: 'pro' }
        ]
      }
    },
    defaults: {
      maxTokens: 2048,
      temperature: 0.7,
      timeout: 300000
    }
  }
};

// ============================================================
// 2. 路由规则：什么场景走什么服务商
// ============================================================

const ROUTE_RULES = {
  'text-to-text': {
    provider: 'zhipu',
    description: '文生文 → 智谱（降级备用）',
    keywords: []
  },
  'text-to-image': {
    provider: 'jimeng',
    description: '文生图 → 即梦',
    keywords: [
      '生图', '出图', '画图', '绘图', '作图', '做图',
      '生成图', '生成图片', '图片生成', '生成一张', '生成一幅',
      '做这个', '做一个', '做一张', '做一幅', '帮我做',
      '海报', '生成海报', '设计图', '概念图', '效果图', '渲染图',
      '字体设计', '排版设计', '视觉设计', '平面设计',
      'ip设计', 'ip形象', '角色设计', '吉祥物', '卡通形象', '品牌设计',
      'logo设计', '插画', '插图', '手绘', '漫画', '3d插画',
      'generate image', 'create image', 'draw', 'poster',
      'ip design', 'character design', 'mascot', 'illustration', 'logo design'
    ]
  },
  'image-to-image': {
    provider: 'jimeng',
    description: '图生图 → 即梦',
    keywords: []
  },
  'image-vision': {
    provider: 'siliconflow',
    description: '图像识别 → 硅基流动',
    keywords: [
      '分析图片', '识别图片', '分析这张图片', '识别这张图片',
      '倒推这张图片', '倒推提示词', '描述这张图片', '图片提示词',
      '这张图的提示词', '图的提示词', '描述图',
      'describe this image', 'analyze this image', 'what is this image'
    ]
  }
};

// ============================================================
// 3. 功能开关和管理员
// ============================================================

const FEATURE_FLAGS = {
  enabled: process.env.AI_FEATURE_ENABLED !== 'false',
  adminEmails: (process.env.AI_ADMIN_EMAILS || 'sansel@zhiyubrand.com')
    .split(',')
    .map(email => email.trim())
    .filter(email => email.length > 0)
};

// ============================================================
// 4. 查询接口
// ============================================================

function getProviderConfig(providerId) {
  const provider = PROVIDERS[providerId];
  if (!provider) return null;
  return provider;
}

function getProviderEndpoint(providerId) {
  const provider = PROVIDERS[providerId];
  return provider ? provider.endpoint : null;
}

function getProviderModel(providerId, modelType = 'chat') {
  const provider = PROVIDERS[providerId];
  if (!provider || !provider.models[modelType]) return null;
  return provider.models[modelType].primary;
}

function getProviderModels(providerId, modelType = 'chat') {
  const provider = PROVIDERS[providerId];
  if (!provider || !provider.models[modelType]) return [];
  return provider.models[modelType].available;
}

function getRoute(routeType) {
  return ROUTE_RULES[routeType] || null;
}

function getRouteProvider(routeType) {
  const rule = ROUTE_RULES[routeType];
  return rule ? rule.provider : null;
}

function getAllRoutes() {
  return Object.entries(ROUTE_RULES).map(([type, rule]) => ({
    type,
    provider: rule.provider,
    description: rule.description
  }));
}

function getAvailableProviders() {
  return Object.values(PROVIDERS).map(p => ({
    id: p.id,
    name: p.name,
    description: p.description,
    hasApiKey: !!(p.apiKey || p.accessKeyId),
    configured: !!(p.apiKey || p.accessKeyId)
  }));
}

function getAllProviders() {
  return PROVIDERS;
}

function isFeatureEnabled() {
  return FEATURE_FLAGS.enabled;
}

function isAdmin(userEmail) {
  if (!userEmail) return false;
  return FEATURE_FLAGS.adminEmails.includes(userEmail.toLowerCase());
}

function getVisionKeywords() {
  return ROUTE_RULES['image-vision'].keywords;
}

function getTextToImageKeywords() {
  return ROUTE_RULES['text-to-image'].keywords;
}

module.exports = {
  PROVIDERS,
  ROUTE_RULES,
  FEATURE_FLAGS,
  getProviderConfig,
  getProviderEndpoint,
  getProviderModel,
  getProviderModels,
  getRoute,
  getRouteProvider,
  getAllRoutes,
  getAvailableProviders,
  getAllProviders,
  isFeatureEnabled,
  isAdmin,
  getVisionKeywords,
  getTextToImageKeywords
};
