/**
 * 连接关系管理服务
 * 扩展现有连接系统支持AI工作流
 * 实现连接有效性验证、循环依赖检测、数据流定义
 */

const { createAIError } = require('../middlewares/aiErrorHandler');

class ConnectionManager {
  constructor() {
    this.connectionTypes = {
      'arrow': { label: '箭头连接', allowsDataFlow: true },
      'line': { label: '直线连接', allowsDataFlow: false },
      'dashed': { label: '虚线连接', allowsDataFlow: false },
      'ai-flow': { label: 'AI数据流', allowsDataFlow: true, aiOnly: true }
    };
  }

  /**
   * 验证连接有效性
   * @param {Object} connection - 连接对象
   * @param {Array} cards - 卡片数组
   * @param {Array} existingConnections - 现有连接数组
   * @returns {Object} 验证结果
   */
  validateConnection(connection, cards, existingConnections = []) {
    const { from, to, type = 'arrow' } = connection;
    
    // 基础验证
    if (!from || !to) {
      return { valid: false, error: '连接必须指定起点和终点' };
    }

    if (from === to) {
      return { valid: false, error: '不能连接到自身' };
    }

    // 查找卡片
    const fromCard = cards.find(c => c.id === from);
    const toCard = cards.find(c => c.id === to);

    if (!fromCard || !toCard) {
      return { valid: false, error: '连接的卡片不存在' };
    }

    // 检查重复连接
    const isDuplicate = existingConnections.some(conn => 
      conn.from === from && conn.to === to
    );

    if (isDuplicate) {
      return { valid: false, error: '连接已存在' };
    }

    // AI工作流特殊验证
    if (this.isAIWorkflowConnection(fromCard, toCard, type)) {
      return this.validateAIWorkflowConnection(fromCard, toCard, existingConnections);
    }

    return { valid: true };
  }

  /**
   * 检测循环依赖
   * @param {Array} connections - 连接数组
   * @param {Array} cards - 卡片数组
   * @returns {Object} 检测结果
   */
  detectCyclicDependencies(connections, cards) {
    // 构建邻接表
    const graph = new Map();
    const aiCards = cards.filter(card => card.aiType);
    
    // 初始化图
    aiCards.forEach(card => {
      graph.set(card.id, []);
    });

    // 添加边（只考虑AI卡片之间的连接）
    connections.forEach(conn => {
      const fromCard = cards.find(c => c.id === conn.from);
      const toCard = cards.find(c => c.id === conn.to);
      
      if (fromCard?.aiType && toCard?.aiType) {
        if (!graph.has(conn.from)) graph.set(conn.from, []);
        graph.get(conn.from).push(conn.to);
      }
    });

    // DFS检测循环
    const visited = new Set();
    const recursionStack = new Set();
    const cycles = [];

    const dfs = (nodeId, path = []) => {
      if (recursionStack.has(nodeId)) {
        // 找到循环
        const cycleStart = path.indexOf(nodeId);
        const cycle = path.slice(cycleStart).concat([nodeId]);
        cycles.push(cycle);
        return true;
      }

      if (visited.has(nodeId)) {
        return false;
      }

      visited.add(nodeId);
      recursionStack.add(nodeId);
      path.push(nodeId);

      const neighbors = graph.get(nodeId) || [];
      for (const neighbor of neighbors) {
        if (dfs(neighbor, [...path])) {
          // 继续查找其他循环
        }
      }

      recursionStack.delete(nodeId);
      return false;
    };

    // 检查所有节点
    graph.forEach((_, nodeId) => {
      if (!visited.has(nodeId)) {
        dfs(nodeId);
      }
    });

    return {
      hasCycles: cycles.length > 0,
      cycles: cycles.map(cycle => ({
        nodes: cycle,
        cards: cycle.map(id => cards.find(c => c.id === id)).filter(Boolean)
      }))
    };
  }

  /**
   * 分析连接类型和数据流
   * @param {Object} connection - 连接对象
   * @param {Array} cards - 卡片数组
   * @returns {Object} 分析结果
   */
  analyzeConnectionDataFlow(connection, cards) {
    const { from, to, type = 'arrow' } = connection;
    
    const fromCard = cards.find(c => c.id === from);
    const toCard = cards.find(c => c.id === to);

    if (!fromCard || !toCard) {
      return { hasDataFlow: false, flowType: 'none' };
    }

    // 检查是否为AI数据流
    if (fromCard.aiType && toCard.aiType) {
      return this.analyzeAIDataFlow(fromCard, toCard, type);
    }

    // 普通连接
    const connectionType = this.connectionTypes[type] || this.connectionTypes['arrow'];
    return {
      hasDataFlow: connectionType.allowsDataFlow,
      flowType: connectionType.allowsDataFlow ? 'visual' : 'none',
      connectionType: connectionType.label
    };
  }

  /**
   * 获取节点的依赖关系
   * @param {string} cardId - 卡片ID
   * @param {Array} connections - 连接数组
   * @param {Array} cards - 卡片数组
   * @returns {Object} 依赖关系
   */
  getNodeDependencies(cardId, connections, cards) {
    // 获取输入依赖（指向该节点的连接）
    const incomingConnections = connections.filter(conn => conn.to === cardId);
    const dependencies = incomingConnections.map(conn => {
      const sourceCard = cards.find(c => c.id === conn.from);
      return {
        cardId: conn.from,
        card: sourceCard,
        connectionType: conn.type || 'arrow',
        hasDataFlow: this.analyzeConnectionDataFlow(conn, cards).hasDataFlow
      };
    });

    // 获取输出依赖（从该节点出发的连接）
    const outgoingConnections = connections.filter(conn => conn.from === cardId);
    const dependents = outgoingConnections.map(conn => {
      const targetCard = cards.find(c => c.id === conn.to);
      return {
        cardId: conn.to,
        card: targetCard,
        connectionType: conn.type || 'arrow',
        hasDataFlow: this.analyzeConnectionDataFlow(conn, cards).hasDataFlow
      };
    });

    return {
      dependencies,
      dependents,
      hasDependencies: dependencies.length > 0,
      hasDependents: dependents.length > 0,
      isRootNode: dependencies.length === 0,
      isLeafNode: dependents.length === 0
    };
  }

  /**
   * 优化连接布局
   * @param {Array} connections - 连接数组
   * @param {Array} cards - 卡片数组
   * @returns {Array} 优化后的连接数组
   */
  optimizeConnectionLayout(connections, cards) {
    return connections.map(conn => {
      const fromCard = cards.find(c => c.id === conn.from);
      const toCard = cards.find(c => c.id === conn.to);

      if (!fromCard || !toCard) return conn;

      // 计算最优连接点
      const optimalPositions = this.calculateOptimalConnectionPoints(fromCard, toCard);
      
      return {
        ...conn,
        fromPosition: optimalPositions.from,
        toPosition: optimalPositions.to,
        optimized: true
      };
    });
  }

  /**
   * 验证AI工作流连接
   * @param {Object} fromCard - 起始卡片
   * @param {Object} toCard - 目标卡片
   * @param {Array} existingConnections - 现有连接
   * @returns {Object} 验证结果
   */
  validateAIWorkflowConnection(fromCard, toCard, existingConnections) {
    // AI卡片类型兼容性检查
    const compatibility = this.checkAICardCompatibility(fromCard, toCard);
    if (!compatibility.compatible) {
      return { valid: false, error: compatibility.reason };
    }

    // 检查是否会造成循环依赖
    const tempConnections = [...existingConnections, { from: fromCard.id, to: toCard.id }];
    const cycleCheck = this.detectCyclicDependencies(tempConnections, [fromCard, toCard]);
    
    if (cycleCheck.hasCycles) {
      return { 
        valid: false, 
        error: '连接会造成循环依赖',
        cycles: cycleCheck.cycles
      };
    }

    return { valid: true };
  }

  /**
   * 检查AI卡片兼容性
   * @param {Object} fromCard - 起始卡片
   * @param {Object} toCard - 目标卡片
   * @returns {Object} 兼容性结果
   */
  checkAICardCompatibility(fromCard, toCard) {
    const fromType = fromCard.aiType;
    const toType = toCard.aiType;

    // AI卡片类型兼容性规则
    const compatibilityRules = {
      'ai-prompt': ['ai-prompt', 'ai-result', 'ai-workflow'],
      'ai-result': ['ai-prompt', 'ai-workflow'],
      'ai-workflow': ['ai-prompt', 'ai-result', 'ai-workflow']
    };

    const allowedTargets = compatibilityRules[fromType] || [];
    
    if (!allowedTargets.includes(toType)) {
      return {
        compatible: false,
        reason: `${fromType} 类型的卡片不能连接到 ${toType} 类型的卡片`
      };
    }

    return { compatible: true };
  }

  /**
   * 分析AI数据流
   * @param {Object} fromCard - 起始卡片
   * @param {Object} toCard - 目标卡片
   * @param {string} connectionType - 连接类型
   * @returns {Object} 数据流分析
   */
  analyzeAIDataFlow(fromCard, toCard, connectionType) {
    const fromType = fromCard.aiType;
    const toType = toCard.aiType;

    // AI数据流类型定义
    const flowTypes = {
      'ai-prompt->ai-prompt': { type: 'context-flow', description: '上下文传递' },
      'ai-prompt->ai-result': { type: 'execution-flow', description: '执行结果' },
      'ai-result->ai-prompt': { type: 'feedback-flow', description: '结果反馈' },
      'ai-workflow->ai-prompt': { type: 'workflow-input', description: '工作流输入' },
      'ai-prompt->ai-workflow': { type: 'workflow-trigger', description: '工作流触发' }
    };

    const flowKey = `${fromType}->${toType}`;
    const flowInfo = flowTypes[flowKey] || { type: 'generic-flow', description: '通用数据流' };

    return {
      hasDataFlow: true,
      flowType: flowInfo.type,
      description: flowInfo.description,
      connectionType: 'AI数据流'
    };
  }

  /**
   * 计算最优连接点
   * @param {Object} fromCard - 起始卡片
   * @param {Object} toCard - 目标卡片
   * @returns {Object} 最优连接点
   */
  calculateOptimalConnectionPoints(fromCard, toCard) {
    const dx = toCard.x - fromCard.x;
    const dy = toCard.y - fromCard.y;

    // 根据相对位置确定最优连接点
    let fromPosition, toPosition;

    if (Math.abs(dx) > Math.abs(dy)) {
      // 水平方向距离更大
      if (dx > 0) {
        fromPosition = 'right';
        toPosition = 'left';
      } else {
        fromPosition = 'left';
        toPosition = 'right';
      }
    } else {
      // 垂直方向距离更大
      if (dy > 0) {
        fromPosition = 'bottom';
        toPosition = 'top';
      } else {
        fromPosition = 'top';
        toPosition = 'bottom';
      }
    }

    return { from: fromPosition, to: toPosition };
  }

  /**
   * 检查是否为AI工作流连接
   * @param {Object} fromCard - 起始卡片
   * @param {Object} toCard - 目标卡片
   * @param {string} type - 连接类型
   * @returns {boolean} 是否为AI工作流连接
   */
  isAIWorkflowConnection(fromCard, toCard, type) {
    return (fromCard.aiType || toCard.aiType) || type === 'ai-flow';
  }

  /**
   * 生成连接统计信息
   * @param {Array} connections - 连接数组
   * @param {Array} cards - 卡片数组
   * @returns {Object} 统计信息
   */
  generateConnectionStatistics(connections, cards) {
    const stats = {
      totalConnections: connections.length,
      aiConnections: 0,
      regularConnections: 0,
      connectionTypes: {},
      dataFlowConnections: 0,
      cyclicDependencies: 0
    };

    // 分析每个连接
    connections.forEach(conn => {
      const fromCard = cards.find(c => c.id === conn.from);
      const toCard = cards.find(c => c.id === conn.to);
      
      if (fromCard && toCard) {
        // 统计AI连接
        if (fromCard.aiType || toCard.aiType) {
          stats.aiConnections++;
        } else {
          stats.regularConnections++;
        }

        // 统计连接类型
        const type = conn.type || 'arrow';
        stats.connectionTypes[type] = (stats.connectionTypes[type] || 0) + 1;

        // 统计数据流连接
        const flowAnalysis = this.analyzeConnectionDataFlow(conn, cards);
        if (flowAnalysis.hasDataFlow) {
          stats.dataFlowConnections++;
        }
      }
    });

    // 检测循环依赖
    const cycleCheck = this.detectCyclicDependencies(connections, cards);
    stats.cyclicDependencies = cycleCheck.cycles.length;
    stats.hasCycles = cycleCheck.hasCycles;

    return stats;
  }

  /**
   * 获取连接建议
   * @param {string} cardId - 卡片ID
   * @param {Array} cards - 卡片数组
   * @param {Array} existingConnections - 现有连接
   * @returns {Array} 连接建议
   */
  getConnectionSuggestions(cardId, cards, existingConnections) {
    const currentCard = cards.find(c => c.id === cardId);
    if (!currentCard) return [];

    const suggestions = [];
    const existingTargets = new Set(
      existingConnections
        .filter(conn => conn.from === cardId)
        .map(conn => conn.to)
    );

    // 为AI卡片提供智能连接建议
    if (currentCard.aiType) {
      cards.forEach(targetCard => {
        if (targetCard.id === cardId || existingTargets.has(targetCard.id)) return;

        const compatibility = this.checkAICardCompatibility(currentCard, targetCard);
        if (compatibility.compatible) {
          const flowAnalysis = this.analyzeAIDataFlow(currentCard, targetCard, 'arrow');
          
          suggestions.push({
            targetCardId: targetCard.id,
            targetCard,
            reason: flowAnalysis.description,
            flowType: flowAnalysis.flowType,
            priority: this.calculateConnectionPriority(currentCard, targetCard)
          });
        }
      });
    }

    // 按优先级排序
    return suggestions.sort((a, b) => b.priority - a.priority);
  }

  /**
   * 计算连接优先级
   * @param {Object} fromCard - 起始卡片
   * @param {Object} toCard - 目标卡片
   * @returns {number} 优先级分数
   */
  calculateConnectionPriority(fromCard, toCard) {
    let priority = 0;

    // 基于卡片类型的优先级
    if (fromCard.aiType === 'ai-prompt' && toCard.aiType === 'ai-result') {
      priority += 10; // 提示词到结果的连接优先级最高
    } else if (fromCard.aiType === 'ai-result' && toCard.aiType === 'ai-prompt') {
      priority += 8; // 结果反馈到提示词
    } else if (fromCard.aiType === toCard.aiType) {
      priority += 5; // 同类型卡片
    }

    // 基于位置的优先级（距离越近优先级越高）
    const distance = Math.sqrt(
      Math.pow(toCard.x - fromCard.x, 2) + Math.pow(toCard.y - fromCard.y, 2)
    );
    priority += Math.max(0, 100 - distance / 10);

    return priority;
  }
}

module.exports = new ConnectionManager();