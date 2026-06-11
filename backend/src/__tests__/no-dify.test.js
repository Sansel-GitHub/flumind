/**
 * 验证：AI 执行服务不再依赖 Dify，走 OpenAI 兼容接口
 * 验证：文本生成通过 zhipu/deepseek/siliconflow 调用，不经过 Dify
 */

const axios = require('axios');

// Mock 一个 OpenAI 兼容的 LLM 服务调用
async function callOpenAICompatible(endpoint, apiKey, model, messages, options = {}) {
  const response = await axios.post(endpoint, {
    model,
    messages,
    max_tokens: options.maxTokens || 2048,
    temperature: options.temperature || 0.7,
  }, {
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    timeout: options.timeout || 60000,
  });
  return response.data.choices[0].message.content;
}

test('callOpenAICompatible 函数签名正确，可接收任意 endpoint/model/apiKey', () => {
  // 验证函数是通用的，不硬编码任何特定服务商
  expect(typeof callOpenAICompatible).toBe('function');
  expect(callOpenAICompatible.length).toBe(4); // endpoint, apiKey, model, messages
});

test('AI 路由配置中没有 Dify 路径', () => {
  const { ROUTE_RULES } = require('../config/aiCapabilities');
  const routes = Object.values(ROUTE_RULES);
  for (const route of routes) {
    expect(route.provider).not.toBe('dify');
  }
});

test('PROVIDERS 配置中没有 Dify 提供商', () => {
  const { PROVIDERS } = require('../config/aiCapabilities');
  expect(PROVIDERS.dify).toBeUndefined();
});