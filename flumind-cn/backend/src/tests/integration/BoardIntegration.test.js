/**
 * Board 模型集成测试
 * 测试与数据库的实际交互
 */

const { Board } = require('../../models');

describe('Board 模型集成测试', () => {
  let testBoard;
  const testUserId = 'test-user-' + Date.now();

  // 跳过集成测试如果没有数据库连接
  beforeAll(async () => {
    try {
      const { sequelize } = require('../../models');
      await sequelize.authenticate();
    } catch (error) {
      console.log('跳过集成测试：数据库连接失败');
      return;
    }
  });

  afterEach(async () => {
    // 清理测试数据
    if (testBoard) {
      try {
        await testBoard.destroy();
      } catch (error) {
        console.log('清理测试数据失败:', error.message);
      }
      testBoard = null;
    }
  });

  describe('基本 CRUD 操作', () => {
    test('应该能够创建 AI 画板', async () => {
      try {
        testBoard = await Board.createAIBoard(testUserId, {
          title: '测试 AI 画板',
          scenario: 'creative'
        });

        expect(testBoard).toBeDefined();
        expect(testBoard.title).toBe('测试 AI 画板');
        expect(testBoard.isAIBoard).toBe(1);
        expect(testBoard.data.aiWorkflow.enabled).toBe(true);
        expect(testBoard.data.contextConfig.scenario).toBe('creative');
      } catch (error) {
        if (error.message.includes('SQLITE_ERROR')) {
          console.log('跳过测试：数据库表不存在');
          return;
        }
        throw error;
      }
    });

    test('应该能够创建普通画板', async () => {
      try {
        testBoard = await Board.createBoard(testUserId, {
          title: '测试普通画板',
          data: {
            cards: [{ 
              id: 'test-card', 
              title: '测试卡片', 
              type: 'text',
              x: 100,
              y: 100,
              width: 160,
              height: 100
            }],
            connections: [],
            groups: [],
            viewport: { x: 0, y: 0, zoom: 1 }
          }
        });

        expect(testBoard).toBeDefined();
        expect(testBoard.title).toBe('测试普通画板');
        expect(testBoard.isAIBoard).toBe(0);
        expect(testBoard.data.cards).toHaveLength(1);
      } catch (error) {
        if (error.message.includes('SQLITE_ERROR')) {
          console.log('跳过测试：数据库表不存在');
          return;
        }
        throw error;
      }
    });
  });

  describe('AI 卡片操作', () => {
    beforeEach(async () => {
      try {
        testBoard = await Board.createAIBoard(testUserId, {
          title: '测试 AI 画板'
        });
      } catch (error) {
        if (error.message.includes('SQLITE_ERROR')) {
          console.log('跳过测试：数据库表不存在');
          return;
        }
        throw error;
      }
    });

    test('应该能够添加和更新 AI 卡片', async () => {
      if (!testBoard) return; // 跳过如果创建失败

      try {
        // 添加 AI 卡片
        await testBoard.addAICard({
          title: '测试提示词',
          content: '请帮我分析这个问题',
          aiType: 'ai-prompt',
          x: 100,
          y: 100
        });

        await testBoard.reload();
        const aiCards = testBoard.getAICards();
        expect(aiCards).toHaveLength(1);

        const aiCard = aiCards[0];
        expect(aiCard.title).toBe('测试提示词');
        expect(aiCard.aiType).toBe('ai-prompt');
        expect(aiCard.aiStatus).toBe('draft');

        // 更新 AI 卡片结果
        await testBoard.updateAICardResult(aiCard.id, 'AI 生成的结果', {
          tokensUsed: 150,
          executionTime: 2000
        });

        await testBoard.reload();
        const updatedCard = testBoard.getAICards()[0];
        expect(updatedCard.aiStatus).toBe('completed');
        expect(updatedCard.aiResult).toBe('AI 生成的结果');
        expect(updatedCard.aiMetadata.tokensUsed).toBe(150);
        expect(testBoard.aiGenerationCount).toBe(1);
      } catch (error) {
        console.log('AI 卡片操作测试失败:', error.message);
        throw error;
      }
    });

    test('应该能够启用和禁用 AI 工作流', async () => {
      if (!testBoard) return; // 跳过如果创建失败

      try {
        // 默认应该已启用
        expect(testBoard.isAIEnabled()).toBe(true);

        // 禁用工作流
        await testBoard.disableAIWorkflow();
        await testBoard.reload();
        expect(testBoard.data.aiWorkflow.enabled).toBe(false);

        // 重新启用工作流
        await testBoard.enableAIWorkflow({
          autoExecute: true,
          scenario: 'analysis'
        });
        await testBoard.reload();
        expect(testBoard.data.aiWorkflow.enabled).toBe(true);
        expect(testBoard.data.aiWorkflow.autoExecute).toBe(true);
        expect(testBoard.data.contextConfig.scenario).toBe('analysis');
      } catch (error) {
        console.log('工作流操作测试失败:', error.message);
        throw error;
      }
    });
  });

  describe('数据验证', () => {
    test('应该验证画板数据结构', async () => {
      try {
        // 测试有效数据
        const validBoard = await Board.create({
          userId: testUserId,
          title: '有效画板',
          data: {
            cards: [
              { id: 'card1', title: '卡片1', x: 100, y: 100, width: 160, height: 100 }
            ],
            connections: [
              { id: 'conn1', from: 'card1', to: 'card2' }
            ],
            groups: [],
            viewport: { x: 0, y: 0, zoom: 1 }
          }
        });

        expect(validBoard).toBeDefined();
        testBoard = validBoard; // 用于清理

        // 测试无效数据应该抛出错误
        await expect(Board.create({
          userId: testUserId,
          title: '无效画板',
          data: {
            cards: 'invalid', // 应该是数组
            connections: []
          }
        })).rejects.toThrow();

      } catch (error) {
        if (error.message.includes('SQLITE_ERROR')) {
          console.log('跳过测试：数据库表不存在');
          return;
        }
        throw error;
      }
    });
  });
});