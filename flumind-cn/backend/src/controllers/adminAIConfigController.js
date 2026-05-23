/**
 * @module adminAIConfigController.js
 * @description 管理员 AI 配置管理控制器
 *   1. 读取/更新 .env 文件中的 AI 配置
 *   2. 获取所有 AI 服务商的配置状态
 *   3. 测试 API 连接
 *   4. 提供 AI 能力注册表摘要给前端管理面板
 * @入口 getConfig()
 * @核心能力 AI 配置的增删改查 + 连接测试
 */

const fs = require('fs').promises;
const path = require('path');
const axios = require('axios');
const {
  PROVIDERS,
  getAllRoutes,
  getAvailableProviders,
  getProviderModels
} = require('../config/aiCapabilities');

function maskApiKey(apiKey) {
  if (!apiKey || apiKey.length < 12) return '****';
  const prefix = apiKey.substring(0, 4);
  const suffix = apiKey.substring(apiKey.length - 4);
  return `${prefix}****...****${suffix}`;
}

async function readEnvConfig() {
  try {
    const envPath = path.join(__dirname, '../../.env');
    const envContent = await fs.readFile(envPath, 'utf8');
    const config = {};
    for (const line of envContent.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const equalIndex = trimmed.indexOf('=');
      if (equalIndex === -1) continue;
      const key = trimmed.substring(0, equalIndex).trim();
      const value = trimmed.substring(equalIndex + 1).trim();
      config[key] = value;
    }
    return config;
  } catch (error) {
    console.error('[Admin AI Config] 读取 .env 文件失败:', error);
    throw new Error('读取配置文件失败');
  }
}

async function writeEnvConfig(updates) {
  try {
    const envPath = path.join(__dirname, '../../.env');
    const envContent = await fs.readFile(envPath, 'utf8');
    let lines = envContent.split('\n');
    const updatedKeys = new Set();

    lines = lines.map(line => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return line;
      const equalIndex = trimmed.indexOf('=');
      if (equalIndex === -1) return line;
      const key = trimmed.substring(0, equalIndex).trim();
      if (updates.hasOwnProperty(key)) {
        updatedKeys.add(key);
        return `${key}=${updates[key]}`;
      }
      return line;
    });

    for (const [key, value] of Object.entries(updates)) {
      if (!updatedKeys.has(key)) {
        lines.push(`${key}=${value}`);
      }
    }

    await fs.writeFile(envPath, lines.join('\n'), 'utf8');
    console.log('[Admin AI Config] 配置已写入 .env 文件');
  } catch (error) {
    console.error('[Admin AI Config] 写入 .env 文件失败:', error);
    throw new Error('写入配置文件失败');
  }
}

async function getConfig(req, res) {
  try {
    const envConfig = await readEnvConfig();

    const providerStatuses = {};
    for (const [id, provider] of Object.entries(PROVIDERS)) {
      const hasKey = !!(envConfig[Object.keys(envConfig).find(k =>
        k.includes(id.toUpperCase()) && k.includes('KEY')
      )] || provider.apiKey || provider.accessKeyId);

      providerStatuses[id] = {
        id,
        name: provider.name,
        description: provider.description,
        configured: hasKey,
        endpoint: provider.endpoint,
        models: {}
      };

      for (const [modelType, modelConfig] of Object.entries(provider.models || {})) {
        providerStatuses[id].models[modelType] = {
          primary: modelConfig.primary,
          available: modelConfig.available
        };
      }
    }

    const config = {
      provider: envConfig.AI_PROVIDER || 'zhipu',
      zhipu: {
        apiKey: maskApiKey(envConfig.ZHIPU_API_KEY || ''),
        model: envConfig.ZHIPU_MODEL || 'glm-4-plus',
        maxTokens: parseInt(envConfig.AI_MAX_TOKENS || '4000'),
        temperature: parseFloat(envConfig.AI_TEMPERATURE || '0.7')
      },
      deepseek: {
        apiKey: maskApiKey(envConfig.DEEPSEEK_API_KEY || ''),
        model: envConfig.DEEPSEEK_MODEL || 'deepseek-chat',
        maxTokens: parseInt(envConfig.AI_MAX_TOKENS || '8000'),
        temperature: parseFloat(envConfig.AI_TEMPERATURE || '0.7')
      },
      timeout: parseInt(envConfig.AI_TIMEOUT || '300000'),
      providers: providerStatuses,
      routes: getAllRoutes()
    };

    res.json({ success: true, data: config });
  } catch (error) {
    console.error('[Admin AI Config] 获取配置失败:', error);
    res.status(500).json({
      success: false,
      error: { code: 'GET_CONFIG_FAILED', message: error.message || '获取配置失败' }
    });
  }
}

async function updateConfig(req, res) {
  try {
    const { provider, zhipu, deepseek, timeout } = req.body;

    if (provider && !['zhipu', 'deepseek'].includes(provider)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_PROVIDER', message: '无效的 AI 提供商，支持: zhipu, deepseek' }
      });
    }

    const updates = {};

    if (provider) updates.AI_PROVIDER = provider;

    if (zhipu) {
      if (zhipu.apiKey && !zhipu.apiKey.includes('****')) {
        if (!zhipu.apiKey.startsWith('sk-') && !zhipu.apiKey.includes('.')) {
          return res.status(400).json({
            success: false,
            error: { code: 'INVALID_API_KEY', message: 'API Key 格式无效' }
          });
        }
        updates.ZHIPU_API_KEY = zhipu.apiKey;
      }
      if (zhipu.model) updates.ZHIPU_MODEL = zhipu.model;
      if (zhipu.maxTokens !== undefined) {
        const maxTokens = parseInt(zhipu.maxTokens);
        if (maxTokens < 100 || maxTokens > 32000) {
          return res.status(400).json({
            success: false,
            error: { code: 'INVALID_MAX_TOKENS', message: 'maxTokens 应在 100-32000 之间' }
          });
        }
        updates.AI_MAX_TOKENS = maxTokens.toString();
      }
      if (zhipu.temperature !== undefined) {
        const temperature = parseFloat(zhipu.temperature);
        if (temperature < 0 || temperature > 1) {
          return res.status(400).json({
            success: false,
            error: { code: 'INVALID_TEMPERATURE', message: 'temperature 应在 0-1 之间' }
          });
        }
        updates.AI_TEMPERATURE = temperature.toString();
      }
    }

    if (deepseek) {
      if (deepseek.apiKey && !deepseek.apiKey.includes('****')) {
        if (!deepseek.apiKey.startsWith('sk-')) {
          return res.status(400).json({
            success: false,
            error: { code: 'INVALID_API_KEY', message: 'API Key 格式无效（应以 sk- 开头）' }
          });
        }
        updates.DEEPSEEK_API_KEY = deepseek.apiKey;
      }
      if (deepseek.model) updates.DEEPSEEK_MODEL = deepseek.model;
    }

    if (timeout !== undefined) {
      const timeoutMs = parseInt(timeout);
      if (timeoutMs < 10000 || timeoutMs > 300000) {
        return res.status(400).json({
          success: false,
          error: { code: 'INVALID_TIMEOUT', message: 'timeout 应在 10000-300000 毫秒之间' }
        });
      }
      updates.AI_TIMEOUT = timeoutMs.toString();
    }

    await writeEnvConfig(updates);
    console.log('[Admin AI Config] 配置已更新:', Object.keys(updates));

    res.json({
      success: true,
      message: '配置已保存，请重启后端服务使配置生效',
      data: {
        needRestart: true,
        restartCommand: 'pm2 restart flumind-backend',
        updatedKeys: Object.keys(updates)
      }
    });
  } catch (error) {
    console.error('[Admin AI Config] 更新配置失败:', error);
    res.status(500).json({
      success: false,
      error: { code: 'UPDATE_CONFIG_FAILED', message: error.message || '更新配置失败' }
    });
  }
}

async function testConnection(req, res) {
  try {
    const { provider, apiKey, model } = req.body;

    if (!provider || !apiKey || !model) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: '缺少必需参数: provider, apiKey, model' }
      });
    }

    if (!['zhipu', 'deepseek'].includes(provider)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_PROVIDER', message: '无效的 AI 提供商' }
      });
    }

    const endpoint = provider === 'zhipu'
      ? 'https://open.bigmodel.cn/api/paas/v4/chat/completions'
      : 'https://api.deepseek.com/v1/chat/completions';

    const requestData = {
      model,
      messages: [{ role: 'user', content: 'test' }],
      max_tokens: 10
    };

    const startTime = Date.now();

    try {
      const response = await axios.post(endpoint, requestData, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        timeout: 10000
      });

      const responseTime = Date.now() - startTime;

      if (response.data && (response.data.choices || response.data.output)) {
        console.log(`[Admin AI Config] API 连接测试成功: ${provider} (${responseTime}ms)`);
        return res.json({
          success: true,
          message: '连接成功',
          data: { provider, model, responseTime }
        });
      } else {
        throw new Error('API 响应格式异常');
      }
    } catch (apiError) {
      console.error('[Admin AI Config] API 连接测试失败:', apiError.message);
      let errorMessage = 'API 连接失败';

      if (apiError.response) {
        const status = apiError.response.status;
        const data = apiError.response.data;
        if (status === 401) errorMessage = 'API Key 无效或已过期';
        else if (status === 403) errorMessage = '无权访问该 API';
        else if (status === 429) errorMessage = 'API 调用频率超限';
        else if (data && data.error) errorMessage = data.error.message || data.error;
        else errorMessage = `API 错误 (${status})`;
      } else if (apiError.code === 'ECONNABORTED') {
        errorMessage = '连接超时，请检查网络';
      } else if (apiError.code === 'ENOTFOUND') {
        errorMessage = '无法解析 API 域名';
      } else if (apiError.message) {
        errorMessage = apiError.message;
      }

      return res.status(400).json({
        success: false,
        error: { code: 'CONNECTION_TEST_FAILED', message: errorMessage }
      });
    }
  } catch (error) {
    console.error('[Admin AI Config] 测试连接失败:', error);
    res.status(500).json({
      success: false,
      error: { code: 'TEST_CONNECTION_FAILED', message: error.message || '测试连接失败' }
    });
  }
}

async function getCapabilitiesSummary(req, res) {
  try {
    const providers = getAvailableProviders();
    const routes = getAllRoutes();

    res.json({
      success: true,
      data: {
        providers,
        routes,
        totalProviders: providers.length,
        configuredProviders: providers.filter(p => p.configured).length
      }
    });
  } catch (error) {
    console.error('[Admin AI Config] 获取能力摘要失败:', error);
    res.status(500).json({
      success: false,
      error: { code: 'GET_CAPABILITIES_FAILED', message: error.message }
    });
  }
}

module.exports = {
  getConfig,
  updateConfig,
  testConnection,
  getCapabilitiesSummary
};
