/**
 * Board 模型单元测试（不依赖数据库）
 * 测试 AI 卡片功能的逻辑部分
 */

describe('Board 模型 AI 功能单元测试', () => {
  // 模拟 Board 实例
  let mockBoard;

  beforeEach(() => {
    mockBoard = {
      data: {
        cards: [],
        connections: [],
        groups: [],
        viewport: { x: 0, y: 0, zoom: 1 }
      },
      isAIBoard: 0,
      aiGenerationCount: 0,
      // 模拟 updateData 方法
      updateData: jest.fn(async function(newData) {
        this.data = { ...this.data, ...newData };
        return this;
      }),
      // 模拟 save 方法
      save: jest.fn(async function() {
        return this;
      })
    };

    // 绑定 Board 原型方法到模拟对象
    const BoardPrototype = require('../../models/Board.js')({
      define: () => ({ prototype: {} })
    }).prototype;

    Object.getOwnPropertyNames(BoardPrototype).forEach(name => {
      if (typeof BoardPrototype[name] === 'function' && name !== 'constructor') {
        mockBoard[name] = BoardPrototype[name].bind(mockBoard);
      }
    });
  });

  describe('AI 卡片类型验证', () => {
    test('应该验证有效的 AI 卡片类型', () => {
      const validTypes = ['ai-prompt', 'ai-result', 'ai-workflow'];
      
      validTypes.forEach(type => {
        expect(() => {
          mockBoard.getDefaultAICardTitle(type);
        }).not.toThrow();
      });
    });

    test('应该为不同 AI 卡片类型返回正确的默认值', () => {
      expect(mockBoard.getDefaultAICardTitle('ai-prompt')).toBe('AI 提示词');
      expect(mockBoard.getDefaultAICardTitle('ai-result')).toBe('AI 结果');
      expect(mockBoard.getDefaultAICardTitle('ai-workflow')).toBe('AI 工作流');

      expect(mockBoard.getDefaultAICardColor('ai-prompt')).toBe('purple');
      expect(mockBoard.getDefaultAICardColor('ai-result')).toBe('green');
      expect(mockBoard.getDefaultAICardColor('ai-workflow')).toBe('orange');
    });
  });

  describe('传统卡片类型验证', () => {
    test('应该为传统卡片类型返回正确的默认值', () => {
      expect(mockBoard.getDefaultCardTitle('text')).toBe('文字卡片');
      expect(mockBoard.getDefaultCardTitle('image')).toBe('图片卡片');

      expect(mockBoard.getDefaultCardColor('text')).toBe('blue');
      expect(mockBoard.getDefaultCardColor('image')).toBe('cyan');
    });
  });

  describe('AI 功能检查', () => {
    test('应该正确检查是否启用 AI 功能', () => {
      // 默认未启用
      expect(mockBoard.isAIEnabled()).toBe(false);

      // 通过 isAIBoard 字段启用
      mockBoard.isAIBoard = 1;
      expect(mockBoard.isAIEnabled()).toBe(true);

      // 通过 data.aiWorkflow.enabled 启用
      mockBoard.isAIBoard = 0;
      mockBoard.data.aiWorkflow = { enabled: true };
      expect(mockBoard.isAIEnabled()).toBe(true);
    });
  });

  describe('卡片筛选功能', () => {
    beforeEach(() => {
      mockBoard.data.cards = [
        { id: 'card1', type: 'text', title: '文字卡片' },
        { id: 'card2', type: 'image', title: '图片卡片' },
        { id: 'card3', aiType: 'ai-prompt', title: 'AI 提示词' },
        { id: 'card4', aiType: 'ai-result', title: 'AI 结果' }
      ];
    });

    test('应该正确获取 AI 卡片', () => {
      const aiCards = mockBoard.getAICards();
      expect(aiCards).toHaveLength(2);
      expect(aiCards[0].aiType).toBe('ai-prompt');
      expect(aiCards[1].aiType).toBe('ai-result');
    });

    test('应该正确获取特定类型的 AI 卡片', () => {
      const promptCards = mockBoard.getAICardsByType('ai-prompt');
      const resultCards = mockBoard.getAICardsByType('ai-result');
      
      expect(promptCards).toHaveLength(1);
      expect(resultCards).toHaveLength(1);
      expect(promptCards[0].title).toBe('AI 提示词');
      expect(resultCards[0].title).toBe('AI 结果');
    });

    test('应该正确获取传统卡片', () => {
      const textCards = mockBoard.getTextCards();
      const imageCards = mockBoard.getImageCards();
      
      expect(textCards).toHaveLength(1);
      expect(imageCards).toHaveLength(1);
      expect(textCards[0].title).toBe('文字卡片');
      expect(imageCards[0].title).toBe('图片卡片');
    });
  });

  describe('连接管理功能', () => {
    beforeEach(() => {
      mockBoard.data.cards = [
        { id: 'card1', type: 'text' },
        { id: 'card2', aiType: 'ai-prompt' },
        { id: 'card3', aiType: 'ai-result' }
      ];
      mockBoard.data.connections = [
        { id: 'conn1', from: 'card1', to: 'card2' },
        { id: 'conn2', from: 'card2', to: 'card3' }
      ];
    });

    test('应该正确获取卡片的连接关系', () => {
      const card2Connections = mockBoard.getCardConnections('card2');
      
      expect(card2Connections.incoming).toHaveLength(1);
      expect(card2Connections.outgoing).toHaveLength(1);
      expect(card2Connections.all).toHaveLength(2);
      
      expect(card2Connections.incoming[0].from).toBe('card1');
      expect(card2Connections.outgoing[0].to).toBe('card3');
    });

    test('应该正确检测循环依赖', () => {
      // 添加会形成循环的连接
      mockBoard.data.connections.push({
        id: 'conn3',
        from: 'card3',
        to: 'card1'
      });

      expect(mockBoard.hasCircularDependency()).toBe(true);
    });

    test('应该正确处理无循环依赖的情况', () => {
      expect(mockBoard.hasCircularDependency()).toBe(false);
    });
  });

  describe('工作流执行顺序', () => {
    test('应该正确计算 AI 卡片的执行顺序', () => {
      // 设置 AI 卡片和连接
      mockBoard.data.cards = [
        { id: 'ai1', aiType: 'ai-prompt', title: 'AI卡片1' },
        { id: 'ai2', aiType: 'ai-prompt', title: 'AI卡片2' },
        { id: 'ai3', aiType: 'ai-result', title: 'AI卡片3' },
        { id: 'text1', type: 'text', title: '文字卡片' } // 非AI卡片，应被忽略
      ];
      
      mockBoard.data.connections = [
        { id: 'conn1', from: 'ai1', to: 'ai2' },
        { id: 'conn2', from: 'ai2', to: 'ai3' }
      ];

      const executionOrder = mockBoard.getWorkflowExecutionOrder();
      expect(executionOrder).toEqual(['ai1', 'ai2', 'ai3']);
    });

    test('应该处理并行执行的情况', () => {
      mockBoard.data.cards = [
        { id: 'ai1', aiType: 'ai-prompt' },
        { id: 'ai2', aiType: 'ai-prompt' },
        { id: 'ai3', aiType: 'ai-result' }
      ];
      
      // ai1 和 ai2 都连接到 ai3，可以并行执行
      mockBoard.data.connections = [
        { id: 'conn1', from: 'ai1', to: 'ai3' },
        { id: 'conn2', from: 'ai2', to: 'ai3' }
      ];

      const executionOrder = mockBoard.getWorkflowExecutionOrder();
      expect(executionOrder).toHaveLength(3);
      expect(executionOrder[2]).toBe('ai3'); // ai3 应该最后执行
      expect(executionOrder.slice(0, 2)).toContain('ai1');
      expect(executionOrder.slice(0, 2)).toContain('ai2');
    });

    test('应该在检测到循环依赖时抛出错误', () => {
      mockBoard.data.cards = [
        { id: 'ai1', aiType: 'ai-prompt' },
        { id: 'ai2', aiType: 'ai-prompt' }
      ];
      
      // 创建循环：ai1 -> ai2 -> ai1
      mockBoard.data.connections = [
        { id: 'conn1', from: 'ai1', to: 'ai2' },
        { id: 'conn2', from: 'ai2', to: 'ai1' }
      ];

      expect(() => {
        mockBoard.getWorkflowExecutionOrder();
      }).toThrow('检测到循环依赖，无法执行工作流');
    });
  });

  describe('AI 卡片执行条件检查', () => {
    beforeEach(() => {
      mockBoard.data.cards = [
        { 
          id: 'prompt1', 
          aiType: 'ai-prompt', 
          content: '有效的提示词内容',
          aiStatus: 'draft'
        },
        { 
          id: 'prompt2', 
          aiType: 'ai-prompt', 
          content: '',
          aiStatus: 'draft'
        },
        { 
          id: 'result1', 
          aiType: 'ai-result',
          aiStatus: 'pending'
        },
        { 
          id: 'executing1', 
          aiType: 'ai-prompt', 
          content: '执行中的卡片',
          aiStatus: 'executing'
        }
      ];
    });

    test('应该正确验证可执行的 AI 卡片', () => {
      const result = mockBoard.canExecuteAICard('prompt1');
      expect(result.canExecute).toBe(true);
      expect(result.reason).toBeNull();
    });

    test('应该拒绝空内容的提示词卡片', () => {
      const result = mockBoard.canExecuteAICard('prompt2');
      expect(result.canExecute).toBe(false);
      expect(result.reason).toContain('提示词内容不能为空');
    });

    test('应该拒绝 AI 结果卡片', () => {
      const result = mockBoard.canExecuteAICard('result1');
      expect(result.canExecute).toBe(false);
      expect(result.reason).toContain('AI 结果卡片不能执行');
    });

    test('应该拒绝正在执行的卡片', () => {
      const result = mockBoard.canExecuteAICard('executing1');
      expect(result.canExecute).toBe(false);
      expect(result.reason).toContain('卡片正在执行中');
    });

    test('应该拒绝不存在的卡片', () => {
      const result = mockBoard.canExecuteAICard('nonexistent');
      expect(result.canExecute).toBe(false);
      expect(result.reason).toContain('卡片不存在或不是 AI 卡片');
    });
  });

  describe('工作流统计信息', () => {
    beforeEach(() => {
      mockBoard.data.cards = [
        { id: 'prompt1', aiType: 'ai-prompt', aiStatus: 'draft' },
        { id: 'prompt2', aiType: 'ai-prompt', aiStatus: 'completed' },
        { id: 'result1', aiType: 'ai-result', aiStatus: 'pending' },
        { id: 'workflow1', aiType: 'ai-workflow', aiStatus: 'failed' },
        { id: 'text1', type: 'text' }
      ];
      
      mockBoard.data.connections = [
        { id: 'conn1', from: 'prompt1', to: 'result1' },
        { id: 'conn2', from: 'text1', to: 'prompt2' }
      ];
      
      mockBoard.data.aiWorkflow = {
        enabled: true,
        lastExecutedAt: '2024-01-01T00:00:00Z'
      };
    });

    test('应该正确计算工作流统计信息', () => {
      const stats = mockBoard.getWorkflowStats();
      
      expect(stats.totalAICards).toBe(4);
      expect(stats.promptCards).toBe(2);
      expect(stats.resultCards).toBe(1);
      expect(stats.workflowCards).toBe(1);
      expect(stats.connections).toBe(2);
      expect(stats.aiConnections).toBe(2); // 两个连接都涉及 AI 卡片
      
      expect(stats.status.draft).toBe(1);
      expect(stats.status.completed).toBe(1);
      expect(stats.status.failed).toBe(1);
      
      expect(stats.workflowEnabled).toBe(true);
      expect(stats.lastExecution).toBe('2024-01-01T00:00:00Z');
    });
  });
});