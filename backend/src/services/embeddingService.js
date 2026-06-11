/**
 * 向量嵌入服务
 * 支持多种嵌入模型和数据库后端
 */

const axios = require('axios');

class EmbeddingService {
  constructor() {
    this.provider = process.env.EMBEDDING_PROVIDER || 'openai';
    this.apiKey = process.env.OPENAI_API_KEY || process.env.EMBEDDING_API_KEY;
    this.model = process.env.EMBEDDING_MODEL || 'text-embedding-ada-002';
    this.dimensions = parseInt(process.env.EMBEDDING_DIMENSIONS) || 1536;
    // OpenAI 未配置时会快速报错，超时设短避免拖慢 AI 执行流程
    this.timeout = parseInt(process.env.EMBEDDING_TIMEOUT) || 5000;
    
    // 缓存配置
    this.cache = new Map();
    this.maxCacheSize = 1000;
  }

  /**
   * 生成文本的向量嵌入
   * @param {string} text - 要嵌入的文本
   * @param {Object} options - 选项
   * @returns {Promise<number[]>} 向量嵌入数组
   */
  async generateEmbedding(text, options = {}) {
    if (!text || typeof text !== 'string') {
      throw new Error('文本内容不能为空');
    }

    // 清理和预处理文本
    const cleanText = this.preprocessText(text);
    
    // 检查缓存
    const cacheKey = this.getCacheKey(cleanText, options);
    if (this.cache.has(cacheKey)) {
      console.log('📋 使用缓存的向量嵌入');
      return this.cache.get(cacheKey);
    }

    try {
      let embedding;
      
      switch (this.provider) {
        case 'openai':
          embedding = await this.generateOpenAIEmbedding(cleanText, options);
          break;
        case 'zhipu':
          embedding = await this.generateZhipuEmbedding(cleanText, options);
          break;
        case 'local':
          embedding = await this.generateLocalEmbedding(cleanText, options);
          break;
        default:
          throw new Error(`不支持的嵌入提供商: ${this.provider}`);
      }

      // 验证嵌入向量
      this.validateEmbedding(embedding);
      
      // 缓存结果
      this.cacheEmbedding(cacheKey, embedding);
      
      return embedding;
      
    } catch (error) {
      console.error('生成向量嵌入失败:', error.message);
      throw new Error(`向量嵌入生成失败: ${error.message}`);
    }
  }

  /**
   * 批量生成向量嵌入
   * @param {string[]} texts - 文本数组
   * @param {Object} options - 选项
   * @returns {Promise<number[][]>} 向量嵌入数组
   */
  async generateBatchEmbeddings(texts, options = {}) {
    if (!Array.isArray(texts) || texts.length === 0) {
      throw new Error('文本数组不能为空');
    }

    const batchSize = options.batchSize || 10;
    const results = [];
    
    // 分批处理
    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      
      try {
        const batchPromises = batch.map(text => this.generateEmbedding(text, options));
        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults);
        
        console.log(`📦 批量处理进度: ${Math.min(i + batchSize, texts.length)}/${texts.length}`);
        
        // 避免 API 限流
        if (i + batchSize < texts.length) {
          await this.delay(100);
        }
        
      } catch (error) {
        console.error(`批次 ${i}-${i + batchSize} 处理失败:`, error.message);
        // 对失败的批次使用零向量
        const fallbackEmbeddings = batch.map(() => new Array(this.dimensions).fill(0));
        results.push(...fallbackEmbeddings);
      }
    }
    
    return results;
  }

  /**
   * 计算向量相似度
   * @param {number[]} vector1 - 向量1
   * @param {number[]} vector2 - 向量2
   * @param {string} metric - 相似度度量方式 ('cosine', 'euclidean', 'dot')
   * @returns {number} 相似度分数
   */
  calculateSimilarity(vector1, vector2, metric = 'cosine') {
    if (!Array.isArray(vector1) || !Array.isArray(vector2)) {
      throw new Error('向量必须是数组');
    }
    
    if (vector1.length !== vector2.length) {
      throw new Error('向量维度必须相同');
    }

    switch (metric) {
      case 'cosine':
        return this.cosineSimilarity(vector1, vector2);
      case 'euclidean':
        return this.euclideanDistance(vector1, vector2);
      case 'dot':
        return this.dotProduct(vector1, vector2);
      default:
        throw new Error(`不支持的相似度度量: ${metric}`);
    }
  }

  /**
   * 使用 OpenAI API 生成嵌入
   */
  async generateOpenAIEmbedding(text, options = {}) {
    if (!this.apiKey) {
      throw new Error('OpenAI API 密钥未配置');
    }

    const response = await axios.post(
      'https://api.openai.com/v1/embeddings',
      {
        input: text,
        model: options.model || this.model,
        encoding_format: 'float'
      },
      {
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: this.timeout
      }
    );

    if (!response.data?.data?.[0]?.embedding) {
      throw new Error('OpenAI API 返回格式错误');
    }

    return response.data.data[0].embedding;
  }

  /**
   * 使用智谱 AI 生成嵌入
   */
  async generateZhipuEmbedding(text, options = {}) {
    // 智谱 AI 的嵌入 API 实现
    // 这里需要根据智谱 AI 的实际 API 文档实现
    console.warn('智谱 AI 嵌入功能暂未实现，使用模拟向量');
    return this.generateMockEmbedding(text);
  }

  /**
   * 使用本地模型生成嵌入
   */
  async generateLocalEmbedding(text, options = {}) {
    // 本地嵌入模型实现（如使用 sentence-transformers）
    console.warn('本地嵌入功能暂未实现，使用模拟向量');
    return this.generateMockEmbedding(text);
  }

  /**
   * 生成模拟向量嵌入（用于测试和开发）
   */
  generateMockEmbedding(text) {
    // 基于文本内容生成确定性的模拟向量
    const hash = this.simpleHash(text);
    const embedding = [];
    
    for (let i = 0; i < this.dimensions; i++) {
      // 使用文本哈希生成伪随机但确定性的向量
      const seed = hash + i;
      const value = (Math.sin(seed) + Math.cos(seed * 2)) / 2;
      embedding.push(value);
    }
    
    // 归一化向量
    return this.normalizeVector(embedding);
  }

  /**
   * 预处理文本
   */
  preprocessText(text) {
    return text
      .trim()
      .replace(/\s+/g, ' ') // 合并多个空格
      .replace(/[\r\n]+/g, ' ') // 替换换行符
      .substring(0, 8000); // 限制长度
  }

  /**
   * 验证嵌入向量
   */
  validateEmbedding(embedding) {
    if (!Array.isArray(embedding)) {
      throw new Error('嵌入向量必须是数组');
    }
    
    if (embedding.length !== this.dimensions) {
      throw new Error(`嵌入向量维度错误，期望 ${this.dimensions}，实际 ${embedding.length}`);
    }
    
    if (!embedding.every(val => typeof val === 'number' && !isNaN(val))) {
      throw new Error('嵌入向量包含无效数值');
    }
  }

  /**
   * 余弦相似度计算
   */
  cosineSimilarity(vector1, vector2) {
    const dotProduct = this.dotProduct(vector1, vector2);
    const magnitude1 = Math.sqrt(vector1.reduce((sum, val) => sum + val * val, 0));
    const magnitude2 = Math.sqrt(vector2.reduce((sum, val) => sum + val * val, 0));
    
    if (magnitude1 === 0 || magnitude2 === 0) {
      return 0;
    }
    
    return dotProduct / (magnitude1 * magnitude2);
  }

  /**
   * 欧几里得距离计算
   */
  euclideanDistance(vector1, vector2) {
    const squaredDiffs = vector1.map((val, i) => Math.pow(val - vector2[i], 2));
    return Math.sqrt(squaredDiffs.reduce((sum, val) => sum + val, 0));
  }

  /**
   * 点积计算
   */
  dotProduct(vector1, vector2) {
    return vector1.reduce((sum, val, i) => sum + val * vector2[i], 0);
  }

  /**
   * 向量归一化
   */
  normalizeVector(vector) {
    const magnitude = Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0));
    if (magnitude === 0) return vector;
    return vector.map(val => val / magnitude);
  }

  /**
   * 简单哈希函数
   */
  simpleHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // 转换为32位整数
    }
    return Math.abs(hash);
  }

  /**
   * 生成缓存键
   */
  getCacheKey(text, options) {
    const optionsStr = JSON.stringify(options);
    return `${this.provider}:${this.model}:${this.simpleHash(text + optionsStr)}`;
  }

  /**
   * 缓存嵌入向量
   */
  cacheEmbedding(key, embedding) {
    // 如果缓存已满，删除最旧的条目
    if (this.cache.size >= this.maxCacheSize) {
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
    
    this.cache.set(key, embedding);
  }

  /**
   * 延迟函数
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 清理缓存
   */
  clearCache() {
    this.cache.clear();
    console.log('📋 向量嵌入缓存已清理');
  }

  /**
   * 获取服务状态
   */
  getStatus() {
    return {
      provider: this.provider,
      model: this.model,
      dimensions: this.dimensions,
      cacheSize: this.cache.size,
      maxCacheSize: this.maxCacheSize,
      apiKeyConfigured: !!this.apiKey
    };
  }
}

module.exports = new EmbeddingService();