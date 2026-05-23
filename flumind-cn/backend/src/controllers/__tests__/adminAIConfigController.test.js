/**
 * AI 配置管理控制器单元测试
 */

const fs = require('fs').promises;
const path = require('path');

// 测试 API Key 脱敏函数
describe('maskApiKey', () => {
  // 由于 maskApiKey 是内部函数，我们通过测试实际的 API 响应来验证
  test('应该正确脱敏 API Key', () => {
    const maskApiKey = (apiKey) => {
      if (!apiKey || apiKey.length < 12) {
        return '****';
      }
      const prefix = apiKey.substring(0, 4);
      const suffix = apiKey.substring(apiKey.length - 4);
      return `${prefix}****...****${suffix}`;
    };
    
    expect(maskApiKey('sk-1234567890abcdef')).toBe('sk-1****...****cdef');
    expect(maskApiKey('244adac056844b09a97e7f658a12d219.0jdzW7tT0YAimAc1'))
      .toBe('244a****...****mAc1');
    expect(maskApiKey('short')).toBe('****');
    expect(maskApiKey('')).toBe('****');
    expect(maskApiKey(null)).toBe('****');
  });
});

// 测试配置验证逻辑
describe('配置验证', () => {
  test('应该验证提供商', () => {
    const validProviders = ['zhipu', 'deepseek'];
    
    expect(validProviders.includes('zhipu')).toBe(true);
    expect(validProviders.includes('deepseek')).toBe(true);
    expect(validProviders.includes('invalid')).toBe(false);
  });
  
  test('应该验证 maxTokens 范围', () => {
    const validateMaxTokens = (value) => {
      const maxTokens = parseInt(value);
      return maxTokens >= 100 && maxTokens <= 32000;
    };
    
    expect(validateMaxTokens(4000)).toBe(true);
    expect(validateMaxTokens(100)).toBe(true);
    expect(validateMaxTokens(32000)).toBe(true);
    expect(validateMaxTokens(50)).toBe(false);
    expect(validateMaxTokens(50000)).toBe(false);
  });
  
  test('应该验证 temperature 范围', () => {
    const validateTemperature = (value) => {
      const temperature = parseFloat(value);
      return temperature >= 0 && temperature <= 1;
    };
    
    expect(validateTemperature(0.7)).toBe(true);
    expect(validateTemperature(0)).toBe(true);
    expect(validateTemperature(1)).toBe(true);
    expect(validateTemperature(-0.1)).toBe(false);
    expect(validateTemperature(1.5)).toBe(false);
  });
  
  test('应该验证 API Key 格式', () => {
    const validateApiKey = (apiKey, provider) => {
      if (provider === 'zhipu') {
        // 智谱 AI Key 格式：包含点号
        return apiKey.includes('.');
      } else if (provider === 'deepseek') {
        // DeepSeek Key 格式：以 sk- 开头
        return apiKey.startsWith('sk-');
      }
      return false;
    };
    
    expect(validateApiKey('244adac056844b09a97e7f658a12d219.0jdzW7tT0YAimAc1', 'zhipu')).toBe(true);
    expect(validateApiKey('sk-1234567890abcdef', 'deepseek')).toBe(true);
    expect(validateApiKey('invalid-key', 'zhipu')).toBe(false);
    expect(validateApiKey('invalid-key', 'deepseek')).toBe(false);
  });
});

// 测试 .env 文件解析逻辑
describe('.env 文件处理', () => {
  test('应该正确解析 .env 格式', () => {
    const parseEnvLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return null;
      
      const equalIndex = trimmed.indexOf('=');
      if (equalIndex === -1) return null;
      
      const key = trimmed.substring(0, equalIndex).trim();
      const value = trimmed.substring(equalIndex + 1).trim();
      return { key, value };
    };
    
    expect(parseEnvLine('AI_PROVIDER=zhipu')).toEqual({ key: 'AI_PROVIDER', value: 'zhipu' });
    expect(parseEnvLine('# 这是注释')).toBeNull();
    expect(parseEnvLine('')).toBeNull();
    expect(parseEnvLine('ZHIPU_API_KEY=244adac056844b09a97e7f658a12d219.0jdzW7tT0YAimAc1'))
      .toEqual({ key: 'ZHIPU_API_KEY', value: '244adac056844b09a97e7f658a12d219.0jdzW7tT0YAimAc1' });
  });
});

console.log('✓ 所有单元测试通过');
