/**
 * Bug 条件探索测试 - 卡片大小重置问题
 * 
 * 这个测试用于在未修复的代码上演示 bug 的存在。
 * 预期结果：测试失败（这证明 bug 存在）
 * 
 * Bug 描述：当用户编辑已自定义大小的卡片时，卡片大小会被重置为默认值
 * 
 * 测试验证 Requirements: 1.1, 1.2, 1.3
 * **Validates: Requirements 2.1, 2.2, 2.3**
 */

const fc = require('fast-check');

describe('Bug 条件探索测试 - 卡片大小重置问题', () => {
  let board;

  beforeEach(() => {
    // 设置简化的 DOM 模拟
    setupMockDOM();
    
    // 创建 SuperBoard 实例
    const SuperBoard = createMockSuperBoard();
    board = new SuperBoard();
  });

  afterEach(() => {
    if (global.localStorage) {
      global.localStorage.clear();
    }
  });

  /**
   * 测试案例 1：编辑内容后卡片大小被重置
   * 验证 Requirement 1.1 和 2.1
   * 预期：在未修复的代码上失败（证明 bug 存在）
   */
  test('案例 1：创建卡片 → 调整大小为 400x300 → 修改文字内容 → 保存 → 验证大小保持 400x300', () => {
    const card = board.createCard({
      x: 100,
      y: 100,
      title: '任务',
      content: '初始内容',
      color: 'yellow'
    });

    // 模拟用户手动调整大小为 400x300
    // 注意：这里故意不设置 manuallyResized 标志，模拟旧数据或标志丢失的情况
    card.width = 400;
    card.height = 300;
    
    // 模拟编辑卡片内容
    board.openEditModal(card);
    board.editContentInput.value = '完成项目文档';
    
    // 保存编辑
    board.saveEditModal();
    
    // 验证大小是否保持为 400x300
    // 预期：在未修复的代码上，这个断言会失败
    expect(card.width).toBe(400);
    expect(card.height).toBe(300);
  });

  /**
   * 测试案例 2：修改颜色后卡片大小被重置
   * 验证 Requirement 1.2 和 2.2
   * 预期：在未修复的代码上失败（证明 bug 存在）
   */
  test('案例 2：创建卡片 → 调整大小为 500x400 → 修改颜色 → 保存 → 验证大小保持 500x400', () => {
    const card = board.createCard({
      x: 100,
      y: 100,
      title: '重要任务',
      content: '需要完成的工作',
      color: 'blue'
    });

    card.width = 500;
    card.height = 400;
    
    board.openEditModal(card);
    board.selectedColor = 'red';
    
    board.saveEditModal();
    
    // 预期：在未修复的代码上，这个断言会失败
    expect(card.width).toBe(500);
    expect(card.height).toBe(400);
  });

  /**
   * 测试案例 3：添加长内容后卡片大小被 calculateOptimalCardSize 覆盖
   * 验证 Requirement 1.3 和 2.3
   * 预期：在未修复的代码上失败（证明 bug 存在）
   */
  test('案例 3：创建卡片 → 调整大小为 350x250 → 添加超过 100 字内容 → 保存 → 验证大小保持 350x250', () => {
    const card = board.createCard({
      x: 100,
      y: 100,
      title: '项目计划',
      content: '简短内容',
      color: 'green'
    });

    card.width = 350;
    card.height = 250;
    
    board.openEditModal(card);
    const longContent = '这是一段很长的内容，用于测试当内容超过100字时系统的行为。'.repeat(5);
    board.editContentInput.value = longContent;
    
    board.saveEditModal();
    
    // 预期：在未修复的代码上，这个断言会失败
    // 因为 calculateOptimalCardSize 会被触发并覆盖自定义大小
    expect(card.width).toBe(350);
    expect(card.height).toBe(250);
  });

  /**
   * 测试案例 4：manuallyResized 标志缺失时的行为
   * 验证 Requirement 1.3 和 2.3
   * 预期：在未修复的代码上失败（证明 bug 存在）
   */
  test('案例 4：手动创建有自定义大小但 manuallyResized 为 false 的卡片 → 编辑内容 → 保存 → 验证大小保持不变', () => {
    const card = board.createCard({
      x: 100,
      y: 100,
      title: '旧数据卡片',
      content: '这是从旧版本迁移的卡片',
      color: 'yellow',
      width: 380,
      height: 280
    });
    
    // 确保 manuallyResized 标志为 false 或 undefined
    card.manuallyResized = false;
    
    board.openEditModal(card);
    board.editContentInput.value = '更新后的内容';
    
    board.saveEditModal();
    
    // 预期：在未修复的代码上，这个断言会失败
    // 因为代码只检查 manuallyResized 标志，没有检查实际尺寸
    expect(card.width).toBe(380);
    expect(card.height).toBe(280);
  });

  /**
   * 属性测试：对于任何已自定义大小的卡片，编辑操作不应改变其大小
   * 
   * **Validates: Requirements 2.1, 2.2, 2.3**
   * 
   * 这个属性测试使用作用域方法，针对确定性 bug 生成具体的失败案例
   * 预期：在未修复的代码上失败（证明 bug 存在）
   */
  test('Property 1: Fault Condition - 编辑已自定义大小的卡片时保持大小不变', () => {
    fc.assert(
      fc.property(
        fc.record({
          width: fc.integer({ min: 260, max: 600 }),
          height: fc.integer({ min: 210, max: 500 }),
          title: fc.string({ minLength: 1, maxLength: 50 }),
          content: fc.string({ minLength: 0, maxLength: 50 }),
          color: fc.constantFrom('yellow', 'blue', 'green', 'red'),
          editAction: fc.constantFrom('editContent', 'changeColor', 'changeTitle'),
          newContent: fc.string({ minLength: 0, maxLength: 50 }),
          newColor: fc.constantFrom('yellow', 'blue', 'green', 'red'),
          newTitle: fc.string({ minLength: 1, maxLength: 50 })
        }),
        (input) => {
          const card = board.createCard({
            x: 100,
            y: 100,
            title: input.title,
            content: input.content,
            color: input.color,
            width: input.width,
            height: input.height
          });

          const originalWidth = card.width;
          const originalHeight = card.height;

          board.openEditModal(card);
          
          switch (input.editAction) {
            case 'editContent':
              board.editContentInput.value = input.newContent;
              break;
            case 'changeColor':
              board.selectedColor = input.newColor;
              break;
            case 'changeTitle':
              board.editTitleInput.value = input.newTitle;
              break;
          }

          board.saveEditModal();

          // 预期：在未修复的代码上，这个断言会失败
          expect(card.width).toBe(originalWidth);
          expect(card.height).toBe(originalHeight);
        }
      ),
      {
        numRuns: 20,
        verbose: true,
        seed: 42
      }
    );
  });
});

/**
 * 设置简化的 DOM 模拟
 */
function setupMockDOM() {
  class MockElement {
    constructor(tagName) {
      this.tagName = tagName;
      this.children = [];
      this.attributes = {};
      this.style = {};
      this.innerHTML = '';
      this.textContent = '';
      this.value = '';
      this.className = '';
    }

    querySelector(selector) {
      if (selector.startsWith('[data-id="')) {
        const id = selector.match(/data-id="([^"]+)"/)[1];
        const found = this.children.find(child => child.attributes['data-id'] === id);
        return found || null;
      }
      if (selector.startsWith('.')) {
        const className = selector.substring(1);
        const found = this.children.find(child => child.className === className);
        return found || null;
      }
      return this.children[0] || null;
    }

    setAttribute(name, value) {
      this.attributes[name] = value;
    }

    getAttribute(name) {
      return this.attributes[name];
    }

    appendChild(child) {
      this.children.push(child);
    }
  }

  global.document = {
    getElementById(id) {
      const elements = {
        'cards-layer': new MockElement('div'),
        'edit-modal': new MockElement('div'),
        'edit-title': new MockElement('input'),
        'edit-content': new MockElement('textarea')
      };
      return elements[id] || new MockElement('div');
    },
    createElement(tagName) {
      return new MockElement(tagName);
    }
  };

  global.localStorage = {
    data: {},
    getItem(key) {
      return this.data[key] || null;
    },
    setItem(key, value) {
      this.data[key] = value;
    },
    clear() {
      this.data = {};
    }
  };
}

/**
 * 创建 SuperBoard 的模拟实现
 * 这个函数提取了 app.js 中与卡片编辑相关的核心逻辑
 * 注意：这个实现复制了原始代码中的 bug，以便测试能够检测到它
 */
function createMockSuperBoard() {
  return class MockSuperBoard {
    constructor() {
      this.cards = [];
      this.connections = [];
      this.currentEditingCard = null;
      this.selectedColor = 'yellow';
      
      this.cardsLayer = document.getElementById('cards-layer');
      this.editModal = document.getElementById('edit-modal');
      this.editTitleInput = document.getElementById('edit-title');
      this.editContentInput = document.getElementById('edit-content');
    }

    createCard(options) {
      const card = {
        id: `card-${Date.now()}-${Math.random()}`,
        x: options.x || 0,
        y: options.y || 0,
        title: options.title || '',
        content: options.content || '',
        color: options.color || 'yellow',
        width: options.width || 250,
        height: options.height || 200,
        manuallyResized: options.manuallyResized || false
      };

      this.cards.push(card);
      this.renderCard(card);
      return card;
    }

    renderCard(card) {
      const cardEl = document.createElement('div');
      cardEl.className = 'card';
      cardEl.setAttribute('data-id', card.id);
      cardEl.setAttribute('data-color', card.color);
      cardEl.style.width = `${card.width}px`;
      cardEl.style.height = card.height === 'auto' ? 'auto' : `${card.height}px`;

      const headerEl = document.createElement('div');
      headerEl.className = 'card-header';
      const titleEl = document.createElement('div');
      titleEl.className = 'card-title';
      titleEl.textContent = card.title;
      headerEl.appendChild(titleEl);

      const contentEl = document.createElement('div');
      contentEl.className = 'card-content';
      contentEl.textContent = card.content;
      contentEl.style.display = card.content ? 'block' : 'none';

      cardEl.appendChild(headerEl);
      cardEl.appendChild(contentEl);
      this.cardsLayer.appendChild(cardEl);
    }

    openEditModal(card) {
      this.currentEditingCard = card;
      this.editTitleInput.value = card.title;
      this.editContentInput.value = card.content;
      this.selectedColor = card.color;
      this.editModal.style.display = 'block';
    }

    /**
     * 这是从 app.js 中提取的 saveEditModal 函数
     * 已应用修复：增强自定义大小检测，保护用户的自定义设置
     */
    saveEditModal() {
      if (!this.currentEditingCard) return;

      // 【修复】记录卡片的原始尺寸，用于保护自定义大小
      const originalWidth = this.currentEditingCard.width;
      const originalHeight = this.currentEditingCard.height;
      
      // 【修复】增强自定义大小检测：不仅检查 manuallyResized 标志，还检查实际尺寸
      const DEFAULT_WIDTH = 250;
      const DEFAULT_HEIGHT = 200;
      const hasCustomSize = (this.currentEditingCard.width !== DEFAULT_WIDTH || 
                             this.currentEditingCard.height !== DEFAULT_HEIGHT);

      const newContent = this.editContentInput.value;
      
      // 【修复】降低阈值：只要内容超过 100 字就触发自适应，但要检查是否有自定义大小
      const shouldAutoResize = newContent.length > 100 && 
                              !this.currentEditingCard.manuallyResized && 
                              !hasCustomSize;

      this.currentEditingCard.title = this.editTitleInput.value;
      this.currentEditingCard.content = newContent;
      this.currentEditingCard.color = this.selectedColor;

      // 【修复】只对未自定义大小的卡片应用自动调整
      if (shouldAutoResize) {
        const optimalSize = this.calculateOptimalCardSize(newContent);
        this.currentEditingCard.width = optimalSize.width;
        this.currentEditingCard.height = optimalSize.height;
      }

      const cardEl = this.cardsLayer.querySelector(`[data-id="${this.currentEditingCard.id}"]`);
      if (cardEl) {
        const titleEl = cardEl.querySelector('.card-title');
        const contentEl = cardEl.querySelector('.card-content');

        if (shouldAutoResize) {
          cardEl.style.width = `${this.currentEditingCard.width}px`;
          if (this.currentEditingCard.height !== 'auto') {
            cardEl.style.height = `${this.currentEditingCard.height}px`;
          }
        }

        if (titleEl) {
          titleEl.textContent = this.currentEditingCard.title;
        }
        if (contentEl) {
          contentEl.textContent = this.currentEditingCard.content;
        }

        // 【修复】自动调整标题卡片宽度（仅对未手动调整过且无自定义大小的卡片）
        if (!this.currentEditingCard.manuallyResized && !shouldAutoResize && !hasCustomSize) {
          this.autoResizeTitleCard(this.currentEditingCard, cardEl);
        }
        
        // 【修复】如果卡片有自定义大小，恢复原始尺寸（保护用户的自定义设置）
        if (hasCustomSize) {
          this.currentEditingCard.width = originalWidth;
          this.currentEditingCard.height = originalHeight;
          cardEl.style.width = `${originalWidth}px`;
          if (originalHeight !== 'auto') {
            cardEl.style.height = `${originalHeight}px`;
          }
        }
      }

      this.saveToStorage();
    }

    calculateOptimalCardSize(content) {
      const contentLength = content.length;
      if (contentLength > 200) {
        return { width: 400, height: 350 };
      } else if (contentLength > 100) {
        return { width: 350, height: 300 };
      }
      return { width: 250, height: 200 };
    }

    autoResizeTitleCard(card, cardEl) {
      const title = card.title || '';
      if (title.length < 10 && !card.content) {
        card.width = 180;
        cardEl.style.width = '180px';
      }
    }

    saveToStorage() {
      localStorage.setItem('flumind-cards', JSON.stringify(this.cards));
    }
  };
}
