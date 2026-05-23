/**
 * 智能上下文检索集成测试
 * 测试AI卡片执行时的智能上下文收集和分析功能
 */

const { Board, AIExecutionHistory, ContextMemory } = require('../../models');
const aiCardExecutionService = require('../../services/aiCardExecutionService');
const contextService = require('../../services/contextService');
const { sequelize } = require('../../config/database');

describe('智能上下文检索集成测试', () => {
  let testBoard;
  let testUserId = 'test-user-context';

  beforeAll(async () => {
    // 确保数据库连接
    await sequelize.authenticate();
  });

  beforeEach(async () => {
    // 创建测试画板
    testBoard = await Board.create({
      userId: testUserId,
      title: '智能上下文测试画板',
      data: {
        cards: [
          {
            id: 'root-card',
            title: '项目规划',
            content: '制定2024年产品发展规划',
            x: 100,
            y: 100,
            type: 'text'
          },
          {
            id: 'ai-card-1',
            title: 'AI功能分析',
            content: '分析AI功能的市场需求',
            x: 300,
            y: 100,
            aiType: 'ai-prompt',
            aiStatus: 'draft',
            aiConfig: {
              model: 'gpt-3.5-turbo',
              temperature: 0.7
            }
          },
          {
            id: 'child-card-1',
            title: '技术调研',
            content: '调研相关技术方案',
            x: 500,
            y: 100,
            type: 'text'
          },
          {
            id: 'sibling-card-1',
            title: '竞品分析',
            content: '分析竞争对手产品',
            x: 300,
            y: 250,
            type: 'text'
          }
        ],
        connections: [
          {
            id: 'conn-1',
            from: 'root-card',
            to: 'ai-card-1',
            type: 'arrow'
          },
          {
            id: 'conn-2',
            from: 'ai-card-1',
            to: 'child-card-1',
            type: 'arrow'
          },
          {
            id: 'conn-3',
            from: 'root-card',
            to: 'sibling-card-1',
            type: 'arrow'
          }
        ],
        groups: [],
        viewport: { x: 0, y: 0, zoom: 1 },
        aiWorkflow: {
          enabled: true,
          status: 'idle'
        },
        contextConfig: {
          enableMemory: true,
          scenario: 'product-planning'
        }
      },
      isAIBoard: 1
    });

    // 预先存储一些上下文记忆
    await contextService.storeContext({
      boardId: testBoard.id,
      contentType: 'card',
      contentId: 'historical-card',
      contentText: '之前我们讨论过AI功能的用户体验设计，需要注重简洁性和易用性',
      metadata: { type: 'historical', relevance: 'high' }
    });
  });

  afterEach(async () => {
    // 清理测试数据
    if (testBoard) {
      await testBoard.destroy();
    }
    
    // 清理上下文记忆
    try {
      if (ContextMemory) {
        await ContextMemory.destroy({
          where: { boardId: testBoard?.id },
          force: true
        });
      }
    } catch (error) {
      console.warn('清理上下文记忆失败:', error.message);
    }
  });

  describe('节点关系分析', () => {
    test('应该正确分析节点的父子关系', async () => {
      const analysis = aiCardExecutionService.analyzeNodeRelationships('ai-card-1', testBoard.data);
      
      expect(analysis).toBeDefined();
      expect(analysis.cardId).toBe('ai-card-1');
      expect(analysis.relationships.hasParents).toBe(true);
      expect(analysis.relationships.hasChildren).toBe(true);
      expect(analysis.relationships.hasSiblings).toBe(true);
      expect(analysis.relationships.parentCount).toBe(1);
      expect(analysis.relationships.childCount).toBe(1);
      expect(analysis.relationships.siblingCount).toBe(1);
      
      // 验证相关节点信息
      expect(analysis.relatedNodes.parents[0].id).toBe('root-card');
      expect(analysis.relatedNodes.children[0].id).toBe('child-card-1');
      expect(analysis.relatedNodes.siblings[0].id).toBe('sibling-card-1');
    });

    test('应该正确识别根节点和叶子节点', async () => {
      const rootAnalysis = aiCardExecutionService.analyzeNodeRelationships('root-card', testBoard.data);
      expect(rootAnalysis.relationships.isRootNode).toBe(true);
      expect(rootAnalysis.relationships.isLeafNode).toBe(false);
      
      const leafAnalysis = aiCardExecutionService.analyzeNodeRelationships('child-card-1', testBoard.data);
      expect(leafAnalysis.relationships.isRootNode).toBe(false);
      expect(leafAnalysis.relationships.isLeafNode).toBe(true);
    });

    test('应该生成准确的上下文摘要', async () => {
      const analysis = aiCardExecutionService.analyzeNodeRelationships('ai-card-1', testBoard.data);
      
      expect(analysis.contextSummary).toContain('AI功能分析');
      expect(analysis.contextSummary).toContain('项目规划');
      expect(analysis.contextSummary).toContain('技术调研');
    });
  });

  describe('路径分析', () => {
    test('应该正确计算节点路径', async () => {
      const pathAnalysis = aiCardExecutionService.analyzeNodePaths('ai-card-1', testBoard.data);
      
      expect(pathAnalysis).toBeDefined();
      expect(pathAnalysis.maxDepth).toBeGreaterThan(0);
      expect(pathAnalysis.rootNodes).toHaveLength(1);
      expect(pathAnalysis.rootNodes[0].id).toBe('root-card');
      expect(pathAnalysis.allPaths.length).toBeGreaterThan(0);
    });

    test('应该找到最短路径', async () => {
      const pathAnalysis = aiCardExecutionService.analyzeNodePaths('child-card-1', testBoard.data);
      
      expect(pathAnalysis.shortestPaths).toBeDefined();
      expect(pathAnalysis.shortestPaths.length).toBeGreaterThan(0);
      expect(pathAnalysis.maxDepth).toBe(3); // root -> ai-card -> child-card
    });
  });

  describe('语义关系分析', () => {
    test('应该分析内容的语义相似性', async () => {
      const semanticAnalysis = aiCardExecutionService.analyzeSemanticRelationships('ai-card-1', testBoard.data);
      
      expect(semanticAnalysis).toBeDefined();
      expect(semanticAnalysis.currentKeywords).toBeDefined();
      expect(semanticAnalysis.semanticConnections).toBeDefined();
      expect(Array.isArray(semanticAnalysis.semanticConnections)).toBe(true);
    });

    test('应该计算平均相似度', async () => {
      const semanticAnalysis = aiCardExecutionService.analyzeSemanticRelationships('ai-card-1', testBoard.data);
      
      expect(typeof semanticAnalysis.avgSimilarity).toBe('number');
      expect(semanticAnalysis.avgSimilarity).toBeGreaterThanOrEqual(0);
      expect(semanticAnalysis.avgSimilarity).toBeLessThanOrEqual(1);
    });
  });

  describe('多层次记忆搜索', () => {
    test('应该搜索内容相关的记忆', async () => {
      const nodeAnalysis = aiCardExecutionService.analyzeNodeRelationships('ai-card-1', testBoard.data);
      const memories = await aiCardExecutionService.searchMultiLevelMemory(
        testBoard.id,
        'AI功能分析',
        nodeAnalysis,
        { limit: 5, minSimilarity: 0.3 }
      );
      
      expect(Array.isArray(memories)).toBe(true);
      // 注意：由于是模拟环境，可能没有实际的记忆数据
    });

    test('应该基于节点关系搜索记忆', async () => {
      const nodeAnalysis = aiCardExecutionService.analyzeNodeRelationships('ai-card-1', testBoard.data);
      const memories = await aiCardExecutionService.searchMultiLevelMemory(
        testBoard.id,
        '产品规划',
        nodeAnalysis,
        { limit: 3, minSimilarity: 0.4 }
      );
      
      expect(Array.isArray(memories)).toBe(true);
    });
  });

  describe('增强上下文收集', () => {
    test('应该收集完整的增强上下文', async () => {
      const baseContext = { scenario: 'product-planning' };
      const enhancedContext = await aiCardExecutionService.collectEnhancedContext(
        testBoard,
        'ai-card-1',
        baseContext,
        { includeMemory: true, includeRelationships: true }
      );
      
      expect(enhancedContext).toBeDefined();
      expect(enhancedContext.cardId).toBe('ai-card-1');
      expect(enhancedContext.boardId).toBe(testBoard.id);
      expect(enhancedContext.nodeAnalysis).toBeDefined();
      expect(enhancedContext.qualityScore).toBeDefined();
      expect(typeof enhancedContext.qualityScore).toBe('number');
    });

    test('应该包含节点关系分析', async () => {
      const enhancedContext = await aiCardExecutionService.collectEnhancedContext(
        testBoard,
        'ai-card-1',
        {},
        { includeRelationships: true }
      );
      
      expect(enhancedContext.nodeAnalysis).toBeDefined();
      expect(enhancedContext.nodeAnalysis.pathAnalysis).toBeDefined();
      expect(enhancedContext.nodeAnalysis.semanticAnalysis).toBeDefined();
    });

    test('应该评估上下文质量', async () => {
      const enhancedContext = await aiCardExecutionService.collectEnhancedContext(
        testBoard,
        'ai-card-1',
        {},
        { includeMemory: true, includeRelationships: true }
      );
      
      expect(enhancedContext.qualityScore).toBeGreaterThan(0);
      expect(enhancedContext.qualityScore).toBeLessThanOrEqual(100);
    });
  });

  describe('上下文字符串构建', () => {
    test('应该构建结构化的上下文字符串', async () => {
      const enhancedContext = await aiCardExecutionService.collectEnhancedContext(
        testBoard,
        'ai-card-1',
        {},
        { includeMemory: true, includeRelationships: true }
      );
      
      const contextString = aiCardExecutionService.buildContextString(enhancedContext);
      
      expect(typeof contextString).toBe('string');
      expect(contextString.length).toBeGreaterThan(0);
      expect(contextString).toContain('节点位置');
    });

    test('应该包含路径和语义信息', async () => {
      const enhancedContext = await aiCardExecutionService.collectEnhancedContext(
        testBoard,
        'ai-card-1',
        {},
        { includeRelationships: true }
      );
      
      const contextString = aiCardExecutionService.buildContextString(enhancedContext);
      
      if (enhancedContext.nodeAnalysis?.pathAnalysis?.maxDepth > 0) {
        expect(contextString).toContain('节点深度');
      }
    });
  });

  describe('完整提示词构建', () => {
    test('应该构建智能化的完整提示词', async () => {
      const enhancedContext = await aiCardExecutionService.collectEnhancedContext(
        testBoard,
        'ai-card-1',
        {},
        { includeMemory: true, includeRelationships: true }
      );
      
      const contextString = aiCardExecutionService.buildContextString(enhancedContext);
      const fullPrompt = aiCardExecutionService.buildFullPrompt(
        '请分析AI功能的市场前景',
        contextString,
        'product-planning',
        enhancedContext.nodeAnalysis
      );
      
      expect(typeof fullPrompt).toBe('string');
      expect(fullPrompt.length).toBeGreaterThan(0);
      expect(fullPrompt).toContain('用户请求');
      expect(fullPrompt).toContain('上下文信息');
    });

    test('应该包含节点特征分析', async () => {
      const enhancedContext = await aiCardExecutionService.collectEnhancedContext(
        testBoard,
        'root-card', // 根节点
        {},
        { includeRelationships: true }
      );
      
      const contextString = aiCardExecutionService.buildContextString(enhancedContext);
      const fullPrompt = aiCardExecutionService.buildFullPrompt(
        '制定详细计划',
        contextString,
        'product-planning',
        enhancedContext.nodeAnalysis
      );
      
      expect(fullPrompt).toContain('节点特征');
      expect(fullPrompt).toContain('起始节点');
    });

    test('应该提供智能处理指导', async () => {
      const enhancedContext = await aiCardExecutionService.collectEnhancedContext(
        testBoard,
        'ai-card-1',
        {},
        { includeMemory: true, includeRelationships: true }
      );
      
      const contextString = aiCardExecutionService.buildContextString(enhancedContext);
      const fullPrompt = aiCardExecutionService.buildFullPrompt(
        '优化功能设计',
        contextString,
        'product-planning',
        enhancedContext.nodeAnalysis
      );
      
      expect(fullPrompt).toContain('处理指导');
    });
  });

  describe('上下文质量评估', () => {
    test('应该正确评估上下文质量', async () => {
      const context = {
        cardId: 'ai-card-1',
        boardId: testBoard.id,
        userId: testUserId,
        nodeAnalysis: {
          pathAnalysis: { maxDepth: 2 },
          semanticAnalysis: { avgSimilarity: 0.6 }
        },
        relatedMemory: [
          { similarity: 0.8, text: 'test memory' }
        ],
        scenario: 'product-planning',
        memoryEnhanced: true
      };
      
      const qualityScore = aiCardExecutionService.assessContextQuality(context);
      
      expect(typeof qualityScore).toBe('number');
      expect(qualityScore).toBeGreaterThan(0);
      expect(qualityScore).toBeLessThanOrEqual(100);
    });

    test('应该根据不同因素调整质量分数', async () => {
      const basicContext = {
        cardId: 'ai-card-1',
        boardId: testBoard.id,
        userId: testUserId
      };
      
      const enhancedContext = {
        ...basicContext,
        nodeAnalysis: {
          pathAnalysis: { maxDepth: 3 },
          semanticAnalysis: { avgSimilarity: 0.7 }
        },
        relatedMemory: [
          { similarity: 0.9, text: 'high quality memory' },
          { similarity: 0.8, text: 'another memory' },
          { similarity: 0.7, text: 'third memory' }
        ],
        scenario: 'specialized',
        memoryEnhanced: true
      };
      
      const basicScore = aiCardExecutionService.assessContextQuality(basicContext);
      const enhancedScore = aiCardExecutionService.assessContextQuality(enhancedContext);
      
      expect(enhancedScore).toBeGreaterThan(basicScore);
    });
  });
});