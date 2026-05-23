/**
 * Board 模型测试
 * 测试 AI 卡片功能扩展
 */

const { Board } = require('../../models');
const { sequelize } = require('../../models');

describe('Board 模型 AI 功能测试', () => {
  let testBoard;
  const testUserId = 'test-user-id';

  beforeAll(async () => {
    // 确保数据库连接
    await sequelize.authenticate();
  });

  beforeEach(async () => {
    // 创建测试画板
    testBoard = await Board.create({
      userId: testUserId,
      title: '测试 AI 画板',
      data: {
        cards: [],
        connections: [],
        groups: [],
        viewport: { x: 0, y: 0, zoom: 1 }
      }
    });
  });

  afterEach(async () => {
    // 清理测试数据
    if (testBoard) {
      await testBoard.destroy();
    }
  });

  describe('AI 卡片管理', () => {
    test('应该能够添加 AI 提示词卡片', async () => {
      const aiCardData = {
        title: '测试提示词',
        content: '请帮我分析这个问题',
        x: 100,
        y: 100,
        aiType: 'ai-prompt'
      };

      await testBoard.addAICard(aiCardData);
      await testBoard.reload();

      const aiCards = testBoard.getAICards();
      expect(aiCards).toHaveLength(1);
      
      const aiCard = aiCards[0];
      expect(aiCard.title).toBe('测试提示词');
      expect(aiCard.aiType).toBe('ai-prompt');
      expect(aiCard.aiStatus).toBe('draft');
      expect(aiCard.aiConfig).toBeDefined();
      expect(aiCard.aiMetadata).toBeDefined();
    });

    test('应该能够添加不同类型的 AI 卡片', async () => {
      // 添加提示词卡片
      await testBoard.addAICard({
        title: '提示词卡片',
        aiType: 'ai-prompt'
      });

      // 添加结果卡片
      await testBoard.addAICard({
        title: '结果卡片',
        aiType: 'ai-result'
      });

      // 添加工作流卡片
      await testBoard.addAICard({
        title: '工作流卡片',
        aiType: 'ai-workflow'
      });

      await testBoard.reload();

      const promptCards = testBoard.getAICardsByType('ai-prompt');
      const resultCards = testBoard.getAICardsByType('ai-result');
      const workflowCards = testBoard.getAICardsByType('ai-workflow');

      expect(promptCards).toHaveLength(1);
      expect(resultCards).toHaveLength(1);
      expect(workflowCards).toHaveLength(1);

      // 结果卡片应该是只读的
      expect(resultCards[0].readonly).toBe(true);
    });

    test('应该能够复制 AI 卡片', async () => {
      // 添加原始卡片
      await testBoard.addAICard({
        title: '原始卡片',
        content: '原始内容',
        x: 100,
        y: 100,
        aiType: 'ai-prompt'
      });

      await testBoard.reload();
      const originalCard = testBoard.getAICards()[0];

      // 复制卡片
      await testBoard.copyAICard(originalCard.id);
      await testBoard.reload();

      const aiCards = testBoard.getAICards();
      expect(aiCards).toHaveLength(2);

      const copiedCard = aiCards.find(c => c.title.includes('副本'));
      expect(copiedCard).toBeDefined();
      expect(copiedCard.content).toBe('原始内容');
      expect(copiedCard.x).toBe(120); // 偏移 20
      expect(copiedCard.y).toBe(120); // 偏移 20
      expect(copiedCard.aiStatus).toBe('draft'); // 重置状态
    });

    test('应该能够更新 AI 卡片结果', async () => {
      // 添加提示词卡片
      await testBoard.addAICard({
        title: '测试提示词',
        content: '测试内容',
        aiType: 'ai-prompt'
      });

      await testBoard.reload();
      const aiCard = testBoard.getAICards()[0];

      // 更新结果
      const result = 'AI 生成的结果';
      const metadata = {
        tokensUsed: 150,
        executionTime: 2000
      };

      await testBoard.updateAICardResult(aiCard.id, result, metadata);
      await testBoard.reload();

      const updatedCard = testBoard.getAICards()[0];
      expect(updatedCard.aiStatus).toBe('completed');
      expect(updatedCard.aiResult).toBe(result);
      expect(updatedCard.aiMetadata.tokensUsed).toBe(150);
      expect(updatedCard.aiMetadata.executionTime).toBe(2000);
      expect(updatedCard.aiMetadata.executedAt).toBeDefined();
    });
  });

  describe('传统卡片管理', () => {
    test('应该能够添加文字卡片', async () => {
      const cardData = {
        title: '文字卡片',
        content: '这是文字内容',
        type: 'text',
        x: 50,
        y: 50
      };

      await testBoard.addCard(cardData);
      await testBoard.reload();

      const textCards = testBoard.getTextCards();
      expect(textCards).toHaveLength(1);
      
      const textCard = textCards[0];
      expect(textCard.type).toBe('text');
      expect(textCard.title).toBe('文字卡片');
      expect(textCard.content).toBe('这是文字内容');
    });

    test('应该能够添加图片卡片', async () => {
      const cardData = {
        title: '图片卡片',
        type: 'image',
        image: 'https://example.com/image.jpg',
        imageAlt: '示例图片',
        x: 200,
        y: 200
      };

      await testBoard.addCard(cardData);
      await testBoard.reload();

      const imageCards = testBoard.getImageCards();
      expect(imageCards).toHaveLength(1);
      
      const imageCard = imageCards[0];
      expect(imageCard.type).toBe('image');
      expect(imageCard.image).toBe('https://example.com/image.jpg');
      expect(imageCard.imageAlt).toBe('示例图片');
    });
  });

  describe('连接管理', () => {
    test('应该能够添加连接', async () => {
      // 添加两个卡片
      await testBoard.addCard({ title: '卡片1', type: 'text' });
      await testBoard.addCard({ title: '卡片2', type: 'text' });
      await testBoard.reload();

      const cards = testBoard.data.cards;
      const card1 = cards[0];
      const card2 = cards[1];

      // 添加连接
      await testBoard.addConnection({
        from: card1.id,
        to: card2.id,
        type: 'arrow'
      });

      await testBoard.reload();
      const connections = testBoard.data.connections;
      expect(connections).toHaveLength(1);
      
      const connection = connections[0];
      expect(connection.from).toBe(card1.id);
      expect(connection.to).toBe(card2.id);
      expect(connection.type).toBe('arrow');
    });

    test('应该检测循环依赖', async () => {
      // 添加三个卡片
      await testBoard.addCard({ title: '卡片1', type: 'text' });
      await testBoard.addCard({ title: '卡片2', type: 'text' });
      await testBoard.addCard({ title: '卡片3', type: 'text' });
      await testBoard.reload();

      const cards = testBoard.data.cards;
      const [card1, card2, card3] = cards;

      // 添加连接形成循环：1 -> 2 -> 3 -> 1
      await testBoard.addConnection({ from: card1.id, to: card2.id });
      await testBoard.addConnection({ from: card2.id, to: card3.id });

      // 尝试添加会形成循环的连接
      await expect(
        testBoard.addConnection({ from: card3.id, to: card1.id })
      ).rejects.toThrow('创建连接会导致循环依赖');
    });
  });

  describe('工作流功能', () => {
    test('应该能够启用 AI 工作流', async () => {
      await testBoard.enableAIWorkflow({
        autoExecute: true,
        scenario: 'creative'
      });

      await testBoard.reload();
      
      expect(testBoard.isAIEnabled()).toBe(true);
      expect(testBoard.data.aiWorkflow.enabled).toBe(true);
      expect(testBoard.data.aiWorkflow.autoExecute).toBe(true);
      expect(testBoard.data.contextConfig.scenario).toBe('creative');
    });

    test('应该能够获取工作流执行顺序', async () => {
      // 启用 AI 工作流
      await testBoard.enableAIWorkflow();

      // 添加 AI 卡片
      await testBoard.addAICard({ title: '卡片1', aiType: 'ai-prompt' });
      await testBoard.addAICard({ title: '卡片2', aiType: 'ai-prompt' });
      await testBoard.addAICard({ title: '卡片3', aiType: 'ai-prompt' });
      await testBoard.reload();

      const aiCards = testBoard.getAICards();
      const [card1, card2, card3] = aiCards;

      // 添加连接：1 -> 2 -> 3
      await testBoard.addConnection({ from: card1.id, to: card2.id });
      await testBoard.addConnection({ from: card2.id, to: card3.id });
      await testBoard.reload();

      // 获取执行顺序
      const executionOrder = testBoard.getWorkflowExecutionOrder();
      expect(executionOrder).toEqual([card1.id, card2.id, card3.id]);
    });

    test('应该能够获取工作流统计信息', async () => {
      // 添加不同类型的卡片
      await testBoard.addAICard({ title: '提示词1', aiType: 'ai-prompt' });
      await testBoard.addAICard({ title: '提示词2', aiType: 'ai-prompt' });
      await testBoard.addAICard({ title: '结果1', aiType: 'ai-result' });
      await testBoard.addCard({ title: '文字卡片', type: 'text' });

      await testBoard.reload();
      const stats = testBoard.getWorkflowStats();

      expect(stats.totalAICards).toBe(3);
      expect(stats.promptCards).toBe(2);
      expect(stats.resultCards).toBe(1);
      expect(stats.workflowCards).toBe(0);
      expect(stats.status.draft).toBe(2); // 提示词卡片默认为 draft
      expect(stats.status.pending).toBe(1); // 结果卡片默认为 pending
    });
  });

  describe('数据验证', () => {
    test('应该验证无效的 AI 卡片类型', async () => {
      await expect(
        testBoard.addAICard({
          title: '无效卡片',
          aiType: 'invalid-type'
        })
      ).rejects.toThrow('无效的 AI 卡片类型');
    });

    test('应该验证卡片执行条件', async () => {
      // 添加空内容的提示词卡片
      await testBoard.addAICard({
        title: '空提示词',
        content: '',
        aiType: 'ai-prompt'
      });

      await testBoard.reload();
      const aiCard = testBoard.getAICards()[0];

      const canExecute = testBoard.canExecuteAICard(aiCard.id);
      expect(canExecute.canExecute).toBe(false);
      expect(canExecute.reason).toContain('提示词内容不能为空');
    });
  });
});