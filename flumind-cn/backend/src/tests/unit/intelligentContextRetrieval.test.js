/**
 * 智能上下文检索单元测试
 * 测试AI卡片执行服务中的智能上下文分析功能
 */

const aiCardExecutionService = require('../../services/aiCardExecutionService');

describe('智能上下文检索单元测试', () => {
  // 测试数据
  const mockBoardData = {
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
        content: '分析AI功能的市场需求和技术可行性',
        x: 300,
        y: 100,
        aiType: 'ai-prompt',
        aiStatus: 'draft'
      },
      {
        id: 'child-card-1',
        title: '技术调研',
        content: '调研相关技术方案和实现难度',
        x: 500,
        y: 100,
        type: 'text'
      },
      {
        id: 'sibling-card-1',
        title: '竞品分析',
        content: '分析竞争对手产品功能和市场定位',
        x: 300,
        y: 250,
        type: 'text'
      },
      {
        id: 'isolated-card',
        title: '独立节点',
        content: '这是一个没有连接的独立节点',
        x: 700,
        y: 300,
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
    ]
  };

  describe('节点关系分析', () => {
    test('应该正确分析中间节点的关系', () => {
      const analysis = aiCardExecutionService.analyzeNodeRelationships('ai-card-1', mockBoardData);
      
      expect(analysis).toBeDefined();
      expect(analysis.cardId).toBe('ai-card-1');
      
      // 验证关系统计
      expect(analysis.relationships.hasParents).toBe(true);
      expect(analysis.relationships.hasChildren).toBe(true);
      expect(analysis.relationships.hasSiblings).toBe(true);
      expect(analysis.relationships.parentCount).toBe(1);
      expect(analysis.relationships.childCount).toBe(1);
      expect(analysis.relationships.siblingCount).toBe(1);
      expect(analysis.relationships.isRootNode).toBe(false);
      expect(analysis.relationships.isLeafNode).toBe(false);
      
      // 验证相关节点
      expect(analysis.relatedNodes.parents).toHaveLength(1);
      expect(analysis.relatedNodes.parents[0].id).toBe('root-card');
      expect(analysis.relatedNodes.children).toHaveLength(1);
      expect(analysis.relatedNodes.children[0].id).toBe('child-card-1');
      expect(analysis.relatedNodes.siblings).toHaveLength(1);
      expect(analysis.relatedNodes.siblings[0].id).toBe('sibling-card-1');
    });

    test('应该正确识别根节点', () => {
      const analysis = aiCardExecutionService.analyzeNodeRelationships('root-card', mockBoardData);
      
      expect(analysis.relationships.isRootNode).toBe(true);
      expect(analysis.relationships.isLeafNode).toBe(false);
      expect(analysis.relationships.hasParents).toBe(false);
      expect(analysis.relationships.hasChildren).toBe(true);
      expect(analysis.relationships.childCount).toBe(2);
    });

    test('应该正确识别叶子节点', () => {
      const analysis = aiCardExecutionService.analyzeNodeRelationships('child-card-1', mockBoardData);
      
      expect(analysis.relationships.isRootNode).toBe(false);
      expect(analysis.relationships.isLeafNode).toBe(true);
      expect(analysis.relationships.hasParents).toBe(true);
      expect(analysis.relationships.hasChildren).toBe(false);
      expect(analysis.relationships.parentCount).toBe(1);
    });

    test('应该正确识别孤立节点', () => {
      const analysis = aiCardExecutionService.analyzeNodeRelationships('isolated-card', mockBoardData);
      
      expect(analysis.relationships.isRootNode).toBe(true); // 没有父节点
      expect(analysis.relationships.isLeafNode).toBe(true); // 没有子节点
      expect(analysis.relationships.hasParents).toBe(false);
      expect(analysis.relationships.hasChildren).toBe(false);
      expect(analysis.relationships.hasSiblings).toBe(false);
    });

    test('应该生成准确的上下文摘要', () => {
      const analysis = aiCardExecutionService.analyzeNodeRelationships('ai-card-1', mockBoardData);
      
      expect(analysis.contextSummary).toContain('AI功能分析');
      expect(analysis.contextSummary).toContain('项目规划');
      expect(analysis.contextSummary).toContain('技术调研');
      expect(analysis.contextSummary).toContain('同级节点: 1个');
    });
  });

  describe('路径分析', () => {
    test('应该正确计算节点路径', () => {
      const pathAnalysis = aiCardExecutionService.analyzeNodePaths('ai-card-1', mockBoardData);
      
      expect(pathAnalysis).toBeDefined();
      expect(pathAnalysis.maxDepth).toBe(2); // root -> ai-card
      expect(pathAnalysis.rootNodes).toHaveLength(1);
      expect(pathAnalysis.rootNodes[0].id).toBe('root-card');
      expect(pathAnalysis.allPaths).toHaveLength(1);
      expect(pathAnalysis.shortestPaths).toHaveLength(1);
      expect(pathAnalysis.pathCount).toBe(1);
    });

    test('应该正确计算深层节点路径', () => {
      const pathAnalysis = aiCardExecutionService.analyzeNodePaths('child-card-1', mockBoardData);
      
      expect(pathAnalysis.maxDepth).toBe(3); // root -> ai-card -> child-card
      expect(pathAnalysis.allPaths[0]).toEqual(['root-card', 'ai-card-1', 'child-card-1']);
    });

    test('应该处理孤立节点', () => {
      const pathAnalysis = aiCardExecutionService.analyzeNodePaths('isolated-card', mockBoardData);
      
      expect(pathAnalysis.maxDepth).toBe(1); // 只有自己
      expect(pathAnalysis.rootNodes).toHaveLength(1);
      expect(pathAnalysis.rootNodes[0].id).toBe('isolated-card');
      expect(pathAnalysis.allPaths).toHaveLength(1);
      expect(pathAnalysis.allPaths[0]).toEqual(['isolated-card']);
    });

    test('应该计算平均深度', () => {
      const pathAnalysis = aiCardExecutionService.analyzeNodePaths('ai-card-1', mockBoardData);
      
      expect(typeof pathAnalysis.avgDepth).toBe('number');
      expect(pathAnalysis.avgDepth).toBe(2.0);
    });
  });

  describe('语义关系分析', () => {
    test('应该分析内容的语义相似性', () => {
      const semanticAnalysis = aiCardExecutionService.analyzeSemanticRelationships('ai-card-1', mockBoardData);
      
      expect(semanticAnalysis).toBeDefined();
      expect(Array.isArray(semanticAnalysis.currentKeywords)).toBe(true);
      expect(semanticAnalysis.currentKeywords.length).toBeGreaterThan(0);
      expect(Array.isArray(semanticAnalysis.semanticConnections)).toBe(true);
      expect(typeof semanticAnalysis.avgSimilarity).toBe('number');
    });

    test('应该提取关键词', () => {
      const semanticAnalysis = aiCardExecutionService.analyzeSemanticRelationships('ai-card-1', mockBoardData);
      
      // 应该包含来自标题和内容的关键词
      const keywords = semanticAnalysis.currentKeywords;
      
      // 由于关键词提取可能包含完整词组，我们检查是否包含相关内容
      const keywordString = keywords.join(' ');
      expect(keywordString).toContain('ai');
      expect(keywordString).toContain('功能');
      expect(keywordString).toContain('分析');
    });

    test('应该计算语义连接', () => {
      const semanticAnalysis = aiCardExecutionService.analyzeSemanticRelationships('ai-card-1', mockBoardData);
      
      expect(semanticAnalysis.semanticConnections.length).toBeGreaterThan(0);
      
      // 每个连接应该有必要的属性
      semanticAnalysis.semanticConnections.forEach(connection => {
        expect(connection).toHaveProperty('nodeId');
        expect(connection).toHaveProperty('title');
        expect(connection).toHaveProperty('similarity');
        expect(connection).toHaveProperty('commonKeywords');
        expect(typeof connection.similarity).toBe('number');
        expect(connection.similarity).toBeGreaterThanOrEqual(0);
        expect(connection.similarity).toBeLessThanOrEqual(1);
      });
    });

    test('应该按相似度排序', () => {
      const semanticAnalysis = aiCardExecutionService.analyzeSemanticRelationships('ai-card-1', mockBoardData);
      
      const similarities = semanticAnalysis.semanticConnections.map(conn => conn.similarity);
      const sortedSimilarities = [...similarities].sort((a, b) => b - a);
      
      expect(similarities).toEqual(sortedSimilarities);
    });
  });

  describe('上下文质量评估', () => {
    test('应该正确评估基础上下文质量', () => {
      const context = {
        cardId: 'ai-card-1',
        boardId: 'test-board',
        userId: 'test-user'
      };
      
      const qualityScore = aiCardExecutionService.assessContextQuality(context);
      
      expect(typeof qualityScore).toBe('number');
      expect(qualityScore).toBeGreaterThan(0);
      expect(qualityScore).toBeLessThanOrEqual(100);
      expect(qualityScore).toBe(30); // 基础信息完整性: 30分
    });

    test('应该根据节点分析提高质量分数', () => {
      const contextWithAnalysis = {
        cardId: 'ai-card-1',
        boardId: 'test-board',
        userId: 'test-user',
        nodeAnalysis: {
          pathAnalysis: { maxDepth: 2 },
          semanticAnalysis: { avgSimilarity: 0.6 }
        }
      };
      
      const qualityScore = aiCardExecutionService.assessContextQuality(contextWithAnalysis);
      
      expect(qualityScore).toBe(55); // 基础30 + 节点分析25 = 55
    });

    test('应该根据记忆系统提高质量分数', () => {
      const contextWithMemory = {
        cardId: 'ai-card-1',
        boardId: 'test-board',
        userId: 'test-user',
        relatedMemory: [
          { similarity: 0.9, text: 'high quality memory' },
          { similarity: 0.8, text: 'another memory' },
          { similarity: 0.7, text: 'third memory' }
        ]
      };
      
      const qualityScore = aiCardExecutionService.assessContextQuality(contextWithMemory);
      
      expect(qualityScore).toBe(55); // 基础30 + 记忆系统25 = 55
    });

    test('应该根据上下文丰富度调整分数', () => {
      const richContext = {
        cardId: 'ai-card-1',
        boardId: 'test-board',
        userId: 'test-user',
        scenario: 'specialized',
        memoryEnhanced: true,
        nodeAnalysis: {
          pathAnalysis: { maxDepth: 3 },
          semanticAnalysis: { avgSimilarity: 0.7 }
        },
        relatedMemory: [
          { similarity: 0.9, text: 'high quality memory' },
          { similarity: 0.8, text: 'another memory' },
          { similarity: 0.7, text: 'third memory' }
        ]
      };
      
      // 模拟上下文长度在合理范围内
      const contextString = JSON.stringify(richContext);
      if (contextString.length > 500 && contextString.length < 4000) {
        richContext._contextLength = contextString.length;
      }
      
      const qualityScore = aiCardExecutionService.assessContextQuality(richContext);
      
      expect(qualityScore).toBeGreaterThan(70); // 应该是高质量上下文
    });
  });

  describe('上下文字符串构建', () => {
    test('应该构建基础上下文字符串', () => {
      const context = {
        nodeAnalysis: {
          contextSummary: '当前AI功能分析节点；来源于: 项目规划；连接到: 技术调研；同级节点: 1个',
          relationships: {
            hasParents: true,
            hasChildren: true,
            hasSiblings: true
          },
          relatedNodes: {
            parents: [{ title: '项目规划' }],
            children: [{ title: '技术调研' }],
            siblings: [{ title: '竞品分析' }]
          }
        },
        scenario: 'product-planning'
      };
      
      const contextString = aiCardExecutionService.buildContextString(context);
      
      expect(typeof contextString).toBe('string');
      expect(contextString.length).toBeGreaterThan(0);
      expect(contextString).toContain('节点位置');
      expect(contextString).toContain('上级节点');
      expect(contextString).toContain('下级节点');
      expect(contextString).toContain('同级节点');
      expect(contextString).toContain('场景: product-planning');
    });

    test('应该包含路径分析信息', () => {
      const context = {
        nodeAnalysis: {
          contextSummary: '测试节点',
          pathAnalysis: {
            maxDepth: 3,
            rootNodes: [{ title: '根节点' }]
          },
          relationships: { hasParents: false, hasChildren: false, hasSiblings: false },
          relatedNodes: { parents: [], children: [], siblings: [] }
        }
      };
      
      const contextString = aiCardExecutionService.buildContextString(context);
      
      expect(contextString).toContain('节点深度: 3层');
      expect(contextString).toContain('根节点: 根节点');
    });

    test('应该包含语义分析信息', () => {
      const context = {
        nodeAnalysis: {
          contextSummary: '测试节点',
          semanticAnalysis: {
            semanticConnections: [
              { title: '相关节点1', similarity: 0.8 },
              { title: '相关节点2', similarity: 0.6 },
              { title: '相关节点3', similarity: 0.4 }
            ]
          },
          relationships: { hasParents: false, hasChildren: false, hasSiblings: false },
          relatedNodes: { parents: [], children: [], siblings: [] }
        }
      };
      
      const contextString = aiCardExecutionService.buildContextString(context);
      
      expect(contextString).toContain('语义相关');
      expect(contextString).toContain('相关节点1(相似度:80%)');
      expect(contextString).toContain('相关节点2(相似度:60%)');
    });

    test('应该包含记忆信息', () => {
      const context = {
        relatedMemory: [
          { text: '这是第一个相关记忆内容', similarity: 0.9, searchType: 'content' },
          { text: '这是第二个相关记忆内容', similarity: 0.7, searchType: 'relationship' }
        ]
      };
      
      const contextString = aiCardExecutionService.buildContextString(context);
      
      expect(contextString).toContain('相关历史');
      expect(contextString).toContain('关联记忆');
    });

    test('应该包含质量分数信息', () => {
      const context = {
        qualityScore: 85
      };
      
      const contextString = aiCardExecutionService.buildContextString(context);
      
      expect(contextString).toContain('上下文质量: 高(85分)');
    });
  });

  describe('完整提示词构建', () => {
    test('应该构建基础提示词', () => {
      const fullPrompt = aiCardExecutionService.buildFullPrompt(
        '请分析AI功能的市场前景',
        '节点位置: 当前AI功能分析节点',
        'general'
      );
      
      expect(typeof fullPrompt).toBe('string');
      expect(fullPrompt).toContain('用户请求');
      expect(fullPrompt).toContain('请分析AI功能的市场前景');
      expect(fullPrompt).toContain('上下文信息');
      expect(fullPrompt).toContain('节点位置');
    });

    test('应该包含场景设定', () => {
      const fullPrompt = aiCardExecutionService.buildFullPrompt(
        '制定计划',
        '测试上下文',
        'product-planning'
      );
      
      expect(fullPrompt).toContain('场景设定: product-planning');
    });

    test('应该包含节点特征分析', () => {
      const nodeAnalysis = {
        relationships: {
          isRootNode: true,
          isLeafNode: false,
          hasChildren: true
        },
        pathAnalysis: {
          maxDepth: 1
        }
      };
      
      const fullPrompt = aiCardExecutionService.buildFullPrompt(
        '制定详细计划',
        '测试上下文',
        'product-planning',
        nodeAnalysis
      );
      
      expect(fullPrompt).toContain('节点特征');
      expect(fullPrompt).toContain('起始节点');
    });

    test('应该提供智能处理指导', () => {
      const contextString = '上级节点: 项目规划\n同级节点: 竞品分析\n相关历史: 之前的讨论内容';
      const nodeAnalysis = {
        relationships: {
          hasChildren: true
        }
      };
      
      const fullPrompt = aiCardExecutionService.buildFullPrompt(
        '优化功能设计',
        contextString,
        'product-planning',
        nodeAnalysis
      );
      
      expect(fullPrompt).toContain('处理指导');
      expect(fullPrompt).toContain('参考相关历史信息');
      expect(fullPrompt).toContain('考虑上级节点的逻辑关系');
      expect(fullPrompt).toContain('注意与同级节点的差异化');
      expect(fullPrompt).toContain('考虑这个内容可能需要进一步展开');
    });

    test('应该处理空上下文', () => {
      const fullPrompt = aiCardExecutionService.buildFullPrompt(
        '简单请求',
        '',
        'general'
      );
      
      expect(fullPrompt).toContain('用户请求');
      expect(fullPrompt).toContain('简单请求');
      expect(fullPrompt).toContain('请基于以上上下文信息回答用户请求');
    });
  });

  describe('错误处理', () => {
    test('应该处理不存在的卡片ID', () => {
      const analysis = aiCardExecutionService.analyzeNodeRelationships('non-existent', mockBoardData);
      
      expect(analysis).toBeNull();
    });

    test('应该处理空的画板数据', () => {
      const emptyBoardData = { cards: [], connections: [] };
      const analysis = aiCardExecutionService.analyzeNodeRelationships('any-id', emptyBoardData);
      
      expect(analysis).toBeNull();
    });

    test('应该处理缺少连接的画板数据', () => {
      const boardDataWithoutConnections = {
        cards: mockBoardData.cards,
        connections: []
      };
      
      const analysis = aiCardExecutionService.analyzeNodeRelationships('ai-card-1', boardDataWithoutConnections);
      
      expect(analysis).toBeDefined();
      expect(analysis.relationships.hasParents).toBe(false);
      expect(analysis.relationships.hasChildren).toBe(false);
      expect(analysis.relationships.hasSiblings).toBe(false);
    });
  });
});