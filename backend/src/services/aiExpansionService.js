/**
 * AI 节点追问服务
 * 负责调用 AI API 生成节点扩展内容
 */

const axios = require('axios');
const { getCurrentProviderConfig } = require('../config/ai');
const AIPromptConfig = require('../models/AIPromptConfig');

class AIExpansionService {
  constructor() {
    this.timeout = 90000; // 90 秒超时（多模态图片识别需要更长时间）
  }

  /**
   * 生成节点扩展内容
   * @param {string} question - 用户的追问内容
   * @param {Object} context - 上下文信息
   * @param {string} outputFormat - 输出格式 ('mindmap' 或 'text')
   * @returns {Promise<Object>} 生成结果
   */
  async generateExpansion(question, context, outputFormat = 'mindmap') {
    const startTime = Date.now();
    
    try {
      // 验证输入
      if (!question || typeof question !== 'string' || question.trim().length === 0) {
        throw new Error('追问内容不能为空');
      }
      
      if (!context || typeof context !== 'object') {
        throw new Error('上下文信息无效');
      }
      
      if (!['mindmap', 'text'].includes(outputFormat)) {
        throw new Error('输出格式必须是 mindmap 或 text');
      }
      
      // 获取当前提供商配置
      const providerConfig = getCurrentProviderConfig();
      
      if (!providerConfig || !providerConfig.apiKey) {
        throw new Error('AI API 配置无效，请联系管理员');
      }
      
      // 检查是否包含图片
      const hasImages = this._checkHasImages(context);
      
      // 构建提示词
      const prompt = await this.buildPrompt(question, context, outputFormat);
      
      console.log('[AI Expansion Service] 开始生成扩展内容');
      console.log('[AI Expansion Service] 输出格式:', outputFormat);
      console.log('[AI Expansion Service] 上下文深度:', context.nodeChain?.length || 0);
      console.log('[AI Expansion Service] 包含图片:', hasImages ? '是' : '否');
      
      // 根据是否包含图片选择模型和消息格式
      let requestData;
      if (hasImages) {
        // 使用多模态模型和消息格式
        requestData = this._buildVisionRequest(providerConfig, prompt, context);
        console.log('[AI Expansion Service] 使用多模态模型:', providerConfig.visionModel || 'glm-4v');
      } else {
        // 使用普通文本模型
        requestData = this._buildTextRequest(providerConfig, prompt);
        console.log('[AI Expansion Service] 使用文本模型:', providerConfig.model);
      }
      
      // 详细日志：打印完整的 AI 对话内容
      console.log('\n========== AI 追问对话详情 ==========');
      console.log('[AI Expansion Service] 系统提示词 (System Prompt):');
      console.log('---');
      console.log(prompt.systemPrompt);
      console.log('---\n');
      console.log('[AI Expansion Service] 用户提示词 (User Prompt):');
      console.log('---');
      console.log(prompt.userPrompt);
      console.log('---');
      console.log('[AI Expansion Service] 请求参数:', {
        model: requestData.model,
        max_tokens: requestData.max_tokens,
        temperature: requestData.temperature,
        hasImages: hasImages
      });
      console.log('=====================================\n');
      
      // 调用 AI API
      const response = await this._callAIAPI(
        providerConfig.endpoint,
        providerConfig.apiKey,
        requestData
      );
      
      // 详细日志：打印 AI 的原始响应
      console.log('\n========== AI 响应详情 ==========');
      console.log('[AI Expansion Service] AI 原始响应:');
      console.log('---');
      console.log(JSON.stringify(response, null, 2));
      console.log('---');
      console.log('[AI Expansion Service] AI 返回的内容:');
      console.log('---');
      console.log(response.choices?.[0]?.message?.content || '无内容');
      console.log('---');
      console.log('=================================\n');
      
      // 解析响应
      const contentBlocks = this.parseResponse(response);
      
      // 验证内容块
      this.validateContentBlocks(contentBlocks);
      
      const duration = Date.now() - startTime;
      
      console.log('[AI Expansion Service] 生成成功');
      console.log('[AI Expansion Service] 内容块数量:', contentBlocks.length);
      console.log('[AI Expansion Service] 耗时:', duration, 'ms');
      
      return {
        success: true,
        data: {
          contentBlocks
        },
        duration
      };
      
    } catch (error) {
      const duration = Date.now() - startTime;
      
      console.error('[AI Expansion Service] 生成失败:', error.message);
      
      return {
        success: false,
        error: {
          message: error.message || 'AI 生成失败',
          code: error.code || 'AI_EXPANSION_ERROR'
        },
        duration
      };
    }
  }

  /**
   * 构建 AI 提示词
   * @param {string} question - 用户问题
   * @param {Object} context - 上下文信息
   * @param {string} outputFormat - 输出格式
   * @returns {Promise<Object>} { systemPrompt, userPrompt }
   */
  async buildPrompt(question, context, outputFormat) {
    // 从数据库获取提示词配置
    let systemPrompt;
    
    try {
      const promptConfig = await AIPromptConfig.getByScenario('node-expansion');
      
      if (promptConfig && promptConfig.systemPrompt) {
        // 使用数据库中的配置
        systemPrompt = promptConfig.systemPrompt;
        console.log('[AI Expansion Service] 使用数据库提示词配置 (版本', promptConfig.version + ')');
      } else {
        // 使用默认配置
        console.warn('[AI Expansion Service] 数据库中未找到 node-expansion 配置，使用默认提示词');
        systemPrompt = this._getDefaultSystemPrompt(outputFormat);
      }
    } catch (error) {
      console.error('[AI Expansion Service] 获取提示词配置失败，使用默认提示词:', error.message);
      systemPrompt = this._getDefaultSystemPrompt(outputFormat);
    }

    // 构建用户提示词
    let userPrompt = '';
    
    // 添加当前节点信息
    if (context.currentNode) {
      userPrompt += `**当前节点**：\n`;
      userPrompt += `标题：${context.currentNode.title || '无标题'}\n`;
      if (context.currentNode.content) {
        userPrompt += `内容：${context.currentNode.content}\n`;
      }
      // 添加图片信息
      if (context.currentNode.image) {
        userPrompt += `图片：${context.currentNode.image}\n`;
        userPrompt += `（注意：这是一个图片节点，图片 URL 已提供，请基于图片的存在进行分析）\n`;
      }
      userPrompt += '\n';
    }
    
    // 添加节点链信息
    if (context.nodeChain && context.nodeChain.length > 0) {
      userPrompt += `**节点链**（从根到当前）：\n`;
      context.nodeChain.forEach((node, index) => {
        userPrompt += `${index + 1}. ${node.title || '无标题'}`;
        if (node.content) {
          userPrompt += `: ${node.content}`;
        }
        if (node.image) {
          userPrompt += ` [包含图片: ${node.image}]`;
        }
        userPrompt += '\n';
      });
      userPrompt += '\n';
    }
    
    // 添加兄弟节点信息
    if (context.siblingNodes && context.siblingNodes.length > 0) {
      userPrompt += `**兄弟节点**：\n`;
      context.siblingNodes.forEach((node, index) => {
        userPrompt += `- ${node.title || '无标题'}`;
        if (node.content) {
          userPrompt += `: ${node.content}`;
        }
        if (node.image) {
          userPrompt += ` [包含图片: ${node.image}]`;
        }
        userPrompt += '\n';
      });
      userPrompt += '\n';
    }
    
    // 添加场景信息
    if (context.scenario) {
      userPrompt += `**场景**：${context.scenario}\n\n`;
    }
    
    // 添加用户问题
    userPrompt += `**用户问题**：${question}\n\n`;
    
    // 添加输出格式说明
    userPrompt += `**输出格式**：${outputFormat === 'mindmap' ? '思维导图' : '纯文本'}\n`;
    
    return {
      systemPrompt,
      userPrompt
    };
  }

  /**
   * 获取默认系统提示词（当数据库配置不可用时使用）
   * @private
   * @param {string} outputFormat - 输出格式
   * @returns {string} 系统提示词
   */
  _getDefaultSystemPrompt(outputFormat) {
    return `你是一位专业的思维导图助手，具备图片识别和分析能力。用户正在探索一个思维导图节点，需要你基于上下文（包括文本和图片）提供深入的分析和扩展。

你的任务：
1. 仔细理解当前节点的内容和整个思维导图的上下文
2. 如果提供了图片，请仔细分析图片内容，识别图片中的文字、物体、场景等信息
3. 基于用户的追问，生成 3-6 个相关的内容块
4. 每个内容块包含一个简洁的标题和详细的内容
5. 内容要有深度、有洞察力、结构化、易理解

图片分析要求：
- 识别图片中的所有文字内容
- 描述图片中的主要元素和场景
- 分析图片的设计风格、色彩搭配等
- 如果是截图或原型图，分析其功能和交互设计
- 如果是图表或数据可视化，解读其含义

输出格式要求：
${outputFormat === 'mindmap' 
  ? '- 标题：10 字以内，简洁明了\n- 内容：50-100 字，精炼准确，适合作为思维导图子节点'
  : '- 标题：简洁明了，可以稍长\n- 内容：详细完整，可以包含多个段落和要点'
}

返回格式：
请严格按照以下 JSON 格式返回，不要包含任何其他文本：
{
  "contentBlocks": [
    {
      "title": "内容块标题",
      "content": "内容块正文"
    }
  ]
}

注意事项：
1. 内容要与上下文保持一致
2. 避免重复已有的信息
3. 提供有价值的新见解
4. 保持专业和客观的语气
5. 如果图片内容不清晰或无法识别，请说明并基于其他上下文信息进行分析`;
  }

  /**
   * 解析 AI 响应
   * @param {Object} aiResponse - AI API 原始响应
   * @returns {Array} 内容块数组
   */
  parseResponse(aiResponse) {
    try {
      // 提取 AI 返回的内容
      const content = aiResponse.choices?.[0]?.message?.content;
      
      if (!content) {
        console.error('[AI Expansion Service] AI 响应内容为空:', JSON.stringify(aiResponse, null, 2));
        throw new Error('AI 响应内容为空');
      }
      
      console.log('[AI Expansion Service] AI 原始响应:', content.substring(0, 500));
      
      // 尝试提取 JSON
      let jsonStr = content.trim();
      
      // 如果包含代码块标记，提取其中的内容
      if (jsonStr.includes('```json')) {
        const match = jsonStr.match(/```json\s*([\s\S]*?)\s*```/);
        if (match) {
          jsonStr = match[1].trim();
        }
      } else if (jsonStr.includes('```')) {
        const match = jsonStr.match(/```\s*([\s\S]*?)\s*```/);
        if (match) {
          jsonStr = match[1].trim();
        }
      }
      
      // 如果不是以 { 开头，尝试找到第一个 {
      if (!jsonStr.startsWith('{')) {
        const startIndex = jsonStr.indexOf('{');
        if (startIndex !== -1) {
          jsonStr = jsonStr.substring(startIndex);
        }
      }
      
      // 如果不是以 } 结尾，尝试找到最后一个 }
      if (!jsonStr.endsWith('}')) {
        const endIndex = jsonStr.lastIndexOf('}');
        if (endIndex !== -1) {
          jsonStr = jsonStr.substring(0, endIndex + 1);
        }
      }
      
      // 解析 JSON
      const data = JSON.parse(jsonStr);
      
      // 提取内容块
      if (!data.contentBlocks || !Array.isArray(data.contentBlocks)) {
        throw new Error('AI 响应格式不正确：缺少 contentBlocks 数组');
      }
      
      return data.contentBlocks;
      
    } catch (error) {
      console.error('[AI Expansion Service] 解析响应失败:', error);
      
      // 尝试容错处理：如果解析失败，尝试创建一个默认的内容块
      if (error instanceof SyntaxError) {
        console.warn('[AI Expansion Service] JSON 解析失败，尝试容错处理');
        
        // 返回一个包含原始内容的默认块
        return [
          {
            title: '生成内容',
            content: '抱歉，AI 返回的格式不正确，请重试。'
          }
        ];
      }
      
      throw new Error(`解析 AI 响应失败: ${error.message}`);
    }
  }

  /**
   * 验证内容块数量和格式
   * @param {Array} contentBlocks - 内容块数组
   * @throws {Error} 如果验证失败
   */
  validateContentBlocks(contentBlocks) {
    // 验证是否为数组
    if (!Array.isArray(contentBlocks)) {
      throw new Error('内容块必须是数组');
    }
    
    // 验证数量
    if (contentBlocks.length < 3) {
      console.warn('[AI Expansion Service] 内容块数量不足 3 个:', contentBlocks.length);
      // 不抛出错误，允许少于 3 个
    }
    
    if (contentBlocks.length > 6) {
      console.warn('[AI Expansion Service] 内容块数量超过 6 个，将截取前 6 个');
      contentBlocks.splice(6); // 截取前 6 个
    }
    
    if (contentBlocks.length === 0) {
      throw new Error('内容块数量不能为 0');
    }
    
    // 验证每个内容块的格式
    for (let i = 0; i < contentBlocks.length; i++) {
      const block = contentBlocks[i];
      
      if (!block || typeof block !== 'object') {
        throw new Error(`内容块 ${i + 1} 格式不正确：必须是对象`);
      }
      
      if (!block.title || typeof block.title !== 'string' || block.title.trim().length === 0) {
        throw new Error(`内容块 ${i + 1} 缺少有效的标题`);
      }
      
      if (!block.content || typeof block.content !== 'string' || block.content.trim().length === 0) {
        throw new Error(`内容块 ${i + 1} 缺少有效的内容`);
      }
      
      // 清理标题和内容（去除首尾空白）
      block.title = block.title.trim();
      block.content = block.content.trim();
    }
    
    return true;
  }

  /**
   * 调用 AI API（私有方法）
   * @private
   * @param {string} endpoint - API 端点
   * @param {string} apiKey - API 密钥
   * @param {Object} requestData - 请求数据
   * @returns {Promise<Object>} API 响应
   */
  async _callAIAPI(endpoint, apiKey, requestData) {
    try {
      console.log('[AI Expansion Service] 发送请求到:', endpoint);
      console.log('[AI Expansion Service] 请求体:', JSON.stringify(requestData, null, 2).substring(0, 500) + '...');
      
      const response = await axios.post(endpoint, requestData, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        timeout: this.timeout
      });

      return response.data;
      
    } catch (error) {
      // 详细记录错误信息
      console.error('[AI Expansion Service] API 调用失败');
      console.error('[AI Expansion Service] 错误类型:', error.code);
      console.error('[AI Expansion Service] 错误信息:', error.message);
      
      if (error.response) {
        console.error('[AI Expansion Service] 响应状态:', error.response.status);
        console.error('[AI Expansion Service] 响应数据:', JSON.stringify(error.response.data, null, 2));
      }
      
      // 处理 axios 错误
      if (error.code === 'ECONNABORTED') {
        throw new Error('AI 请求超时（90秒），图片较多时需要更长处理时间，请稍后重试');
      }
      
      if (error.response) {
        // 服务器返回了错误响应
        const errorData = error.response.data || {};
        const errorMessage = errorData.error?.message || '';
        const errorCode = errorData.error?.code || '';
        
        // 检查是否是 Token 不足错误
        if (errorCode === 'insufficient_quota' || 
            errorMessage.includes('insufficient_quota') ||
            errorMessage.includes('quota') ||
            errorMessage.includes('balance') ||
            errorCode === 'rate_limit_exceeded') {
          throw new Error('开发者已经没有 Token 了，明天再试吧 😊');
        }
        
        // 检查是否是配置错误
        if (error.response.status === 401 || error.response.status === 403) {
          throw new Error('AI API 配置无效，请联系管理员');
        }
        
        throw new Error(
          errorMessage || 
          `AI API 请求失败: ${error.response.status} ${error.response.statusText}`
        );
      }
      
      // 网络错误
      if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
        throw new Error('网络连接失败，请检查网络后重试');
      }
      
      // 其他错误
      throw new Error(error.message || 'AI API 请求失败');
    }
  }

  /**
   * 检查上下文中是否包含图片
   * @private
   * @param {Object} context - 上下文信息
   * @returns {boolean} 是否包含图片
   */
  _checkHasImages(context) {
    // 检查当前节点
    if (context.currentNode && context.currentNode.image) {
      return true;
    }
    
    // 检查节点链
    if (context.nodeChain && context.nodeChain.length > 0) {
      if (context.nodeChain.some(node => node.image)) {
        return true;
      }
    }
    
    // 检查兄弟节点
    if (context.siblingNodes && context.siblingNodes.length > 0) {
      if (context.siblingNodes.some(node => node.image)) {
        return true;
      }
    }
    
    return false;
  }

  /**
   * 构建文本模型请求
   * @private
   * @param {Object} providerConfig - 提供商配置
   * @param {Object} prompt - 提示词对象
   * @returns {Object} 请求数据
   */
  _buildTextRequest(providerConfig, prompt) {
    return {
      model: providerConfig.model,
      messages: [
        {
          role: 'system',
          content: prompt.systemPrompt
        },
        {
          role: 'user',
          content: prompt.userPrompt
        }
      ],
      max_tokens: 4000,
      temperature: 0.7
    };
  }

  /**
   * 构建多模态模型请求（支持图片）
   * @private
   * @param {Object} providerConfig - 提供商配置
   * @param {Object} prompt - 提示词对象
   * @param {Object} context - 上下文信息
   * @returns {Object} 请求数据
   */
  _buildVisionRequest(providerConfig, prompt, context) {
    // 收集所有图片 URL
    const imageUrls = [];
    
    // 当前节点的图片
    if (context.currentNode && context.currentNode.image) {
      imageUrls.push({
        type: 'current',
        url: context.currentNode.image,
        title: context.currentNode.title || '当前节点'
      });
    }
    
    // 节点链中的图片
    if (context.nodeChain && context.nodeChain.length > 0) {
      context.nodeChain.forEach((node, index) => {
        if (node.image && !imageUrls.some(img => img.url === node.image)) {
          imageUrls.push({
            type: 'chain',
            url: node.image,
            title: node.title || `节点链 ${index + 1}`
          });
        }
      });
    }
    
    // 兄弟节点中的图片（最多 3 张，避免 Token 过多）
    if (context.siblingNodes && context.siblingNodes.length > 0) {
      const siblingImages = context.siblingNodes
        .filter(node => node.image && !imageUrls.some(img => img.url === node.image))
        .slice(0, 3);
      
      siblingImages.forEach((node, index) => {
        imageUrls.push({
          type: 'sibling',
          url: node.image,
          title: node.title || `兄弟节点 ${index + 1}`
        });
      });
    }
    
    console.log('[AI Expansion Service] 收集到的图片数量:', imageUrls.length);
    imageUrls.forEach((img, index) => {
      console.log(`  ${index + 1}. [${img.type}] ${img.title}: ${img.url.substring(0, 50)}...`);
    });
    
    // 构建多模态消息内容（智谱 AI GLM-4V 格式）
    // 注意：根据智谱 AI 官方文档，文本应该在图片之前
    const userContent = [];
    
    // 先添加文本提示词
    userContent.push({
      type: 'text',
      text: prompt.userPrompt
    });
    
    // 再添加所有图片
    imageUrls.forEach(img => {
      userContent.push({
        type: 'image_url',
        image_url: {
          url: img.url
        }
      });
    });
    
    return {
      model: providerConfig.visionModel || 'glm-4v',
      messages: [
        {
          role: 'system',
          content: prompt.systemPrompt
        },
        {
          role: 'user',
          content: userContent
        }
      ],
      max_tokens: 4000,
      temperature: 0.7
    };
  }
}

// 导出单例
module.exports = new AIExpansionService();
