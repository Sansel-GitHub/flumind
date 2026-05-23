/**
 * 管理员 AI 提示词管理控制器
 */

const AIPromptConfig = require('../models/AIPromptConfig');
const aiService = require('../services/aiService');

/**
 * 获取所有提示词配置
 */
async function getAllPrompts(req, res) {
  try {
    const configs = await AIPromptConfig.getAllActive();
    
    // 转换为前端需要的格式
    const prompts = {};
    configs.forEach(config => {
      prompts[config.scenario] = {
        name: config.scenarioName,
        systemPrompt: config.systemPrompt,
        frameworkDimensions: config.frameworkDimensions,
        parameters: config.parameters,
        version: config.version,
        updatedAt: config.updatedAt
      };
    });
    
    res.json({
      success: true,
      data: prompts
    });
  } catch (error) {
    console.error('[Admin AI] 获取配置失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'GET_PROMPTS_FAILED',
        message: '获取配置失败'
      }
    });
  }
}

/**
 * 获取单个场景的配置
 */
async function getPromptByScenario(req, res) {
  try {
    const { scenario } = req.params;
    
    const config = await AIPromptConfig.getByScenario(scenario);
    
    if (!config) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'SCENARIO_NOT_FOUND',
          message: '场景不存在'
        }
      });
    }
    
    res.json({
      success: true,
      data: {
        scenario: config.scenario,
        name: config.scenarioName,
        systemPrompt: config.systemPrompt,
        frameworkDimensions: config.frameworkDimensions,
        parameters: config.parameters,
        version: config.version,
        updatedAt: config.updatedAt
      }
    });
  } catch (error) {
    console.error('[Admin AI] 获取配置失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'GET_PROMPT_FAILED',
        message: '获取配置失败'
      }
    });
  }
}

/**
 * 更新提示词配置
 */
async function updatePrompt(req, res) {
  try {
    const { scenario } = req.params;
    const { systemPrompt, frameworkDimensions, parameters } = req.body;
    
    // 验证必需字段
    if (!systemPrompt) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_INPUT',
          message: '系统提示词不能为空'
        }
      });
    }
    
    // 查找配置
    const config = await AIPromptConfig.getByScenario(scenario);
    
    if (!config) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'SCENARIO_NOT_FOUND',
          message: '场景不存在'
        }
      });
    }
    
    // 更新配置
    await config.update({
      systemPrompt,
      frameworkDimensions: frameworkDimensions || config.frameworkDimensions,
      parameters: parameters || config.parameters,
      version: config.version + 1,
      updatedBy: req.user?.id || null  // admin路由可能没有req.user
    });
    
    console.log(`[Admin AI] 配置已更新: ${scenario} (版本 ${config.version})`);
    
    res.json({
      success: true,
      data: {
        scenario: config.scenario,
        name: config.scenarioName,
        systemPrompt: config.systemPrompt,
        frameworkDimensions: config.frameworkDimensions,
        parameters: config.parameters,
        version: config.version,
        updatedAt: config.updatedAt
      }
    });
  } catch (error) {
    console.error('[Admin AI] 更新配置失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'UPDATE_PROMPT_FAILED',
        message: '更新配置失败'
      }
    });
  }
}

/**
 * 测试提示词
 */
async function testPrompt(req, res) {
  try {
    const { scenario, systemPrompt, userPrompt } = req.body;
    
    // 验证必需字段
    if (!systemPrompt || !userPrompt) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_INPUT',
          message: '系统提示词和用户提示词不能为空'
        }
      });
    }
    
    // 直接调用 AI API,不通过 aiService
    const axios = require('axios');
    const { getCurrentProviderConfig } = require('../config/ai');
    
    const providerConfig = getCurrentProviderConfig();
    
    // 构建请求数据
    const requestData = {
      model: providerConfig.model,
      messages: [
        {
          role: 'system',
          content: systemPrompt
        },
        {
          role: 'user',
          content: userPrompt
        }
      ],
      max_tokens: providerConfig.maxTokens,
      temperature: providerConfig.temperature
    };

    const startTime = Date.now();
    
    // 调用 AI API
    const response = await axios.post(providerConfig.endpoint, requestData, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${providerConfig.apiKey}`
      },
      timeout: 300000 // 5分钟超时,支持更复杂的生成
    });

    const duration = Date.now() - startTime;
    
    // 使用 aiService 的解析方法(支持 JSON 和 Markdown)
    const aiService = require('../services/aiService');
    const mindmapData = aiService.parseAIResponse(response.data);
    
    res.json({
      success: true,
      data: {
        ...mindmapData,
        duration,
        provider: require('../config/ai').aiConfig.provider
      }
    });
  } catch (error) {
    console.error('[Admin AI] 测试失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'TEST_PROMPT_FAILED',
        message: error.message || '测试失败'
      }
    });
  }
}

/**
 * 创建新场景配置
 */
async function createPrompt(req, res) {
  try {
    const { scenario, scenarioName, systemPrompt, frameworkDimensions, parameters } = req.body;
    
    // 验证必需字段
    if (!scenario || !scenarioName || !systemPrompt) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_INPUT',
          message: '场景标识、名称和系统提示词不能为空'
        }
      });
    }
    
    // 检查场景是否已存在
    const existing = await AIPromptConfig.getByScenario(scenario);
    if (existing) {
      return res.status(409).json({
        success: false,
        error: {
          code: 'SCENARIO_EXISTS',
          message: '场景已存在'
        }
      });
    }
    
    // 创建配置
    const config = await AIPromptConfig.create({
      scenario,
      scenarioName,
      systemPrompt,
      frameworkDimensions: frameworkDimensions || [],
      parameters: parameters || {
        nodeCount: { min: 5, max: 15 },
        maxLevel: 3,
        temperature: 0.7,
        creditsCost: 10  // 默认积分消耗
      },
      isActive: true,
      version: 1,
      updatedBy: req.user?.id || null  // admin路由可能没有req.user
    });
    
    console.log(`[Admin AI] 新场景已创建: ${scenario}`);
    
    res.status(201).json({
      success: true,
      data: {
        scenario: config.scenario,
        name: config.scenarioName,
        systemPrompt: config.systemPrompt,
        frameworkDimensions: config.frameworkDimensions,
        parameters: config.parameters,
        version: config.version
      }
    });
  } catch (error) {
    console.error('[Admin AI] 创建配置失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'CREATE_PROMPT_FAILED',
        message: '创建配置失败'
      }
    });
  }
}

/**
 * 获取所有场景的积分消耗配置
 */
async function getCreditsCosts(req, res) {
  try {
    const configs = await AIPromptConfig.getAllActive();
    
    const costs = {};
    configs.forEach(config => {
      costs[config.scenario] = {
        name: config.scenarioName,
        creditsCost: config.parameters?.creditsCost || 10,
        updatedAt: config.updatedAt
      };
    });
    
    res.json({
      success: true,
      data: costs
    });
  } catch (error) {
    console.error('[Admin AI] 获取积分消耗配置失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'GET_CREDITS_COSTS_FAILED',
        message: '获取积分消耗配置失败'
      }
    });
  }
}

/**
 * 更新场景的积分消耗
 */
async function updateCreditsCost(req, res) {
  try {
    const { scenario } = req.params;
    const { creditsCost } = req.body;
    
    // 验证积分消耗值
    if (typeof creditsCost !== 'number' || creditsCost < 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_CREDITS_COST',
          message: '积分消耗必须是非负数'
        }
      });
    }
    
    // 更新积分消耗
    await AIPromptConfig.updateCreditsCost(scenario, creditsCost);
    
    res.json({
      success: true,
      data: {
        scenario,
        creditsCost
      }
    });
  } catch (error) {
    console.error('[Admin AI] 更新积分消耗失败:', error);
    
    if (error.message.includes('不存在')) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'SCENARIO_NOT_FOUND',
          message: error.message
        }
      });
    }
    
    res.status(500).json({
      success: false,
      error: {
        code: 'UPDATE_CREDITS_COST_FAILED',
        message: '更新积分消耗失败'
      }
    });
  }
}

/**
 * 批量更新积分消耗
 */
async function batchUpdateCreditsCosts(req, res) {
  try {
    const { costs } = req.body;
    
    // 验证输入格式
    if (!costs || typeof costs !== 'object') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_INPUT',
          message: '请提供有效的积分消耗配置对象'
        }
      });
    }
    
    const results = {
      success: [],
      failed: []
    };
    
    // 批量更新
    for (const [scenario, creditsCost] of Object.entries(costs)) {
      try {
        // 验证积分消耗值
        if (typeof creditsCost !== 'number' || creditsCost < 0) {
          results.failed.push({
            scenario,
            reason: '积分消耗必须是非负数'
          });
          continue;
        }
        
        await AIPromptConfig.updateCreditsCost(scenario, creditsCost);
        results.success.push({ scenario, creditsCost });
      } catch (error) {
        results.failed.push({
          scenario,
          reason: error.message
        });
      }
    }
    
    console.log(`[Admin AI] 批量更新积分消耗完成: 成功 ${results.success.length}, 失败 ${results.failed.length}`);
    
    res.json({
      success: true,
      data: results
    });
  } catch (error) {
    console.error('[Admin AI] 批量更新积分消耗失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'BATCH_UPDATE_FAILED',
        message: '批量更新失败'
      }
    });
  }
}

/**
 * 删除场景配置
 */
async function deletePrompt(req, res) {
  try {
    const { scenario } = req.params;
    
    // 查找配置
    const config = await AIPromptConfig.getByScenario(scenario);
    
    if (!config) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'SCENARIO_NOT_FOUND',
          message: '场景不存在'
        }
      });
    }
    
    const scenarioName = config.scenarioName;
    
    // 硬删除：直接从数据库删除
    await config.destroy();
    
    console.log(`[Admin AI] 场景已删除（硬删除）: ${scenario}`);
    
    res.json({
      success: true,
      message: '场景已删除',
      data: {
        scenario,
        name: scenarioName
      }
    });
  } catch (error) {
    console.error('[Admin AI] 删除场景失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'DELETE_PROMPT_FAILED',
        message: '删除场景失败'
      }
    });
  }
}

/**
 * 重命名场景
 */
async function renamePrompt(req, res) {
  try {
    const { scenario } = req.params;
    const { scenarioName } = req.body;
    
    // 验证必需字段
    if (!scenarioName || typeof scenarioName !== 'string' || scenarioName.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_INPUT',
          message: '场景名称不能为空'
        }
      });
    }
    
    // 查找配置
    const config = await AIPromptConfig.getByScenario(scenario);
    
    if (!config) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'SCENARIO_NOT_FOUND',
          message: '场景不存在'
        }
      });
    }
    
    const oldName = config.scenarioName;
    
    // 更新名称
    await config.update({
      scenarioName: scenarioName.trim(),
      version: config.version + 1,
      updatedBy: req.user?.id || null
    });
    
    console.log(`[Admin AI] 场景已重命名: ${scenario} "${oldName}" → "${scenarioName}"`);
    
    res.json({
      success: true,
      message: '场景已重命名',
      data: {
        scenario: config.scenario,
        oldName,
        newName: config.scenarioName,
        version: config.version
      }
    });
  } catch (error) {
    console.error('[Admin AI] 重命名场景失败:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'RENAME_PROMPT_FAILED',
        message: '重命名场景失败'
      }
    });
  }
}

module.exports = {
  getAllPrompts,
  getPromptByScenario,
  updatePrompt,
  testPrompt,
  createPrompt,
  getCreditsCosts,
  updateCreditsCost,
  batchUpdateCreditsCosts,
  deletePrompt,
  renamePrompt
};
