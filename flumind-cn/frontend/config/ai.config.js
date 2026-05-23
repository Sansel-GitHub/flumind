/**
 * @module ai.config.js
 * @description 前端 AI 配置映射表
 *   1. 定义路由类型 → 服务商的映射关系（与后端 aiCapabilities.js 保持一致）
 *   2. 提供前端需要的 AI 卡片默认配置（不再硬编码模型名）
 *   3. 管理面板通过 API 从后端读取最新配置，不再前端写死模型列表
 *   4. 所有 AI 相关的"前端默认值"统一在此文件定义
 * @入口 getRouteConfig(routeType)
 * @核心能力 前端 AI 配置的唯一定义源
 */

export const RouteType = {
  TEXT_TO_TEXT: 'text-to-text',
  TEXT_TO_IMAGE: 'text-to-image',
  IMAGE_TO_IMAGE: 'image-to-image',
  IMAGE_VISION: 'image-vision'
};

export const ROUTE_PROVIDER_MAP = {
  [RouteType.TEXT_TO_TEXT]: { provider: 'zhipu', label: '📝 文生文 → 智谱' },
  [RouteType.TEXT_TO_IMAGE]: { provider: 'jimeng', label: '🎨 文生图 → 即梦' },
  [RouteType.IMAGE_TO_IMAGE]: { provider: 'jimeng', label: '🖼️ 图生图 → 即梦' },
  [RouteType.IMAGE_VISION]: { provider: 'siliconflow', label: '👁️ 图像识别 → 硅基流动' }
};

export const AI_CARD_DEFAULTS = {
  'ai-prompt': {
    title: '🤖 AI 提示',
    content: '输入您的 AI 提示...',
    color: 'mint',
    aiConfig: {}
  },
  'ai-result': {
    title: '📊 AI 结果',
    content: '等待 AI 执行结果...',
    color: 'mint',
    aiConfig: {}
  }
};

export const AI_EXECUTION_DEFAULTS = {
  timeout: 5 * 60 * 1000,
  maxContextLength: 4000
};

export function getRouteConfig(routeType) {
  return ROUTE_PROVIDER_MAP[routeType] || null;
}

export function getRouteLabel(routeType) {
  const config = ROUTE_PROVIDER_MAP[routeType];
  return config ? config.label : '❓ 未知路由';
}

export function getAICardDefaults(aiType) {
  return AI_CARD_DEFAULTS[aiType] || AI_CARD_DEFAULTS['ai-prompt'];
}
