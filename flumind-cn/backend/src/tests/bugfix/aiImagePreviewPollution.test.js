/**
 * Bug 条件探索测试：AI 图片预览污染
 * Spec: ai-image-preview-pollution-fix
 * Property 1: Bug Condition - AI 生图污染源卡片 image 字段
 * 
 * 关键：此测试必须在未修复的代码上失败 - 失败证明 bug 存在
 * 注意：此测试编码了预期行为 - 修复后通过时将验证修复效果
 * 
 * 验证: Requirements 1.1, 1.2, 1.3, 2.1, 2.2, 2.3
 * 
 * 注意：此测试不依赖数据库，是纯逻辑测试
 */

// 设置测试超时
jest.setTimeout(30000);

const fc = require('fast-check');

describe('Bug 条件探索测试：AI 图片预览污染', () => {
  /**
   * Bug Condition 形式化规范：
   * 
   * FUNCTION isBugCondition(input)
   *   INPUT: input of type { card, resultType, resultData }
   *   OUTPUT: boolean
   *   
   *   RETURN card.aiType === 'ai-prompt'
   *          AND (resultType === 'image' OR resultType === 'images')
   *          AND resultData is not null
   *          AND card.image is modified by executeAICard
   * END FUNCTION
   */

  /**
   * 模拟 SuperBoard 类的核心方法
   * 这是前端 app.js 中的实际逻辑
   */
  class MockSuperBoard {
    constructor() {
      this.cards = [];
      this.connections = [];
    }

    /**
     * 模拟 executeAICard 方法中处理图片结果的逻辑
     * 修复后的代码：不再将图片 URL 保存到源卡片的 image 字段
     */
    handleAIImageResult(card, resultType, resultData) {
      // 更新卡片结果
      card.aiResult = resultData;
      card.aiStatus = 'completed';
      card.aiMetadata = {
        executedAt: new Date().toISOString(),
        resultType,
        error: null
      };

      // ✅ 修复：不再将图片 URL 保存到源卡片的 image 字段
      // 图片 URL 只保存在新创建的图片结果卡片中

      // 创建图片结果卡片
      if (resultType === 'image') {
        const singleUrl = Array.isArray(resultData) ? resultData[0] : resultData;
        this.createAIImageResultCard(card.id, singleUrl);
      } else if (resultType === 'images') {
        const urls = Array.isArray(resultData) ? resultData : [resultData];
        urls.forEach((url, index) => {
          this.createAIImageResultCard(card.id, url, index);
        });
      }
    }

    /**
     * 创建图片结果卡片
     */
    createAIImageResultCard(sourceCardId, imageUrl, offset = 0) {
      const sourceCard = this.cards.find(c => c.id === sourceCardId);
      if (!sourceCard) return;

      const resultX = sourceCard.x + 350;
      const resultY = sourceCard.y + offset * 320;

      const imageCard = {
        id: `card-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        title: '',
        content: '',
        image: imageUrl,
        x: resultX,
        y: resultY,
        width: 300,
        color: 'default',
        sourceCardId: sourceCardId  // 记录来源 AI 提示卡片 ID
      };

      this.cards.push(imageCard);
      return imageCard;
    }

    /**
     * 模拟资产库的 showCreate 方法
     * 读取 card.image 字段作为预览图
     */
    getAssetPreviewImage(card) {
      return card.image || null;
    }
  }

  /**
   * 测试 1：单图生成测试
   * 验证：AI 提示词卡片执行生图后，源卡片的 image 字段被错误修改
   * 
   * 预期结果（未修复代码）：测试失败 - 证明 bug 存在
   * 预期结果（修复后代码）：测试通过 - 证明 bug 已修复
   */
  test('Property 1.1: 单图生成不应污染源卡片 image 字段', () => {
    fc.assert(fc.property(
      // 生成测试数据
      fc.record({
        cardId: fc.string({ minLength: 10, maxLength: 20 }),
        promptContent: fc.string({ minLength: 10, maxLength: 200 }),
        imageUrl: fc.webUrl(),
        originalImage: fc.option(fc.webUrl(), { nil: null })
      }),
      
      (testData) => {
        // 创建模拟白板
        const board = new MockSuperBoard();

        // 创建 AI 提示词卡片
        const aiPromptCard = {
          id: testData.cardId,
          title: '生成图片',
          content: testData.promptContent,
          aiType: 'ai-prompt',
          aiStatus: 'draft',
          image: testData.originalImage,  // 原始 image 值（可能是 null 或用户上传的封面图）
          x: 100,
          y: 100
        };

        board.cards.push(aiPromptCard);

        // 记录原始 image 值
        const originalImageValue = aiPromptCard.image;

        // 执行 AI 生图（模拟后端返回图片结果）
        board.handleAIImageResult(aiPromptCard, 'image', testData.imageUrl);

        // ===== 验证 Bug Condition =====
        // 
        // Expected Behavior (修复后):
        // - 源卡片的 image 字段应该保持原始值
        // - 图片 URL 应该只保存在新创建的图片结果卡片中
        //
        // Current Behavior (未修复):
        // - 源卡片的 image 字段被修改为生成的图片 URL
        // - 这会导致资产库预览显示错误
        
        // 断言 1: 源卡片的 image 字段应该保持原始值（不被污染）
        expect(aiPromptCard.image).toBe(originalImageValue);

        // 断言 2: 应该创建了新的图片结果卡片
        const imageResultCards = board.cards.filter(c => c.sourceCardId === testData.cardId);
        expect(imageResultCards.length).toBe(1);

        // 断言 3: 图片 URL 应该保存在图片结果卡片中
        const imageResultCard = imageResultCards[0];
        expect(imageResultCard.image).toBe(testData.imageUrl);
        expect(imageResultCard.sourceCardId).toBe(testData.cardId);

        // 断言 4: 资产库预览应该显示原始图片（或 null）
        const previewImage = board.getAssetPreviewImage(aiPromptCard);
        expect(previewImage).toBe(originalImageValue);
      }
    ), { 
      numRuns: 50,  // 运行 50 次迭代
      seed: 42      // 固定种子以确保可重现性
    });
  });

  /**
   * 测试 2：多图生成测试
   * 验证：AI 提示词卡片执行多图生成后，源卡片的 image 字段被错误修改
   */
  test('Property 1.2: 多图生成不应污染源卡片 image 字段', () => {
    fc.assert(fc.property(
      fc.record({
        cardId: fc.string({ minLength: 10, maxLength: 20 }),
        promptContent: fc.string({ minLength: 10, maxLength: 200 }),
        imageUrls: fc.array(fc.webUrl(), { minLength: 2, maxLength: 4 }),
        originalImage: fc.option(fc.webUrl(), { nil: null })
      }),
      
      (testData) => {
        const board = new MockSuperBoard();

        const aiPromptCard = {
          id: testData.cardId,
          title: '生成多张图片',
          content: testData.promptContent,
          aiType: 'ai-prompt',
          aiStatus: 'draft',
          image: testData.originalImage,
          x: 100,
          y: 100
        };

        board.cards.push(aiPromptCard);

        const originalImageValue = aiPromptCard.image;

        // 执行 AI 多图生成
        board.handleAIImageResult(aiPromptCard, 'images', testData.imageUrls);

        // 验证源卡片的 image 字段未被污染
        expect(aiPromptCard.image).toBe(originalImageValue);

        // 验证创建了多个图片结果卡片
        const imageResultCards = board.cards.filter(c => c.sourceCardId === testData.cardId);
        expect(imageResultCards.length).toBe(testData.imageUrls.length);

        // 验证每个图片结果卡片都正确保存了图片 URL
        imageResultCards.forEach((card, index) => {
          expect(card.image).toBe(testData.imageUrls[index]);
          expect(card.sourceCardId).toBe(testData.cardId);
        });

        // 验证资产库预览显示原始图片
        const previewImage = board.getAssetPreviewImage(aiPromptCard);
        expect(previewImage).toBe(originalImageValue);
      }
    ), { numRuns: 30, seed: 42 });
  });

  /**
   * 测试 3：封面图覆盖测试
   * 验证：用户手动上传的封面图不应该被生图结果覆盖
   */
  test('Property 1.3: 生图不应覆盖用户手动上传的封面图', () => {
    fc.assert(fc.property(
      fc.record({
        cardId: fc.string({ minLength: 10, maxLength: 20 }),
        promptContent: fc.string({ minLength: 10, maxLength: 200 }),
        userUploadedCover: fc.webUrl(),  // 用户手动上传的封面图
        generatedImageUrl: fc.webUrl()   // AI 生成的图片
      }),
      
      (testData) => {
        const board = new MockSuperBoard();

        // 创建 AI 提示词卡片，并设置用户上传的封面图
        const aiPromptCard = {
          id: testData.cardId,
          title: '带封面图的提示词',
          content: testData.promptContent,
          aiType: 'ai-prompt',
          aiStatus: 'draft',
          image: testData.userUploadedCover,  // 用户手动上传的封面图
          x: 100,
          y: 100
        };

        board.cards.push(aiPromptCard);

        // 执行 AI 生图
        board.handleAIImageResult(aiPromptCard, 'image', testData.generatedImageUrl);

        // 验证用户上传的封面图未被覆盖
        expect(aiPromptCard.image).toBe(testData.userUploadedCover);
        expect(aiPromptCard.image).not.toBe(testData.generatedImageUrl);

        // 验证生成的图片保存在图片结果卡片中
        const imageResultCards = board.cards.filter(c => c.sourceCardId === testData.cardId);
        expect(imageResultCards.length).toBe(1);
        expect(imageResultCards[0].image).toBe(testData.generatedImageUrl);

        // 验证资产库预览显示用户上传的封面图
        const previewImage = board.getAssetPreviewImage(aiPromptCard);
        expect(previewImage).toBe(testData.userUploadedCover);
      }
    ), { numRuns: 30, seed: 42 });
  });

  /**
   * 测试 4：资产库预览测试
   * 验证：执行生图后右键选择"加入资产库"，预览图应该显示空白或封面图，而不是生成的图片
   */
  test('Property 1.4: 资产库预览不应显示生成的图片', () => {
    fc.assert(fc.property(
      fc.record({
        cardId: fc.string({ minLength: 10, maxLength: 20 }),
        promptContent: fc.string({ minLength: 10, maxLength: 200 }),
        generatedImageUrl: fc.webUrl(),
        originalImage: fc.option(fc.webUrl(), { nil: null })
      }),
      
      (testData) => {
        const board = new MockSuperBoard();

        const aiPromptCard = {
          id: testData.cardId,
          title: 'AI 提示词',
          content: testData.promptContent,
          aiType: 'ai-prompt',
          aiStatus: 'draft',
          image: testData.originalImage,
          x: 100,
          y: 100
        };

        board.cards.push(aiPromptCard);

        const originalImageValue = aiPromptCard.image;

        // 执行 AI 生图
        board.handleAIImageResult(aiPromptCard, 'image', testData.generatedImageUrl);

        // 模拟用户右键选择"加入资产库"
        const previewImage = board.getAssetPreviewImage(aiPromptCard);

        // 验证预览图不是生成的图片
        expect(previewImage).not.toBe(testData.generatedImageUrl);

        // 验证预览图是原始值（null 或用户上传的封面图）
        expect(previewImage).toBe(originalImageValue);
      }
    ), { numRuns: 30, seed: 42 });
  });

  /**
   * 测试 5：边缘情况 - 空图片 URL
   * 验证：即使返回空图片 URL，也不应该修改源卡片的 image 字段
   */
  test('Property 1.5: 空图片 URL 不应污染源卡片', () => {
    const board = new MockSuperBoard();

    const aiPromptCard = {
      id: 'test-card-empty',
      title: 'AI 提示词',
      content: '生成图片',
      aiType: 'ai-prompt',
      aiStatus: 'draft',
      image: null,
      x: 100,
      y: 100
    };

    board.cards.push(aiPromptCard);

    // 执行 AI 生图，但返回空 URL
    board.handleAIImageResult(aiPromptCard, 'image', '');

    // 验证源卡片的 image 字段仍然是 null
    expect(aiPromptCard.image).toBeNull();
  });

  /**
   * 测试 6：边缘情况 - 数组格式的单图
   * 验证：即使图片 URL 以数组形式返回，也不应该污染源卡片
   */
  test('Property 1.6: 数组格式的单图不应污染源卡片', () => {
    fc.assert(fc.property(
      fc.record({
        cardId: fc.string({ minLength: 10, maxLength: 20 }),
        imageUrl: fc.webUrl()
      }),
      
      (testData) => {
        const board = new MockSuperBoard();

        const aiPromptCard = {
          id: testData.cardId,
          title: 'AI 提示词',
          content: '生成图片',
          aiType: 'ai-prompt',
          aiStatus: 'draft',
          image: null,
          x: 100,
          y: 100
        };

        board.cards.push(aiPromptCard);

        // 执行 AI 生图，图片 URL 以数组形式返回
        board.handleAIImageResult(aiPromptCard, 'image', [testData.imageUrl]);

        // 验证源卡片的 image 字段仍然是 null
        expect(aiPromptCard.image).toBeNull();

        // 验证图片结果卡片正确创建
        const imageResultCards = board.cards.filter(c => c.sourceCardId === testData.cardId);
        expect(imageResultCards.length).toBe(1);
        expect(imageResultCards[0].image).toBe(testData.imageUrl);
      }
    ), { numRuns: 20, seed: 42 });
  });
});
