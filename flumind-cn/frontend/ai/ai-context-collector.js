/**
 * 模块名称：AI 上下文收集器（增强版）
 * 职责：扩展现有 ContextCollector 功能，支持 AI 上下文收集和智能分析
 * 
 * 依赖：
 * - ContextCollector (基础版本)
 * - httpClient (可选，用于记忆功能)
 * 
 * 使用方式：
 * import { AIContextCollector } from './ai/ai-context-collector.js';
 * const collector = new AIContextCollector();
 * const context = await collector.collectAIContext(cardId, board);
 */

import { ContextCollector } from './context-collector.js';

class AIContextCollector {
  constructor(options = {}) {
    this.MAX_CHAIN_DEPTH = 5;
    this.MAX_SIBLING_NODES = 10;
    this.MAX_TOTAL_NODES = 50;
    
    this.MAX_AI_CONTEXT_LENGTH = 4000;
    this.CONTEXT_RELEVANCE_THRESHOLD = 0.7;
    this.MAX_MEMORY_ITEMS = 5;
    
    this.baseCollector = null;
    this.httpClient = options.httpClient || null;
  }

  setHttpClient(httpClient) {
    this.httpClient = httpClient;
  }

  async collectAIContext(cardId, board, options = {}) {
    const {
      includeMemory = true,
      includeAICards = true,
      includeWorkflowContext = true,
      scenario = 'general'
    } = options;

    try {
      if (!this.baseCollector) {
        this.baseCollector = new ContextCollector();
      }
      
      let baseContext = {};
      if (this.baseCollector) {
        baseContext = this.baseCollector.collectContext(cardId, board);
      } else {
        baseContext = this.collectBasicContext(cardId, board);
      }
      
      const aiContext = {
        ...baseContext,
        aiEnhanced: true,
        collectedAt: new Date().toISOString(),
        boardId: board.id || null,
        scenario: scenario
      };

      if (includeAICards) {
        aiContext.aiCards = this.collectAICardsContext(board);
      }

      if (includeWorkflowContext) {
        aiContext.workflowContext = this.collectWorkflowContext(board);
      }

      aiContext.nodeAnalysis = this.analyzeNodeRelationships(cardId, board);
      aiContext.contextStats = this.calculateContextStats(aiContext);

      if (includeMemory && this.httpClient) {
        try {
          aiContext.relatedMemory = await this.fetchRelatedMemory(cardId, board.id);
        } catch (error) {
          console.warn('获取相关记忆失败:', error.message);
          aiContext.relatedMemory = [];
        }
      }

      const optimizedContext = this.optimizeContextLength(aiContext);

      console.log('🧠 AI 上下文收集完成:', {
        cardId,
        totalLength: optimizedContext.contextStats.totalLength,
        aiCardsCount: optimizedContext.aiCards?.length || 0,
        memoryItemsCount: optimizedContext.relatedMemory?.length || 0
      });

      return optimizedContext;

    } catch (error) {
      console.error('AI 上下文收集失败:', error);
      if (this.baseCollector) {
        return this.baseCollector.collectContext(cardId, board);
      } else {
        return this.collectBasicContext(cardId, board);
      }
    }
  }

  collectBasicContext(cardId, board) {
    const cards = board.cards || [];
    const connections = board.connections || [];
    
    const currentCard = cards.find(c => c.id === cardId);
    if (!currentCard) {
      return {
        currentNode: null,
        nodeChain: [],
        siblingNodes: [],
        error: 'Card not found'
      };
    }

    const incomingConnections = connections.filter(conn => conn.to === cardId);
    const outgoingConnections = connections.filter(conn => conn.from === cardId);
    
    const parentNodes = incomingConnections.map(conn => 
      cards.find(c => c.id === conn.from)
    ).filter(Boolean);
    
    const childNodes = outgoingConnections.map(conn => 
      cards.find(c => c.id === conn.to)
    ).filter(Boolean);

    const nodeChain = [currentCard];
    if (parentNodes.length > 0) {
      nodeChain.unshift(parentNodes[0]);
    }

    const siblingNodes = [];
    parentNodes.forEach(parent => {
      const siblings = connections
        .filter(conn => conn.from === parent.id && conn.to !== cardId)
        .map(conn => cards.find(c => c.id === conn.to))
        .filter(Boolean);
      
      siblings.forEach(sibling => {
        if (!siblingNodes.find(s => s.id === sibling.id)) {
          siblingNodes.push(sibling);
        }
      });
    });

    return {
      currentNode: currentCard,
      nodeChain,
      siblingNodes: siblingNodes.slice(0, this.MAX_SIBLING_NODES),
      parentNodes,
      childNodes
    };
  }

  collectAICardsContext(board) {
    if (!board.cards) return [];

    const aiCards = board.cards.filter(card => card.aiType);
    
    return aiCards.map(card => ({
      id: card.id,
      title: card.title || '',
      content: card.content || '',
      aiType: card.aiType,
      aiStatus: card.aiStatus || 'draft',
      aiResult: card.aiResult || null,
      position: { x: card.x, y: card.y },
      metadata: {
        tokensUsed: card.aiMetadata?.tokensUsed || 0,
        executedAt: card.aiMetadata?.executedAt || null,
        model: card.aiConfig?.model || null
      }
    }));
  }

  collectWorkflowContext(board) {
    const workflowContext = {
      enabled: false,
      status: 'idle',
      aiCardsCount: 0,
      connectionsCount: 0
    };

    if (board.data?.aiWorkflow) {
      workflowContext.enabled = board.data.aiWorkflow.enabled || false;
      workflowContext.status = board.data.aiWorkflow.status || 'idle';
      workflowContext.autoExecute = board.data.aiWorkflow.autoExecute || false;
      workflowContext.lastExecutedAt = board.data.aiWorkflow.lastExecutedAt || null;
    }

    if (board.cards) {
      workflowContext.aiCardsCount = board.cards.filter(card => card.aiType).length;
    }

    if (board.connections) {
      workflowContext.connectionsCount = board.connections.length;
    }

    return workflowContext;
  }

  analyzeNodeRelationships(cardId, board) {
    const connections = board.connections || [];
    const cards = board.cards || [];
    
    const currentCard = cards.find(c => c.id === cardId);
    
    const incomingConnections = connections.filter(conn => conn.to === cardId);
    const outgoingConnections = connections.filter(conn => conn.from === cardId);
    
    const parentNodes = incomingConnections.map(conn => 
      cards.find(c => c.id === conn.from)
    ).filter(Boolean);
    
    const childNodes = outgoingConnections.map(conn => 
      cards.find(c => c.id === conn.to)
    ).filter(Boolean);

    const depth = this.calculateNodeDepth(cardId, connections);
    
    const nodeTypes = {
      current: currentCard?.type || currentCard?.aiType || 'unknown',
      parents: parentNodes.map(node => node.type || node.aiType || 'unknown'),
      children: childNodes.map(node => node.type || node.aiType || 'unknown')
    };

    return {
      depth,
      hasParents: parentNodes.length > 0,
      hasChildren: childNodes.length > 0,
      parentCount: parentNodes.length,
      childCount: childNodes.length,
      isLeafNode: childNodes.length === 0,
      isRootNode: parentNodes.length === 0,
      nodeTypes,
      connectionPattern: this.analyzeConnectionPattern(cardId, connections),
      parentNodes: parentNodes.map(node => ({
        id: node.id,
        title: node.title || '',
        type: node.type || node.aiType || 'unknown'
      })),
      childNodes: childNodes.map(node => ({
        id: node.id,
        title: node.title || '',
        type: node.type || node.aiType || 'unknown'
      }))
    };
  }

  calculateNodeDepth(cardId, connections) {
    let depth = 0;
    let currentId = cardId;
    const visited = new Set();

    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const parentConnection = connections.find(conn => conn.to === currentId);
      
      if (parentConnection) {
        depth++;
        currentId = parentConnection.from;
      } else {
        break;
      }
    }

    return depth;
  }

  analyzeConnectionPattern(cardId, connections) {
    const incomingCount = connections.filter(conn => conn.to === cardId).length;
    const outgoingCount = connections.filter(conn => conn.from === cardId).length;

    if (incomingCount === 0 && outgoingCount === 0) return 'isolated';
    if (incomingCount === 0 && outgoingCount > 0) return 'root';
    if (incomingCount > 0 && outgoingCount === 0) return 'leaf';
    if (incomingCount === 1 && outgoingCount === 1) return 'chain';
    if (incomingCount === 1 && outgoingCount > 1) return 'branch';
    if (incomingCount > 1 && outgoingCount >= 1) return 'merge';
    
    return 'complex';
  }

  async fetchRelatedMemory(cardId, boardId) {
    if (!boardId || !this.httpClient) return [];

    try {
      const response = await this.httpClient.post('/api/ai/context/search', {
        boardId,
        cardId,
        limit: this.MAX_MEMORY_ITEMS
      });

      if (response.success && response.data) {
        return response.data.map(item => ({
          text: item.contentText || item.content_text,
          type: item.contentType || item.content_type,
          similarity: item.similarity,
          createdAt: item.createdAt || item.created_at,
          metadata: item.metadata || {}
        }));
      }

      return [];

    } catch (error) {
      console.warn('获取相关记忆失败:', error.message);
      return [];
    }
  }

  async storeContextToMemory(boardId, boardData) {
    if (!boardId || !this.httpClient) return false;

    try {
      const response = await this.httpClient.post('/api/ai/context/collect', {
        boardId
      });

      if (response.success) {
        console.log(`📦 成功存储了 ${response.data.successfullyStored} 个上下文项到记忆系统`);
        return true;
      }

      return false;

    } catch (error) {
      console.warn('存储上下文到记忆系统失败:', error.message);
      return false;
    }
  }

  async enhanceContextWithBackend(baseContext, boardId, options = {}) {
    if (!boardId || !this.httpClient) return baseContext;

    try {
      const response = await this.httpClient.post('/api/ai/context/enhance', {
        boardId,
        cardId: baseContext.currentNode?.id,
        baseContext,
        ...options
      });

      if (response.success && response.data) {
        console.log('🧠 后端上下文增强成功');
        return response.data;
      }

      return baseContext;

    } catch (error) {
      console.warn('后端上下文增强失败:', error.message);
      return baseContext;
    }
  }

  calculateContextStats(context) {
    let totalLength = 0;
    let nodeCount = 0;

    if (context.currentNode) {
      totalLength += (context.currentNode.title || '').length;
      totalLength += (context.currentNode.content || '').length;
      nodeCount++;
    }

    if (context.nodeChain) {
      context.nodeChain.forEach(node => {
        totalLength += (node.title || '').length;
        totalLength += (node.content || '').length;
        nodeCount++;
      });
    }

    if (context.siblingNodes) {
      context.siblingNodes.forEach(node => {
        totalLength += (node.title || '').length;
        totalLength += (node.content || '').length;
        nodeCount++;
      });
    }

    if (context.aiCards) {
      context.aiCards.forEach(card => {
        totalLength += (card.title || '').length;
        totalLength += (card.content || '').length;
        if (card.aiResult) {
          totalLength += card.aiResult.length;
        }
      });
    }

    if (context.relatedMemory) {
      context.relatedMemory.forEach(memory => {
        totalLength += (memory.text || '').length;
      });
    }

    return {
      totalLength,
      nodeCount,
      aiCardsCount: context.aiCards?.length || 0,
      memoryItemsCount: context.relatedMemory?.length || 0,
      exceedsLimit: totalLength > this.MAX_AI_CONTEXT_LENGTH
    };
  }

  optimizeContextLength(context) {
    if (context.contextStats.totalLength <= this.MAX_AI_CONTEXT_LENGTH) {
      return context;
    }

    console.log('🔧 上下文长度超限，开始优化...');
    const optimizedContext = { ...context };

    const truncateText = (text, maxLength = 200) => {
      if (!text || text.length <= maxLength) return text;
      return text.substring(0, maxLength) + '...';
    };

    if (optimizedContext.currentNode) {
      optimizedContext.currentNode.content = truncateText(optimizedContext.currentNode.content, 300);
    }

    if (optimizedContext.nodeChain) {
      optimizedContext.nodeChain = optimizedContext.nodeChain.map(node => ({
        ...node,
        content: truncateText(node.content, 150)
      }));
    }

    if (optimizedContext.siblingNodes && optimizedContext.siblingNodes.length > 5) {
      optimizedContext.siblingNodes = optimizedContext.siblingNodes.slice(0, 5);
    }

    if (optimizedContext.siblingNodes) {
      optimizedContext.siblingNodes = optimizedContext.siblingNodes.map(node => ({
        ...node,
        content: truncateText(node.content, 100)
      }));
    }

    if (optimizedContext.relatedMemory && optimizedContext.relatedMemory.length > 3) {
      optimizedContext.relatedMemory = optimizedContext.relatedMemory.slice(0, 3);
    }

    optimizedContext.contextStats = this.calculateContextStats(optimizedContext);
    optimizedContext.optimized = true;

    console.log('✅ 上下文优化完成:', {
      原始长度: context.contextStats.totalLength,
      优化后长度: optimizedContext.contextStats.totalLength
    });

    return optimizedContext;
  }

  formatContextForAI(context, options = {}) {
    const {
      includeNodeChain = true,
      includeSiblings = true,
      includeAICards = true,
      includeMemory = true,
      language = 'zh'
    } = options;

    const parts = [];

    if (context.currentNode) {
      parts.push(`当前节点: ${context.currentNode.title}`);
      if (context.currentNode.content) {
        parts.push(`内容: ${context.currentNode.content}`);
      }
    }

    if (includeNodeChain && context.nodeChain && context.nodeChain.length > 1) {
      const chainText = context.nodeChain.map(node => node.title).join(' → ');
      parts.push(`上下文路径: ${chainText}`);
    }

    if (includeSiblings && context.siblingNodes && context.siblingNodes.length > 0) {
      const siblingsText = context.siblingNodes.map(node => 
        `${node.title}${node.content ? ': ' + node.content.substring(0, 50) + '...' : ''}`
      ).join('; ');
      parts.push(`相关节点: ${siblingsText}`);
    }

    if (includeAICards && context.aiCards && context.aiCards.length > 0) {
      const aiCardsText = context.aiCards.map(card => 
        `${card.title}(${card.aiType}${card.aiStatus === 'completed' ? ', 已完成' : ''})`
      ).join('; ');
      parts.push(`AI 卡片: ${aiCardsText}`);
    }

    if (includeMemory && context.relatedMemory && context.relatedMemory.length > 0) {
      const memoryText = context.relatedMemory.map(memory => 
        memory.text.substring(0, 100) + '...'
      ).join('; ');
      parts.push(`相关记忆: ${memoryText}`);
    }

    if (context.nodeAnalysis) {
      const analysis = context.nodeAnalysis;
      const analysisText = [];
      
      if (analysis.isRootNode) analysisText.push('根节点');
      if (analysis.isLeafNode) analysisText.push('叶子节点');
      if (analysis.depth > 0) analysisText.push(`深度${analysis.depth}`);
      
      if (analysisText.length > 0) {
        parts.push(`节点特征: ${analysisText.join(', ')}`);
      }
    }

    return parts.join('\n\n');
  }

  assessContextQuality(context) {
    const assessment = {
      score: 0,
      issues: [],
      suggestions: [],
      grade: 'D'
    };

    if (!context.currentNode) {
      assessment.issues.push('缺少当前节点信息');
    } else {
      assessment.score += 20;
      
      if (context.currentNode.content) {
        assessment.score += 10;
      } else {
        assessment.suggestions.push('当前节点缺少内容描述');
      }
    }

    if (context.nodeChain && context.nodeChain.length > 1) {
      assessment.score += 15;
    } else {
      assessment.suggestions.push('缺少节点链上下文');
    }

    if (context.siblingNodes && context.siblingNodes.length > 0) {
      assessment.score += 15;
    } else {
      assessment.suggestions.push('缺少兄弟节点上下文');
    }

    if (context.aiCards && context.aiCards.length > 0) {
      assessment.score += 20;
    }

    if (context.relatedMemory && context.relatedMemory.length > 0) {
      assessment.score += 20;
    }

    if (context.contextStats) {
      if (context.contextStats.totalLength > this.MAX_AI_CONTEXT_LENGTH) {
        assessment.issues.push('上下文长度过长，可能影响AI处理效果');
        assessment.score -= 10;
      } else if (context.contextStats.totalLength < 100) {
        assessment.issues.push('上下文信息过少，可能影响AI理解');
        assessment.score -= 5;
      }
    }

    if (assessment.score >= 80) assessment.grade = 'A';
    else if (assessment.score >= 60) assessment.grade = 'B';
    else if (assessment.score >= 40) assessment.grade = 'C';
    else assessment.grade = 'D';

    return assessment;
  }
}

export { AIContextCollector };
