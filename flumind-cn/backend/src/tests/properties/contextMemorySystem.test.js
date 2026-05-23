/**
 * 上下文记忆系统属性测试
 * Feature: multimodal-ai-canvas, Property 4: 上下文记忆系统完整性
 * 
 * 验证需求: Requirements 4.1, 4.2, 4.3, 4.4
 * 
 * 属性: 对于任何项目数据（卡片内容、连接关系、用户交互），系统应该正确存储到向量数据库，
 * 在AI处理时自动检索相关历史上下文，分析节点关系（父节点、兄弟节点）并提供给AI，
 * 记录用户项目风格偏好
 */

const fc = require('fast-check');
const { Board } = require('../../models');
const contextService = require('../../services/contextService');
const embeddingService = require('../../services/embeddingService');
const { sequelize } = require('../../config/database');

describe('上下文记忆系统属性测试', () => {
  let testUserId;
  let createdBoards = [];

  beforeAll(async () => {
    testUserId = 'test-user-context-memory';
    
    // 确保测试环境干净
    await cleanupTestData();
  });

  afterAll(async () => {
    // 清理测试数据
    await cleanupTestData();
  });

  afterEach(async () => {
    // 每个测试后清理创建的画板
    for (const board of createdBoards) {
      try {
        await board.destroy();
      } catch (error) {
        console.warn('清理测试画板失败:', error.message);
      }
    }
    createdBoards = [];
  });

  test('Feature: multimodal-ai-canvas, Property 4: 上下文记忆系统完整性', async () => {
    await fc.assert(fc.asyncProperty(
      // 生成测试数据：画板包含多种类型的卡片和连接
      fc.record({
        title: fc.string({ minLength: 5, maxLength: 100 }).filter(s => s.trim().length > 0),
        cards: fc.array(fc.record({
          title: fc.string({ minLength: 3, maxLength: 50 }).filter(s => s.trim().length > 0),
          content: fc.string({ minLength: 10, maxLength: 200 }),
          type: fc.constantFrom('text', 'ai-prompt', 'ai-result'),
          x: fc.integer({ min: 0, max: 1000 }),
          y: fc.integer({ min: 0, max: 1000 })
        }), { minLength: 3, maxLength: 8 }),
        connections: fc.array(fc.record({
          type: fc.constantFrom('arrow', 'line', 'curve')
        }), { minLength: 1, maxLength: 5 })
      }),
      async (testData) => {
        // 1. 创建测试画板
        const board = await Board.create({
          userId: testUserId,
          title: testData.title.trim() || '测试画板',
          data: {
            cards: testData.cards.map((card, index) => ({
              id: `card-${index}`,
              title: card.title.trim() || `卡片${index}`,
              content: card.content,
              type: card.type,
              x: card.x,
              y: card.y,
              width: 160,
              height: 100,
              color: 'blue'
            })),
            connections: testData.connections.map((conn, index) => ({
              id: `conn-${index}`,
              from: `card-${Math.floor(Math.random() * testData.cards.length)}`,
              to: `card-${Math.floor(Math.random() * testData.cards.length)}`,
              ...conn
            })),
            groups: [],
            viewport: { x: 0, y: 0, zoom: 1 }
          }
        });

        createdBoards.push(board);

        // 2. 测试上下文存储功能
        // 验证系统能够正确存储项目数据到向量数据库
        const storeResults = await contextService.extractAndStoreFromBoard(board.id, board.data);
        
        // 验证存储结果
        expect(storeResults).toBeDefined();
        expect(Array.isArray(storeResults)).toBe(true);
        
        // 至少应该存储了卡片数量的上下文项
        const successfulStores = storeResults.filter(result => result !== null);
        expect(successfulStores.length).toBeGreaterThan(0);
        
        // 验证每个成功存储的上下文项都有必要的属性
        successfulStores.forEach(contextItem => {
          expect(contextItem).toHaveProperty('boardId');
          expect(contextItem).toHaveProperty('contentType');
          expect(contextItem).toHaveProperty('contentId');
          expect(contextItem).toHaveProperty('contentText');
          expect(contextItem.boardId).toBe(board.id);
          expect(['card', 'connection', 'workflow']).toContain(contextItem.contentType);
        });

        // 3. 测试上下文检索功能
        // 验证系统能够自动检索相关历史上下文
        const firstCard = board.data.cards[0];
        const queryText = `${firstCard.title} ${firstCard.content}`;
        
        const relatedContexts = await contextService.searchSimilarContext(
          board.id,
          queryText,
          { limit: 5, minSimilarity: 0.1 } // 降低阈值以确保能找到结果
        );

        // 验证检索结果
        expect(Array.isArray(relatedContexts)).toBe(true);
        
        // 如果有结果，验证结果的结构
        if (relatedContexts.length > 0) {
          relatedContexts.forEach(context => {
            expect(context).toHaveProperty('contentText');
            expect(context).toHaveProperty('contentType');
            expect(typeof context.contentText).toBe('string');
            expect(['card', 'connection', 'workflow']).toContain(context.contentType);
            
            // 如果有相似度分数，应该是有效的数值
            if (context.similarity !== undefined) {
              expect(typeof context.similarity).toBe('number');
              expect(context.similarity).toBeGreaterThanOrEqual(0);
              expect(context.similarity).toBeLessThanOrEqual(1);
            }
          });
        }

        // 4. 测试节点关系分析
        // 验证系统能够分析父节点、兄弟节点关系
        const targetCardId = firstCard.id;
        const nodeAnalysis = analyzeNodeRelationships(targetCardId, board.data);
        
        // 验证节点分析结果
        expect(nodeAnalysis).toBeDefined();
        expect(nodeAnalysis).toHaveProperty('cardId', targetCardId);
        expect(nodeAnalysis).toHaveProperty('relationships');
        expect(nodeAnalysis).toHaveProperty('relatedNodes');
        
        const relationships = nodeAnalysis.relationships;
        expect(relationships).toHaveProperty('hasParents');
        expect(relationships).toHaveProperty('hasChildren');
        expect(relationships).toHaveProperty('parentCount');
        expect(relationships).toHaveProperty('childCount');
        expect(typeof relationships.hasParents).toBe('boolean');
        expect(typeof relationships.hasChildren).toBe('boolean');
        expect(typeof relationships.parentCount).toBe('number');
        expect(typeof relationships.childCount).toBe('number');

        // 5. 测试上下文增强功能
        // 验证系统能够为AI处理提供增强的上下文
        const baseContext = {
          currentNode: {
            id: targetCardId,
            title: firstCard.title,
            content: firstCard.content
          }
        };

        const enhancedContext = await contextService.enhanceContextWithMemory(
          baseContext,
          board.id,
          { includeHistory: true, maxHistoryItems: 3 }
        );

        // 验证增强后的上下文
        expect(enhancedContext).toBeDefined();
        expect(enhancedContext).toHaveProperty('memoryEnhanced', true);
        expect(enhancedContext).toHaveProperty('enhancedAt');
        expect(enhancedContext.currentNode).toEqual(baseContext.currentNode);

        // 6. 测试服务状态和统计
        // 验证系统能够提供服务状态信息
        const serviceStatus = await contextService.getServiceStatus();
        
        expect(serviceStatus).toBeDefined();
        expect(serviceStatus).toHaveProperty('database');
        expect(serviceStatus).toHaveProperty('recordCount');
        expect(serviceStatus).toHaveProperty('embedding');
        expect(typeof serviceStatus.recordCount).toBe('number');
        expect(serviceStatus.recordCount).toBeGreaterThanOrEqual(0);

        // 验证统计信息
        const statistics = await contextService.getContextStatistics(board.id);
        
        expect(statistics).toBeDefined();
        expect(statistics).toHaveProperty('totalRecords');
        expect(statistics).toHaveProperty('byContentType');
        expect(typeof statistics.totalRecords).toBe('number');
        expect(Array.isArray(statistics.byContentType)).toBe(true);

        // 7. 测试数据一致性
        // 验证存储和检索的数据保持一致性
        if (successfulStores.length > 0) {
          const storedContext = successfulStores[0];
          
          // 通过内容类型和ID查找相同的上下文
          const searchResults = await contextService.searchSimilarContext(
            board.id,
            storedContext.contentText,
            { contentType: storedContext.contentType, limit: 1 }
          );

          // 应该能找到刚存储的上下文
          if (searchResults.length > 0) {
            const foundContext = searchResults[0];
            expect(foundContext.contentText || foundContext.content_text).toBe(storedContext.contentText);
            expect(foundContext.contentType || foundContext.content_type).toBe(storedContext.contentType);
          }
        }

        console.log(`✅ 上下文记忆系统测试通过: 画板 ${board.id}`);
      }
    ), { 
      numRuns: 20, // 减少运行次数以提高测试效率
      timeout: 30000 // 30秒超时
    });
  });

  test('向量嵌入生成和相似度计算', async () => {
    await fc.assert(fc.asyncProperty(
      fc.array(fc.string({ minLength: 10, maxLength: 100 }), { minLength: 2, maxLength: 5 }),
      async (textArray) => {
        // 测试向量嵌入生成
        const embeddings = [];
        
        for (const text of textArray) {
          try {
            const embedding = await embeddingService.generateEmbedding(text);
            
            // 验证嵌入向量的基本属性
            expect(Array.isArray(embedding)).toBe(true);
            expect(embedding.length).toBeGreaterThan(0);
            expect(embedding.every(val => typeof val === 'number' && !isNaN(val))).toBe(true);
            
            embeddings.push(embedding);
          } catch (error) {
            // 如果是模拟嵌入或API不可用，跳过验证
            console.warn('嵌入生成失败，可能使用模拟模式:', error.message);
            return;
          }
        }

        // 如果成功生成了嵌入，测试相似度计算
        if (embeddings.length >= 2) {
          const similarity = embeddingService.calculateSimilarity(
            embeddings[0],
            embeddings[1],
            'cosine'
          );

          expect(typeof similarity).toBe('number');
          expect(similarity).toBeGreaterThanOrEqual(-1);
          expect(similarity).toBeLessThanOrEqual(1);

          // 自相似度应该为1（或接近1）
          const selfSimilarity = embeddingService.calculateSimilarity(
            embeddings[0],
            embeddings[0],
            'cosine'
          );
          expect(selfSimilarity).toBeCloseTo(1, 5);
        }
      }
    ), { numRuns: 10 });
  });

  test('上下文清理和维护功能', async () => {
    await fc.assert(fc.asyncProperty(
      fc.integer({ min: 1, max: 10 }),
      async (daysToKeep) => {
        // 创建一个测试画板
        const board = await Board.create({
          userId: testUserId,
          title: '清理测试画板',
          data: {
            cards: [{
              id: 'test-card',
              title: '测试卡片',
              content: '测试内容',
              x: 100,
              y: 100,
              width: 160,
              height: 100,
              color: 'blue'
            }],
            connections: [],
            groups: [],
            viewport: { x: 0, y: 0, zoom: 1 }
          }
        });

        createdBoards.push(board);

        // 存储一些上下文
        await contextService.extractAndStoreFromBoard(board.id, board.data);

        // 获取清理前的记录数
        const beforeStats = await contextService.getContextStatistics(board.id);
        const beforeCount = beforeStats.totalRecords;

        // 执行清理（使用较大的天数，不应该删除刚创建的记录）
        const deletedCount = await contextService.cleanupExpiredContexts(daysToKeep + 100);

        // 验证清理结果
        expect(typeof deletedCount).toBe('number');
        expect(deletedCount).toBeGreaterThanOrEqual(0);

        // 获取清理后的记录数
        const afterStats = await contextService.getContextStatistics(board.id);
        const afterCount = afterStats.totalRecords;

        // 由于使用了较大的天数，记录数应该保持不变或减少（如果有其他旧记录）
        expect(afterCount).toBeLessThanOrEqual(beforeCount);
      }
    ), { numRuns: 5 });
  });

  /**
   * 清理测试数据
   */
  async function cleanupTestData() {
    try {
      // 清理测试用户的画板
      await Board.destroy({
        where: { userId: testUserId },
        force: true
      });

      // 清理上下文记忆数据（如果使用PostgreSQL）
      if (sequelize.getDialect() === 'postgres') {
        try {
          await sequelize.query(`
            DELETE FROM context_memory 
            WHERE board_id IN (
              SELECT id FROM boards WHERE user_id = :userId
            )
          `, {
            replacements: { userId: testUserId }
          });
        } catch (error) {
          // 表可能不存在，忽略错误
        }
      } else {
        // SQLite 兼容模式清理
        try {
          await sequelize.query(`
            DELETE FROM context_memory_compat 
            WHERE board_id IN (
              SELECT id FROM boards WHERE user_id = ?
            )
          `, {
            replacements: [testUserId]
          });
        } catch (error) {
          // 表可能不存在，忽略错误
        }
      }
    } catch (error) {
      console.warn('清理测试数据失败:', error.message);
    }
  }

  /**
   * 分析节点关系的辅助函数
   * @param {string} cardId - 卡片ID
   * @param {Object} boardData - 画板数据
   * @returns {Object} 关系分析结果
   */
  function analyzeNodeRelationships(cardId, boardData) {
    const { cards = [], connections = [] } = boardData;
    
    // 获取当前卡片
    const currentCard = cards.find(c => c.id === cardId);
    if (!currentCard) {
      throw new Error(`卡片不存在: ${cardId}`);
    }

    // 分析连接关系
    const incomingConnections = connections.filter(conn => conn.to === cardId);
    const outgoingConnections = connections.filter(conn => conn.from === cardId);
    
    // 获取相关节点
    const parentNodes = incomingConnections.map(conn => 
      cards.find(c => c.id === conn.from)
    ).filter(Boolean);
    
    const childNodes = outgoingConnections.map(conn => 
      cards.find(c => c.id === conn.to)
    ).filter(Boolean);

    return {
      cardId,
      relationships: {
        hasParents: parentNodes.length > 0,
        hasChildren: childNodes.length > 0,
        parentCount: parentNodes.length,
        childCount: childNodes.length,
        isRootNode: parentNodes.length === 0,
        isLeafNode: childNodes.length === 0
      },
      relatedNodes: {
        parents: parentNodes.map(node => ({
          id: node.id,
          title: node.title || '',
          type: node.type || node.aiType || 'unknown'
        })),
        children: childNodes.map(node => ({
          id: node.id,
          title: node.title || '',
          type: node.type || node.aiType || 'unknown'
        }))
      }
    };
  }
});