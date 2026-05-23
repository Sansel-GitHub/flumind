/**
 * @module ai.js
 * @description AI 服务配置（兼容层）
 *   1. 从 aiCapabilities 注册表读取所有 AI 服务商配置
 *   2. 保持旧的导出接口（aiConfig, getCurrentProviderConfig, validateConfig, isAdmin）
 *   3. 已有引用此文件的模块无需修改
 * @入口 getCurrentProviderConfig()
 * @核心能力 向后兼容的 AI 配置查询
 */

const {
  PROVIDERS,
  ROUTE_RULES,
  isFeatureEnabled,
  isAdmin,
  getAvailableProviders
} = require('./aiCapabilities');

const aiConfig = {
  provider: process.env.AI_PROVIDER || 'zhipu',
  enabled: isFeatureEnabled(),
  adminEmails: (process.env.AI_ADMIN_EMAILS || 'sansel@zhiyubrand.com')
    .split(',')
    .map(email => email.trim())
    .filter(email => email.length > 0),

  zhipu: PROVIDERS.zhipu,
  deepseek: PROVIDERS.deepseek,

  timeout: parseInt(process.env.AI_TIMEOUT || '300000'),
  maxRetries: parseInt(process.env.AI_MAX_RETRIES || '2'),

  scenarios: ROUTE_RULES
};

function getCurrentProviderConfig() {
  const provider = aiConfig.provider;
  if (PROVIDERS[provider]) {
    return PROVIDERS[provider];
  }
  throw new Error(`不支持的 AI 提供商: ${provider}`);
}

function validateConfig() {
  if (!aiConfig.enabled) {
    return { valid: false, error: 'AI 功能已禁用' };
  }

  const providerConfig = getCurrentProviderConfig();

  if (!providerConfig.apiKey) {
    return {
      valid: false,
      error: `${aiConfig.provider} API Key 未配置`
    };
  }

  if (aiConfig.adminEmails.length === 0) {
    return {
      valid: false,
      error: '管理员邮箱列表为空'
    };
  }

  return { valid: true };
}

module.exports = {
  aiConfig,
  getCurrentProviderConfig,
  validateConfig,
  isAdmin
};
