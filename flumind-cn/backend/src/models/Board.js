/**
 * 白板模型
 * 存储用户的思维导图/白板数据
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Board = sequelize.define('Board', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      comment: '白板唯一标识'
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
      references: {
        model: 'users',
        key: 'id'
      },
      onDelete: 'CASCADE',
      comment: '所属用户ID'
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
      validate: {
        len: {
          args: [1, 255],
          msg: '白板标题长度必须在 1-255 个字符之间'
        },
        notEmpty: {
          msg: '白板标题不能为空'
        }
      },
      comment: '白板标题'
    },
    data: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {
        cards: [],
        connections: [],
        groups: [],
        viewport: {
          x: 0,
          y: 0,
          zoom: 1
        },
        // AI 工作流配置（可选）
        aiWorkflow: {
          enabled: false,
          autoExecute: false,
          executionOrder: [],
          lastExecutedAt: null,
          status: 'idle' // idle, running, completed, failed
        },
        // 上下文配置（可选）
        contextConfig: {
          enableMemory: false,
          memoryDepth: 5,
          includeImages: true,
          scenario: 'general'
        }
      },
      validate: {
        isValidBoardData(value) {
          // 如果是字符串,尝试解析
          let data = value;
          if (typeof value === 'string') {
            try {
              data = JSON.parse(value);
            } catch (e) {
              throw new Error('白板数据必须是有效的 JSON 对象或 JSON 字符串');
            }
          }
          
          if (typeof data !== 'object' || data === null) {
            throw new Error('白板数据必须是有效的 JSON 对象');
          }
          
          // 验证必需的字段（cards 和 connections 是必需的）
          const requiredFields = ['cards', 'connections'];
          for (const field of requiredFields) {
            if (!Array.isArray(data[field])) {
              throw new Error(`白板数据必须包含 ${field} 数组字段`);
            }
          }
          
          // groups 是可选的,如果不存在则自动添加
          if (!Array.isArray(data.groups)) {
            data.groups = [];
          }
          
          // viewport 是可选的，如果不存在则自动添加
          if (!data.viewport || typeof data.viewport !== 'object') {
            data.viewport = { x: 0, y: 0, zoom: 1 };
          }
          
          // 验证卡片数据结构
          if (data.cards && Array.isArray(data.cards)) {
            data.cards.forEach((card, index) => {
              if (!card.id) {
                throw new Error(`卡片 ${index} 缺少必需的 id 字段`);
              }
              if (typeof card.x !== 'number' || typeof card.y !== 'number') {
                throw new Error(`卡片 ${card.id} 的位置信息必须是数字`);
              }
            });
          }
          
          // 验证连接数据结构
          if (data.connections && Array.isArray(data.connections)) {
            data.connections.forEach((conn, index) => {
              if (!conn.id || !conn.from || !conn.to) {
                throw new Error(`连接 ${index} 缺少必需的字段 (id, from, to)`);
              }
            });
          }
        }
      },
      comment: '白板完整数据（JSON格式）'
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
      comment: '创建时间'
    },
    updatedAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'updated_at',
      comment: '更新时间'
    },
    isAIBoard: {
      type: DataTypes.SMALLINT,  // PostgreSQL 表中是 smallint 类型
      defaultValue: 0,
      field: 'is_ai_board',
      comment: '是否为 AI 画板'
    },
    aiGenerationCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'ai_generation_count',
      comment: 'AI 生成次数统计'
    }
  }, {
    tableName: 'boards',
    underscored: true,
    timestamps: true,
    indexes: [
      {
        fields: ['user_id']
      },
      {
        fields: ['updated_at']
      },
      {
        fields: ['user_id', 'updated_at']
      },
      {
        fields: ['is_ai_board']
      }
    ]
  });

  // 实例方法：获取卡片数量
  Board.prototype.getCardCount = function() {
    return this.data?.cards?.length || 0;
  };

  // 实例方法：获取连接数量
  Board.prototype.getConnectionCount = function() {
    return this.data?.connections?.length || 0;
  };

  // 实例方法：检查是否为空白板
  Board.prototype.isEmpty = function() {
    return this.getCardCount() === 0 && this.getConnectionCount() === 0;
  };

  // 实例方法：增加 AI 生成计数
  Board.prototype.incrementAIGenerationCount = async function() {
    this.aiGenerationCount = (this.aiGenerationCount || 0) + 1;
    return await this.save();
  };

  // 实例方法：更新白板数据
  Board.prototype.updateData = async function(newData) {
    // 合并新数据与现有数据
    const mergedData = {
      ...this.data,
      ...newData,
      // 确保必需字段存在
      cards: newData.cards || this.data.cards || [],
      connections: newData.connections || this.data.connections || [],
      groups: newData.groups || this.data.groups || []
    };

    this.data = mergedData;
    this.changed('data', true); // 标记 JSONB 字段已更改
    return await this.save();
  };

  // 实例方法：添加卡片（支持所有类型：文字、图片、AI卡片）
  Board.prototype.addCard = async function(cardData) {
    const cards = [...(this.data.cards || [])];
    
    // 验证卡片类型
    const validTypes = ['text', 'image', 'ai-prompt', 'ai-result', 'ai-workflow'];
    const cardType = cardData.type || cardData.aiType || 'text';
    
    // 如果是 AI 卡片类型，使用专门的 addAICard 方法
    if (cardType.startsWith('ai-')) {
      return await this.addAICard({ ...cardData, aiType: cardType });
    }
    
    if (!validTypes.includes(cardType)) {
      throw new Error(`无效的卡片类型: ${cardType}。支持的类型: ${validTypes.join(', ')}`);
    }
    
    const newCard = {
      id: cardData.id || `card-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      type: cardType, // 卡片类型：text, image
      title: cardData.title || this.getDefaultCardTitle(cardType),
      content: cardData.content || '',
      x: cardData.x || 0,
      y: cardData.y || 0,
      width: cardData.width || this.getDefaultCardWidth(cardType),
      height: cardData.height || this.getDefaultCardHeight(cardType),
      color: cardData.color || this.getDefaultCardColor(cardType),
      // 图片卡片特有字段
      ...(cardType === 'image' && {
        image: cardData.image || null,
        imageAlt: cardData.imageAlt || '',
        imageWidth: cardData.imageWidth || null,
        imageHeight: cardData.imageHeight || null
      }),
      // 其他通用字段
      ...cardData
    };
    
    cards.push(newCard);
    return await this.updateData({ cards });
  };

  // 辅助方法：获取默认卡片标题
  Board.prototype.getDefaultCardTitle = function(cardType) {
    const titles = {
      'text': '文字卡片',
      'image': '图片卡片'
    };
    return titles[cardType] || '新卡片';
  };

  // 辅助方法：获取默认卡片宽度
  Board.prototype.getDefaultCardWidth = function(cardType) {
    const widths = {
      'text': 160,
      'image': 200
    };
    return widths[cardType] || 160;
  };

  // 辅助方法：获取默认卡片高度
  Board.prototype.getDefaultCardHeight = function(cardType) {
    const heights = {
      'text': 100,
      'image': 150
    };
    return heights[cardType] || 100;
  };

  // 辅助方法：获取默认卡片颜色
  Board.prototype.getDefaultCardColor = function(cardType) {
    const colors = {
      'text': 'blue',
      'image': 'cyan'
    };
    return colors[cardType] || 'default';
  };

  // 实例方法：删除卡片（支持所有类型）
  Board.prototype.removeCard = async function(cardId) {
    const cards = (this.data.cards || []).filter(card => card.id !== cardId);
    const connections = (this.data.connections || []).filter(
      conn => conn.from !== cardId && conn.to !== cardId
    );
    
    return await this.updateData({ cards, connections });
  };

  // 实例方法：复制卡片（支持所有类型）
  Board.prototype.copyCard = async function(cardId, offsetX = 20, offsetY = 20) {
    const cards = [...(this.data.cards || [])];
    const sourceCard = cards.find(c => c.id === cardId);
    
    if (!sourceCard) {
      throw new Error(`卡片不存在: ${cardId}`);
    }
    
    // 如果是 AI 卡片，使用专门的复制方法
    if (sourceCard.aiType) {
      return await this.copyAICard(cardId, offsetX, offsetY);
    }
    
    // 创建普通卡片副本
    const copiedCard = {
      ...sourceCard,
      id: `card-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      title: `${sourceCard.title} (副本)`,
      x: sourceCard.x + offsetX,
      y: sourceCard.y + offsetY
    };
    
    cards.push(copiedCard);
    return await this.updateData({ cards });
  };

  // 实例方法：移动卡片（支持所有类型）
  Board.prototype.moveCard = async function(cardId, newX, newY) {
    const cards = [...(this.data.cards || [])];
    const cardIndex = cards.findIndex(c => c.id === cardId);
    
    if (cardIndex === -1) {
      throw new Error(`卡片不存在: ${cardId}`);
    }
    
    cards[cardIndex] = {
      ...cards[cardIndex],
      x: newX,
      y: newY
    };
    
    return await this.updateData({ cards });
  };

  // 实例方法：更新卡片内容
  Board.prototype.updateCard = async function(cardId, updates) {
    const cards = [...(this.data.cards || [])];
    const cardIndex = cards.findIndex(c => c.id === cardId);
    
    if (cardIndex === -1) {
      throw new Error(`卡片不存在: ${cardId}`);
    }
    
    // 合并更新
    cards[cardIndex] = {
      ...cards[cardIndex],
      ...updates,
      id: cardId // 确保 ID 不被覆盖
    };
    
    return await this.updateData({ cards });
  };

  // 实例方法：获取特定类型的卡片
  Board.prototype.getCardsByType = function(cardType) {
    return (this.data?.cards || []).filter(card => 
      card.type === cardType || card.aiType === cardType
    );
  };

  // 实例方法：获取所有文字卡片
  Board.prototype.getTextCards = function() {
    return this.getCardsByType('text');
  };

  // 实例方法：获取所有图片卡片
  Board.prototype.getImageCards = function() {
    return this.getCardsByType('image');
  };

  // ===== AI 功能扩展方法 =====

  // 实例方法：检查是否为 AI 画板
  Board.prototype.isAIEnabled = function() {
    return this.isAIBoard === 1 || this.data?.aiWorkflow?.enabled === true;
  };

  // 实例方法：获取 AI 卡片
  Board.prototype.getAICards = function() {
    return (this.data?.cards || []).filter(card => card.aiType);
  };

  // 实例方法：添加 AI 卡片
  Board.prototype.addAICard = async function(aiCardData) {
    const cards = [...(this.data.cards || [])];
    
    // 验证 AI 卡片类型
    const validAITypes = ['ai-prompt', 'ai-result', 'ai-workflow'];
    const aiType = aiCardData.aiType || 'ai-prompt';
    
    if (!validAITypes.includes(aiType)) {
      throw new Error(`无效的 AI 卡片类型: ${aiType}。支持的类型: ${validAITypes.join(', ')}`);
    }
    
    const newCard = {
      id: aiCardData.id || `ai-card-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      title: aiCardData.title || this.getDefaultAICardTitle(aiType),
      content: aiCardData.content || '',
      x: aiCardData.x || 0,
      y: aiCardData.y || 0,
      width: aiCardData.width || this.getDefaultAICardWidth(aiType),
      height: aiCardData.height || this.getDefaultAICardHeight(aiType),
      color: aiCardData.color || this.getDefaultAICardColor(aiType),
      // AI 特定字段
      aiType: aiType,
      aiConfig: {
        model: 'gpt-3.5-turbo',
        temperature: 0.7,
        maxTokens: 1000,
        systemPrompt: '',
        ...aiCardData.aiConfig
      },
      aiStatus: aiType === 'ai-result' ? 'pending' : 'draft', // draft, pending, executing, completed, failed
      aiResult: null,
      aiMetadata: {
        executedAt: null,
        tokensUsed: 0,
        executionTime: 0,
        error: null,
        sourceCardId: aiCardData.sourceCardId || null, // 对于 ai-result 卡片，记录源卡片ID
        ...aiCardData.aiMetadata
      }
    };
    
    // 如果是 AI 结果卡片，设置为只读
    if (aiType === 'ai-result') {
      newCard.readonly = true;
    }
    
    cards.push(newCard);
    return await this.updateData({ cards });
  };

  // 辅助方法：获取默认 AI 卡片标题
  Board.prototype.getDefaultAICardTitle = function(aiType) {
    const titles = {
      'ai-prompt': 'AI 提示词',
      'ai-result': 'AI 结果',
      'ai-workflow': 'AI 工作流'
    };
    return titles[aiType] || 'AI 卡片';
  };

  // 辅助方法：获取默认 AI 卡片宽度
  Board.prototype.getDefaultAICardWidth = function(aiType) {
    const widths = {
      'ai-prompt': 220,
      'ai-result': 250,
      'ai-workflow': 200
    };
    return widths[aiType] || 200;
  };

  // 辅助方法：获取默认 AI 卡片高度
  Board.prototype.getDefaultAICardHeight = function(aiType) {
    const heights = {
      'ai-prompt': 140,
      'ai-result': 160,
      'ai-workflow': 120
    };
    return heights[aiType] || 120;
  };

  // 辅助方法：获取默认 AI 卡片颜色
  Board.prototype.getDefaultAICardColor = function(aiType) {
    const colors = {
      'ai-prompt': 'purple',
      'ai-result': 'green',
      'ai-workflow': 'orange'
    };
    return colors[aiType] || 'purple';
  };

  // 实例方法：更新 AI 卡片结果
  Board.prototype.updateAICardResult = async function(cardId, result, metadata = {}) {
    const cards = [...(this.data.cards || [])];
    const cardIndex = cards.findIndex(c => c.id === cardId);
    
    if (cardIndex === -1) {
      throw new Error(`AI 卡片不存在: ${cardId}`);
    }
    
    cards[cardIndex] = {
      ...cards[cardIndex],
      aiStatus: 'completed',
      aiResult: result,
      aiMetadata: {
        ...cards[cardIndex].aiMetadata,
        executedAt: new Date().toISOString(),
        tokensUsed: metadata.tokensUsed || 0,
        executionTime: metadata.executionTime || 0,
        error: null
      }
    };
    
    // 增加 AI 生成计数
    this.aiGenerationCount = (this.aiGenerationCount || 0) + 1;
    
    return await this.updateData({ cards });
  };

  // 实例方法：设置 AI 卡片错误状态
  Board.prototype.setAICardError = async function(cardId, error) {
    const cards = [...(this.data.cards || [])];
    const cardIndex = cards.findIndex(c => c.id === cardId);
    
    if (cardIndex === -1) {
      throw new Error(`AI 卡片不存在: ${cardId}`);
    }
    
    cards[cardIndex] = {
      ...cards[cardIndex],
      aiStatus: 'failed',
      aiMetadata: {
        ...cards[cardIndex].aiMetadata,
        error: error.message || error
      }
    };
    
    return await this.updateData({ cards });
  };

  // 实例方法：复制 AI 卡片
  Board.prototype.copyAICard = async function(cardId, offsetX = 20, offsetY = 20) {
    const cards = [...(this.data.cards || [])];
    const sourceCard = cards.find(c => c.id === cardId);
    
    if (!sourceCard) {
      throw new Error(`卡片不存在: ${cardId}`);
    }
    
    if (!sourceCard.aiType) {
      throw new Error(`卡片 ${cardId} 不是 AI 卡片`);
    }
    
    // 创建副本
    const copiedCard = {
      ...sourceCard,
      id: `ai-card-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      title: `${sourceCard.title} (副本)`,
      x: sourceCard.x + offsetX,
      y: sourceCard.y + offsetY,
      // 重置 AI 状态
      aiStatus: 'draft',
      aiResult: null,
      aiMetadata: {
        executedAt: null,
        tokensUsed: 0,
        executionTime: 0,
        error: null,
        sourceCardId: null
      }
    };
    
    cards.push(copiedCard);
    return await this.updateData({ cards });
  };

  // 实例方法：移动 AI 卡片
  Board.prototype.moveAICard = async function(cardId, newX, newY) {
    const cards = [...(this.data.cards || [])];
    const cardIndex = cards.findIndex(c => c.id === cardId);
    
    if (cardIndex === -1) {
      throw new Error(`卡片不存在: ${cardId}`);
    }
    
    if (!cards[cardIndex].aiType) {
      throw new Error(`卡片 ${cardId} 不是 AI 卡片`);
    }
    
    cards[cardIndex] = {
      ...cards[cardIndex],
      x: newX,
      y: newY
    };
    
    return await this.updateData({ cards });
  };

  // 实例方法：更新 AI 卡片配置
  Board.prototype.updateAICardConfig = async function(cardId, newConfig) {
    const cards = [...(this.data.cards || [])];
    const cardIndex = cards.findIndex(c => c.id === cardId);
    
    if (cardIndex === -1) {
      throw new Error(`AI 卡片不存在: ${cardId}`);
    }
    
    if (!cards[cardIndex].aiType) {
      throw new Error(`卡片 ${cardId} 不是 AI 卡片`);
    }
    
    cards[cardIndex] = {
      ...cards[cardIndex],
      aiConfig: {
        ...cards[cardIndex].aiConfig,
        ...newConfig
      }
    };
    
    return await this.updateData({ cards });
  };

  // 实例方法：获取特定类型的 AI 卡片
  Board.prototype.getAICardsByType = function(aiType) {
    return (this.data?.cards || []).filter(card => card.aiType === aiType);
  };

  // 实例方法：检查 AI 卡片是否可以执行
  Board.prototype.canExecuteAICard = function(cardId) {
    const card = (this.data?.cards || []).find(c => c.id === cardId);
    
    if (!card || !card.aiType) {
      return { canExecute: false, reason: '卡片不存在或不是 AI 卡片' };
    }
    
    if (card.aiType === 'ai-result') {
      return { canExecute: false, reason: 'AI 结果卡片不能执行' };
    }
    
    if (card.aiStatus === 'executing') {
      // 开发阶段直接放行，允许重新执行（避免失败后状态卡死）
      // 生产环境可改为：超过 2 分钟才放行
      const executedAt = card.aiMetadata?.executedAt;
      const TIMEOUT_MS = 2 * 60 * 1000; // 2 分钟
      if (!executedAt || (Date.now() - new Date(executedAt).getTime()) > TIMEOUT_MS) {
        console.warn(`[AI] 卡片 ${cardId} 执行超时或状态异常，自动重置`);
      } else if (process.env.NODE_ENV === 'development') {
        console.warn(`[AI] 开发模式：忽略 executing 状态，允许重新执行`);
      } else {
        return { canExecute: false, reason: '卡片正在执行中' };
      }
    }
    
    if (card.aiType === 'ai-prompt' && (!card.content || card.content.trim() === '')) {
      return { canExecute: false, reason: '提示词内容不能为空' };
    }
    
    return { canExecute: true, reason: null };
  };

  // 实例方法：设置 AI 卡片执行状态
  Board.prototype.setAICardExecuting = async function(cardId) {
    const cards = [...(this.data.cards || [])];
    const cardIndex = cards.findIndex(c => c.id === cardId);
    
    if (cardIndex === -1) {
      throw new Error(`AI 卡片不存在: ${cardId}`);
    }
    
    cards[cardIndex] = {
      ...cards[cardIndex],
      aiStatus: 'executing',
      aiMetadata: {
        ...cards[cardIndex].aiMetadata,
        executedAt: new Date().toISOString(), // 记录开始执行时间，用于超时检测
        error: null
      }
    };
    
    return await this.updateData({ cards });
  };

  // ===== 连接管理方法 =====

  // 实例方法：添加连接
  Board.prototype.addConnection = async function(connectionData) {
    const connections = [...(this.data.connections || [])];
    const cards = this.data.cards || [];
    
    // 验证源卡片和目标卡片存在
    const fromCard = cards.find(c => c.id === connectionData.from);
    const toCard = cards.find(c => c.id === connectionData.to);
    
    if (!fromCard) {
      throw new Error(`源卡片不存在: ${connectionData.from}`);
    }
    
    if (!toCard) {
      throw new Error(`目标卡片不存在: ${connectionData.to}`);
    }
    
    // 检查是否已存在相同连接
    const existingConnection = connections.find(
      conn => conn.from === connectionData.from && conn.to === connectionData.to
    );
    
    if (existingConnection) {
      throw new Error(`连接已存在: ${connectionData.from} -> ${connectionData.to}`);
    }
    
    const newConnection = {
      id: connectionData.id || `conn-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      from: connectionData.from,
      to: connectionData.to,
      type: connectionData.type || 'arrow',
      style: connectionData.style || {},
      ...connectionData
    };
    
    connections.push(newConnection);
    
    // 验证连接有效性（避免循环依赖）
    if (this.hasCircularDependency([...connections])) {
      throw new Error('创建连接会导致循环依赖');
    }
    
    return await this.updateData({ connections });
  };

  // 实例方法：删除连接
  Board.prototype.removeConnection = async function(connectionId) {
    const connections = (this.data.connections || []).filter(
      conn => conn.id !== connectionId
    );
    
    return await this.updateData({ connections });
  };

  // 实例方法：更新连接
  Board.prototype.updateConnection = async function(connectionId, updates) {
    const connections = [...(this.data.connections || [])];
    const connectionIndex = connections.findIndex(c => c.id === connectionId);
    
    if (connectionIndex === -1) {
      throw new Error(`连接不存在: ${connectionId}`);
    }
    
    connections[connectionIndex] = {
      ...connections[connectionIndex],
      ...updates,
      id: connectionId // 确保 ID 不被覆盖
    };
    
    // 如果更新了 from 或 to，需要验证循环依赖
    if (updates.from || updates.to) {
      if (this.hasCircularDependency(connections)) {
        throw new Error('更新连接会导致循环依赖');
      }
    }
    
    return await this.updateData({ connections });
  };

  // 实例方法：检查循环依赖
  Board.prototype.hasCircularDependency = function(connections = null) {
    const conns = connections || this.data.connections || [];
    const cards = this.data.cards || [];
    
    // 构建图
    const graph = new Map();
    const visited = new Set();
    const recursionStack = new Set();
    
    // 初始化图
    cards.forEach(card => {
      graph.set(card.id, []);
    });
    
    // 构建边
    conns.forEach(conn => {
      if (graph.has(conn.from) && graph.has(conn.to)) {
        graph.get(conn.from).push(conn.to);
      }
    });
    
    // DFS 检查循环
    const hasCycle = (nodeId) => {
      if (recursionStack.has(nodeId)) {
        return true; // 发现循环
      }
      
      if (visited.has(nodeId)) {
        return false; // 已访问过，无循环
      }
      
      visited.add(nodeId);
      recursionStack.add(nodeId);
      
      const neighbors = graph.get(nodeId) || [];
      for (const neighbor of neighbors) {
        if (hasCycle(neighbor)) {
          return true;
        }
      }
      
      recursionStack.delete(nodeId);
      return false;
    };
    
    // 检查所有节点
    for (const nodeId of graph.keys()) {
      if (!visited.has(nodeId)) {
        if (hasCycle(nodeId)) {
          return true;
        }
      }
    }
    
    return false;
  };

  // 实例方法：获取卡片的所有连接
  Board.prototype.getCardConnections = function(cardId) {
    const connections = this.data.connections || [];
    return {
      incoming: connections.filter(conn => conn.to === cardId),
      outgoing: connections.filter(conn => conn.from === cardId),
      all: connections.filter(conn => conn.from === cardId || conn.to === cardId)
    };
  };

  // 实例方法：获取工作流执行顺序
  Board.prototype.getWorkflowExecutionOrder = function() {
    const cards = this.data?.cards || [];
    const connections = this.data?.connections || [];
    
    // 只考虑 AI 卡片
    const aiCards = cards.filter(card => card.aiType);
    
    if (aiCards.length === 0) {
      return [];
    }
    
    // 构建依赖图
    const graph = new Map();
    const inDegree = new Map();
    
    // 初始化图
    aiCards.forEach(card => {
      graph.set(card.id, []);
      inDegree.set(card.id, 0);
    });
    
    // 构建边
    connections.forEach(conn => {
      if (graph.has(conn.from) && graph.has(conn.to)) {
        graph.get(conn.from).push(conn.to);
        inDegree.set(conn.to, inDegree.get(conn.to) + 1);
      }
    });
    
    // 拓扑排序
    const queue = [];
    const result = [];
    
    // 找到入度为 0 的节点
    inDegree.forEach((degree, nodeId) => {
      if (degree === 0) {
        queue.push(nodeId);
      }
    });
    
    while (queue.length > 0) {
      const current = queue.shift();
      result.push(current);
      
      // 处理邻接节点
      graph.get(current).forEach(neighbor => {
        inDegree.set(neighbor, inDegree.get(neighbor) - 1);
        if (inDegree.get(neighbor) === 0) {
          queue.push(neighbor);
        }
      });
    }
    
    // 检查是否有循环依赖
    if (result.length !== graph.size) {
      throw new Error('检测到循环依赖，无法执行工作流');
    }
    
    return result;
  };

  // 实例方法：启用 AI 工作流
  Board.prototype.enableAIWorkflow = async function(config = {}) {
    const currentData = { ...this.data };
    
    currentData.aiWorkflow = {
      enabled: true,
      autoExecute: config.autoExecute || false,
      executionOrder: [],
      lastExecutedAt: null,
      status: 'idle',
      ...config
    };
    
    // 如果还没有上下文配置，添加默认配置
    if (!currentData.contextConfig) {
      currentData.contextConfig = {
        enableMemory: true,
        memoryDepth: 5,
        includeImages: true,
        scenario: config.scenario || 'general'
      };
    }
    
    // 标记为 AI 画板
    this.isAIBoard = 1;
    
    return await this.updateData(currentData);
  };

  // 实例方法：禁用 AI 工作流
  Board.prototype.disableAIWorkflow = async function() {
    const currentData = { ...this.data };
    
    if (currentData.aiWorkflow) {
      currentData.aiWorkflow.enabled = false;
      currentData.aiWorkflow.status = 'idle';
    }
    
    return await this.updateData(currentData);
  };

  // 实例方法：更新工作流状态
  Board.prototype.updateWorkflowStatus = async function(status, metadata = {}) {
    const currentData = { ...this.data };
    
    if (!currentData.aiWorkflow) {
      currentData.aiWorkflow = {
        enabled: false,
        autoExecute: false,
        executionOrder: [],
        lastExecutedAt: null,
        status: 'idle'
      };
    }
    
    currentData.aiWorkflow.status = status;
    
    if (status === 'running') {
      currentData.aiWorkflow.lastExecutedAt = new Date().toISOString();
    }
    
    if (metadata.executionOrder) {
      currentData.aiWorkflow.executionOrder = metadata.executionOrder;
    }
    
    if (metadata.error) {
      currentData.aiWorkflow.error = metadata.error;
    }
    
    return await this.updateData(currentData);
  };

  // 实例方法：获取可执行的 AI 卡片
  Board.prototype.getExecutableAICards = function() {
    const aiCards = this.getAICards();
    return aiCards.filter(card => {
      const canExecute = this.canExecuteAICard(card.id);
      return canExecute.canExecute;
    });
  };

  // 实例方法：获取工作流统计信息
  Board.prototype.getWorkflowStats = function() {
    const aiCards = this.getAICards();
    const connections = this.data.connections || [];
    
    const stats = {
      totalAICards: aiCards.length,
      promptCards: aiCards.filter(c => c.aiType === 'ai-prompt').length,
      resultCards: aiCards.filter(c => c.aiType === 'ai-result').length,
      workflowCards: aiCards.filter(c => c.aiType === 'ai-workflow').length,
      connections: connections.length,
      aiConnections: connections.filter(conn => {
        const fromCard = aiCards.find(c => c.id === conn.from);
        const toCard = aiCards.find(c => c.id === conn.to);
        return fromCard || toCard;
      }).length,
      status: {
        draft: aiCards.filter(c => c.aiStatus === 'draft').length,
        executing: aiCards.filter(c => c.aiStatus === 'executing').length,
        completed: aiCards.filter(c => c.aiStatus === 'completed').length,
        failed: aiCards.filter(c => c.aiStatus === 'failed').length
      },
      workflowEnabled: this.isAIEnabled(),
      lastExecution: this.data.aiWorkflow?.lastExecutedAt || null
    };
    
    return stats;
  };

  // 类方法：根据用户ID获取白板列表
  Board.findByUserId = async function(userId, options = {}) {
    const defaultOptions = {
      where: { userId },
      order: [['updatedAt', 'DESC']],
      attributes: ['id', 'title', 'createdAt', 'updatedAt'] // 默认不返回完整数据
    };

    return await this.findAll({
      ...defaultOptions,
      ...options
    });
  };

  // 类方法：创建新白板
  Board.createBoard = async function(userId, boardData) {
    const { title, data, isAIBoard } = boardData;
    
    return await this.create({
      userId,
      title: title || '未命名白板',
      data: data || {
        cards: [],
        connections: [],
        groups: [],
        viewport: { x: 0, y: 0, zoom: 1 }
      },
      isAIBoard: isAIBoard === true ? 1 : 0  // 转换为 smallint
    });
  };

  // 类方法：创建 AI 画板
  Board.createAIBoard = async function(userId, boardData) {
    const { title, scenario = 'general' } = boardData;
    
    return await this.create({
      userId,
      title: title || '未命名 AI 画板',
      data: {
        cards: [],
        connections: [],
        groups: [],
        viewport: { x: 0, y: 0, zoom: 1 },
        // AI 工作流配置
        aiWorkflow: {
          enabled: true,
          autoExecute: false,
          executionOrder: [],
          lastExecutedAt: null,
          status: 'idle' // idle, running, completed, failed
        },
        // 上下文配置
        contextConfig: {
          enableMemory: true,
          memoryDepth: 5,
          includeImages: true,
          scenario: scenario
        }
      },
      isAIBoard: 1
    });
  };

  // 类方法：检查用户是否拥有白板
  Board.isOwnedByUser = async function(boardId, userId) {
    const board = await this.findOne({
      where: { id: boardId, userId },
      attributes: ['id']
    });
    return !!board;
  };

  // 定义关联关系
  Board.associate = function(models) {
    // 白板属于某个用户
    Board.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user'
    });

    // 白板可以有多个分享令牌
    Board.hasMany(models.ShareToken, {
      foreignKey: 'boardId',
      as: 'shareTokens',
      onDelete: 'CASCADE'
    });
  };

  return Board;
};