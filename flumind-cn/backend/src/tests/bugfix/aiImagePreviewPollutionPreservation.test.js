/**
 * 保留属性测试：AI 图片预览污染修复
 * Spec: ai-image-preview-pollution-fix
 * Property 2: Preservation - 非生图功能行为不变
 * 
 * 重要：遵循观察优先方法
 * - 在未修复的代码上观察非 bug 输入的行为
 * - 编写基于属性的测试捕获观察行为模式
 * - 在未修复的代码上运行测试
 * - 预期结果：测试通过（确认要保留的基线行为）
 * 
 * 验证: Requirements 3.1, 3.2, 3.3, 3.4, 3.5
 * 
 * 注意：此测试不依赖数据库，是纯逻辑测试
 */

// 设置测试超时
jest.setTimeout(30000);

const fc = require('fast-check');

describe('保留属性测试：AI 图片预览污染修复', () => {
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
     * 包含 bug 代码（用于验证保留行为）
     */
    handleAIImageResult(card, resultType, resultData) {
      card.aiResult = resultData;
      card.aiStatus = 'completed';
      card.aiMetadata = {
        executedAt: new Date().toISOString(),
        resultType,
        error: null
      };

      // BUG 代码：如果是图片结果，保存到 image 字段
      if (resultType === 'image' || resultType === 'images') {
        const imageUrl = Array.isArray(resultData) ? resultData[0] : resultData;
        if (imageUrl) {
          card.image = imageUrl;
        }
      }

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
     * 模拟 executeAICard 方法中处理文本结果的逻辑
     */
    handleAITextResult(card, resultData) {
      card.aiResult = resultData;
      card.aiStatus = 'completed';
      card.aiMetadata = {
        executedAt: new Date().toISOString(),
        resultType: 'text',
        error: null
      };

      // 创建文本结果卡片
      this.createAIResultCard(card.id, resultData);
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
     * 创建文本结果卡片
     */
    createAIResultCard(sourceCardId, textContent) {
      const sourceCard = this.cards.find(c => c.id === sourceCardId);
      if (!sourceCard) return;

      const resultX = sourceCard.x + 350;
      const resultY = sourceCard.y;

      const textCard = {
        id: `card-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        title: 'AI 结果',
        content: textContent,
        x: resultX,
        y: resultY,
        width: 280,
        color: 'default',
        aiType: 'ai-result'
      };

      this.cards.push(textCard);
      return textCard;
    }

    /**
     * 模拟用户手动上传封面图
     */
    uploadCoverImage(cardId, imageUrl) {
      const card = this.cards.find(c => c.id === cardId);
      if (card) {
        card.image = imageUrl;
      }
    }

    /**
     * 模拟七牛云转存完成后的 URL 替换
     * 通过 sourceCardId 定位图片结果卡片
     */
    replaceImageUrlAfterQiniuTransfer(sourceCardId, oldUrl, newUrl) {
      // 查找所有来源于该 AI 提示词卡片的图片结果卡片
      const imageResultCards = this.cards.filter(c => c.sourceCardId === sourceCardId);
      
      imageResultCards.forEach(card => {
        if (card.image === oldUrl) {
          card.image = newUrl;
        }
      });
    }

    /**
     * 模拟资产库的 showCreate 方法
     */
    getAssetPreviewImage(card) {
      return card.image || null;
    }
  }

  /**
   * 测试 1：文本生成保留测试
   * 验证：AI 提示词卡片执行文本生成时，源卡片的所有字段保持不变
   * 
   * 预期结果（未修复代码）：测试通过 - 确认基线行为
   * 预期结果（修复后代码）：测试通过 - 确认无回归
   */
  test('Property 2.1: 文本生成不应修改源卡片的任何字段', () => {
    fc.assert(fc.property(
      fc.record({
        cardId: fc.string({ minLength: 10, maxLength: 20 }),
        promptContent: fc.string({ minLength: 10, maxLength: 200 }),
        textResult: fc.string({ minLength: 10, maxLength: 500 }),
        originalImage: fc.option(fc.webUrl(), { nil: null })
      }),
      
      (testData) => {
        const board = new MockSuperBoard();

        // 创建 AI 提示词卡片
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

        // 记录原始状态
        const originalImage = aiPromptCard.image;
        const originalTitle = aiPromptCard.title;
        const originalContent = aiPromptCard.content;

        // 执行 AI 文本生成
        board.handleAITextResult(aiPromptCard, testData.textResult);

        // 验证源卡片的字段未被修改
        expect(aiPromptCard.image).toBe(originalImage);
        expect(aiPromptCard.title).toBe(originalTitle);
        expect(aiPromptCard.content).toBe(originalContent);

        // 验证创建了文本结果卡片
        const textResultCards = board.cards.filter(c => c.aiType === 'ai-result');
        expect(textResultCards.length).toBe(1);
        expect(textResultCards[0].content).toBe(testData.textResult);
      }
    ), { numRuns: 50, seed: 42 });
  });

  /**
   * 测试 2：手动上传封面图保留测试
   * 验证：用户手动为 AI 提示词卡片上传封面图时，image 字段正确保存
   * 
   * 预期结果（未修复代码）：测试通过
   * 预期结果（修复后代码）：测试通过
   */
  test('Property 2.2: 手动上传封面图应正确保存到 image 字段', () => {
    fc.assert(fc.property(
      fc.record({
        cardId: fc.string({ minLength: 10, maxLength: 20 }),
        promptContent: fc.string({ minLength: 10, maxLength: 200 }),
        coverImageUrl: fc.webUrl()
      }),
      
      (testData) => {
        const board = new MockSuperBoard();

        // 创建 AI 提示词卡片（初始无封面图）
        const aiPromptCard = {
          id: testData.cardId,
          title: 'AI 提示词',
          content: testData.promptContent,
          aiType: 'ai-prompt',
          aiStatus: 'draft',
          image: null,
          x: 100,
          y: 100
        };

        board.cards.push(aiPromptCard);

        // 用户手动上传封面图
        board.uploadCoverImage(testData.cardId, testData.coverImageUrl);

        // 验证封面图正确保存
        expect(aiPromptCard.image).toBe(testData.coverImageUrl);

        // 验证资产库预览显示封面图
        const previewImage = board.getAssetPreviewImage(aiPromptCard);
        expect(previewImage).toBe(testData.coverImageUrl);
      }
    ), { numRuns: 30, seed: 42 });
  });

  /**
   * 测试 3：图片结果卡片创建保留测试
   * 验证：图片结果卡片被创建时，图片 URL 正确保存到结果卡片的 image 字段，并记录 sourceCardId
   * 
   * 预期结果（未修复代码）：测试通过
   * 预期结果（修复后代码）：测试通过
   */
  test('Property 2.3: 图片结果卡片应正确保存图片 URL 和 sourceCardId', () => {
    fc.assert(fc.property(
      fc.record({
        cardId: fc.string({ minLength: 10, maxLength: 20 }),
        imageUrl: fc.webUrl()
      }),
      
      (testData) => {
        const board = new MockSuperBoard();

        // 创建 AI 提示词卡片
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

        // 执行 AI 生图（会创建图片结果卡片）
        board.handleAIImageResult(aiPromptCard, 'image', testData.imageUrl);

        // 验证图片结果卡片正确创建
        const imageResultCards = board.cards.filter(c => c.sourceCardId === testData.cardId);
        expect(imageResultCards.length).toBe(1);

        const imageResultCard = imageResultCards[0];
        
        // 验证图片 URL 正确保存
        expect(imageResultCard.image).toBe(testData.imageUrl);
        
        // 验证 sourceCardId 正确记录
        expect(imageResultCard.sourceCardId).toBe(testData.cardId);
      }
    ), { numRuns: 30, seed: 42 });
  });

  /**
   * 测试 4：七牛云转存保留测试
   * 验证：七牛云转存完成后，通过 sourceCardId 精准替换图片结果卡片中的临时 URL
   * 
   * 预期结果（未修复代码）：测试通过
   * 预期结果（修复后代码）：测试通过
   */
  test('Property 2.4: 七牛云转存应通过 sourceCardId 精准替换图片结果卡片的 URL', () => {
    fc.assert(fc.property(
      fc.record({
        cardId: fc.string({ minLength: 10, maxLength: 20 }),
        tempImageUrl: fc.webUrl(),
        qiniuImageUrl: fc.webUrl()
      }),
      
      (testData) => {
        const board = new MockSuperBoard();

        // 创建 AI 提示词卡片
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

        // 执行 AI 生图（返回临时 URL）
        board.handleAIImageResult(aiPromptCard, 'image', testData.tempImageUrl);

        // 获取图片结果卡片
        const imageResultCards = board.cards.filter(c => c.sourceCardId === testData.cardId);
        expect(imageResultCards.length).toBe(1);
        expect(imageResultCards[0].image).toBe(testData.tempImageUrl);

        // 模拟七牛云转存完成，替换 URL
        board.replaceImageUrlAfterQiniuTransfer(testData.cardId, testData.tempImageUrl, testData.qiniuImageUrl);

        // 验证图片结果卡片的 URL 被正确替换
        expect(imageResultCards[0].image).toBe(testData.qiniuImageUrl);

        // 验证源 AI 提示词卡片不受影响（修复后应该保持 null）
        // 注意：未修复的代码中，源卡片的 image 字段会被污染，但七牛云转存不依赖它
        // 这个测试验证七牛云转存功能本身不受修复影响
      }
    ), { numRuns: 30, seed: 42 });
  });

  /**
   * 测试 5：图片结果卡片资产库预览保留测试
   * 验证：用户将图片结果卡片加入资产库时，正确读取图片结果卡片的 image 字段作为预览图
   * 
   * 预期结果（未修复代码）：测试通过
   * 预期结果（修复后代码）：测试通过
   */
  test('Property 2.5: 图片结果卡片的资产库预览应显示图片', () => {
    fc.assert(fc.property(
      fc.record({
        cardId: fc.string({ minLength: 10, maxLength: 20 }),
        imageUrl: fc.webUrl()
      }),
      
      (testData) => {
        const board = new MockSuperBoard();

        // 创建 AI 提示词卡片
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

        // 执行 AI 生图
        board.handleAIImageResult(aiPromptCard, 'image', testData.imageUrl);

        // 获取图片结果卡片
        const imageResultCards = board.cards.filter(c => c.sourceCardId === testData.cardId);
        expect(imageResultCards.length).toBe(1);

        const imageResultCard = imageResultCards[0];

        // 模拟用户右键图片结果卡片选择"加入资产库"
        const previewImage = board.getAssetPreviewImage(imageResultCard);

        // 验证预览图显示图片结果卡片的图片
        expect(previewImage).toBe(testData.imageUrl);
      }
    ), { numRuns: 30, seed: 42 });
  });

  /**
   * 测试 6：多图生成后七牛云转存保留测试
   * 验证：多图生成后，七牛云转存能正确替换所有图片结果卡片的 URL
   */
  test('Property 2.6: 多图生成后七牛云转存应正确替换所有图片结果卡片的 URL', () => {
    fc.assert(fc.property(
      fc.record({
        cardId: fc.string({ minLength: 10, maxLength: 20 }),
        tempImageUrls: fc.array(fc.webUrl(), { minLength: 2, maxLength: 4 }),
        qiniuImageUrls: fc.array(fc.webUrl(), { minLength: 2, maxLength: 4 })
      }).filter(data => data.tempImageUrls.length === data.qiniuImageUrls.length),
      
      (testData) => {
        const board = new MockSuperBoard();

        // 创建 AI 提示词卡片
        const aiPromptCard = {
          id: testData.cardId,
          title: 'AI 提示词',
          content: '生成多张图片',
          aiType: 'ai-prompt',
          aiStatus: 'draft',
          image: null,
          x: 100,
          y: 100
        };

        board.cards.push(aiPromptCard);

        // 执行 AI 多图生成（返回临时 URL）
        board.handleAIImageResult(aiPromptCard, 'images', testData.tempImageUrls);

        // 获取所有图片结果卡片
        const imageResultCards = board.cards.filter(c => c.sourceCardId === testData.cardId);
        expect(imageResultCards.length).toBe(testData.tempImageUrls.length);

        // 模拟七牛云转存完成，逐个替换 URL
        testData.tempImageUrls.forEach((tempUrl, index) => {
          board.replaceImageUrlAfterQiniuTransfer(testData.cardId, tempUrl, testData.qiniuImageUrls[index]);
        });

        // 验证所有图片结果卡片的 URL 都被正确替换
        imageResultCards.forEach((card, index) => {
          expect(card.image).toBe(testData.qiniuImageUrls[index]);
        });
      }
    ), { numRuns: 20, seed: 42 });
  });

  /**
   * 测试 7：边缘情况 - 文本生成后手动上传封面图
   * 验证：AI 提示词卡片执行文本生成后，用户仍然可以手动上传封面图
   */
  test('Property 2.7: 文本生成后应仍可手动上传封面图', () => {
    fc.assert(fc.property(
      fc.record({
        cardId: fc.string({ minLength: 10, maxLength: 20 }),
        textResult: fc.string({ minLength: 10, maxLength: 500 }),
        coverImageUrl: fc.webUrl()
      }),
      
      (testData) => {
        const board = new MockSuperBoard();

        // 创建 AI 提示词卡片
        const aiPromptCard = {
          id: testData.cardId,
          title: 'AI 提示词',
          content: '生成文本',
          aiType: 'ai-prompt',
          aiStatus: 'draft',
          image: null,
          x: 100,
          y: 100
        };

        board.cards.push(aiPromptCard);

        // 执行 AI 文本生成
        board.handleAITextResult(aiPromptCard, testData.textResult);

        // 验证源卡片的 image 字段仍然是 null
        expect(aiPromptCard.image).toBeNull();

        // 用户手动上传封面图
        board.uploadCoverImage(testData.cardId, testData.coverImageUrl);

        // 验证封面图正确保存
        expect(aiPromptCard.image).toBe(testData.coverImageUrl);
      }
    ), { numRuns: 20, seed: 42 });
  });
});
