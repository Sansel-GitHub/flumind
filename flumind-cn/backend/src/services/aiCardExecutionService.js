/**
 * @module aiCardExecutionService.js
 * @description AI 卡片执行服务
 *   1. AI 卡片执行的核心调度器：路由判断 + 执行
 *   2. 集成智能上下文检索
 *   3. 智谱/硅基流动/即梦的调用分发
 *   4. 所有 AI 配置从 aiCapabilities 注册表读取
 * @入口 executeAICard()
 * @核心能力 根据卡片类型和上游内容自动路由到正确的 AI 服务
 */

const { Board, AIExecutionHistory } = require('../models');
const contextService = require('./contextService');
const { createAIError } = require('../middlewares/aiErrorHandler');
const {
  getProviderConfig,
  getProviderModel,
  getProviderEndpoint,
  getTextToImageKeywords,
  getVisionKeywords
} = require('../config/aiCapabilities');

class AICardExecutionService {
  constructor() {
    this.maxContextLength = parseInt(process.env.MAX_AI_CONTEXT_LENGTH) || 4000;
    this.enableContextMemory = process.env.ENABLE_CONTEXT_MEMORY !== 'false';
  }

  /**

    return lines.join('\n');
  }

  /**
   * 执行 AI 卡片
   * @param {string} boardId - 画板ID
   * @param {string} cardId - 卡片ID
   * @param {string} userId - 用户ID
   * @param {Object} options - 执行选项
   * @returns {Promise<Object>} 执行结果
   */
  async executeAICard(boardId, cardId, userId, options = {}) {
    const {
      prompt = null,
      context = {},
      includeMemory = this.enableContextMemory,
      includeRelationships = true,
      cardSnapshot = null,
      boardSnapshot = null,
      inlineImages = null,
      upstreamTextContents = null  // 前端传来的上游文字卡片内容
    } = options;

    let board;
    let executionStartTime = Date.now();

    try {
      // 1. 获取画板和验证权限
      board = await Board.findOne({
        where: { id: boardId, userId }
      });

      if (!board) {
        throw createAIError.aiCardExecution('画板不存在或无权限访问', cardId, boardId);
      }

      console.log(`[AI] executeAICard 入口: cardId=${cardId}, cardSnapshot.aiType=${cardSnapshot?.aiType}, cardSnapshot:`, JSON.stringify(cardSnapshot, null, 2).substring(0, 300));

      // 2. 获取并验证 AI 卡片
      // 优先使用数据库中的卡片，如果数据库中没有 aiType（未同步），则用前端快照补充
      let card = board.data.cards?.find(c => c.id === cardId);
      if (!card) {
        // 如果前端传了快照，用快照在数据库中创建/更新卡片
        if (cardSnapshot?.aiType) {
          console.log(`[AI] 数据库中未找到卡片 ${cardId}，使用前端快照`);
          // 把前端快照合并进 board.data.cards，并同步到数据库
          const cards = [...(board.data.cards || []), { ...cardSnapshot }];
          if (boardSnapshot?.cards) {
            // 用前端完整快照替换（更可靠）
            board.data = { ...board.data, cards: boardSnapshot.cards, connections: boardSnapshot.connections || board.data.connections };
          } else {
            board.data = { ...board.data, cards };
          }
          board.changed('data', true);
          await board.save();
          card = board.data.cards?.find(c => c.id === cardId);
        }
        if (!card) {
          throw createAIError.aiCardExecution('卡片不存在', cardId, boardId);
        }
      }

      if (!card.aiType) {
        // 数据库中卡片存在但 aiType 丢失，用前端快照修复
        if (cardSnapshot?.aiType) {
          console.log(`[AI] 卡片 ${cardId} 的 aiType 丢失，从前端快照恢复`);
          const cards = board.data.cards.map(c =>
            c.id === cardId ? { ...c, ...cardSnapshot } : c
          );
          board.data = { ...board.data, cards };
          board.changed('data', true);
          await board.save();
          card = board.data.cards.find(c => c.id === cardId);
        } else {
          throw createAIError.aiCardExecution('不是 AI 卡片', cardId, boardId);
        }
      }

      // 如果前端传了完整画板快照，用它更新数据库（确保连接关系最新）
      if (boardSnapshot?.cards && boardSnapshot.cards.length > 0) {
        board.data = { ...board.data, cards: boardSnapshot.cards, connections: boardSnapshot.connections || board.data.connections };
        board.changed('data', true);
        await board.save();
        // 重新获取最新卡片
        card = board.data.cards.find(c => c.id === cardId);
      }

      // 工作流卡片：用前端快照里的 workflowInputs 覆盖数据库中的值
      // 原因：用户在前端填写的字段（产品名称等）只存在于 cardSnapshot，数据库可能是旧值或空值
      console.log(`[AI Workflow] card.aiType: ${card?.aiType}, cardSnapshot?.aiConfig?.workflowInputs:`, cardSnapshot?.aiConfig?.workflowInputs);
      if (card?.aiType === 'ai-workflow' && cardSnapshot?.aiConfig?.workflowInputs) {
        card = {
          ...card,
          aiConfig: {
            ...card.aiConfig,
            workflowInputs: {
              ...(card.aiConfig?.workflowInputs || {}),
              ...cardSnapshot.aiConfig.workflowInputs
            }
          }
        };
        console.log(`[AI Workflow] 已从前端快照合并 workflowInputs:`, Object.keys(cardSnapshot.aiConfig.workflowInputs));
        console.log(`[AI Workflow] 合并后的 workflowInputs:`, JSON.stringify(card.aiConfig.workflowInputs, null, 2));
      }

      // 3. 检查卡片是否可以执行
      const canExecute = board.canExecuteAICard(cardId);
      if (!canExecute.canExecute) {
        throw createAIError.aiCardExecution(canExecute.reason, cardId, boardId);
      }

      // 4. 设置卡片为执行状态
      await board.setAICardExecuting(cardId);

      // 4. 构建执行提示词
      const executionPrompt = prompt || card.content || card.title;
      if (!executionPrompt || executionPrompt.trim() === '') {
        throw createAIError.aiCardExecution('提示词内容不能为空', cardId, boardId);
      }

      // 7. 检测多模态模式：优先使用前端传来的 inlineImages（支持 blob/base64）
      let multimodalInfo;
      const wsService = require('./websocketService');
      const aiLog = (level, step, content) => wsService.sendAILog(userId, level, step, content);

      // 创建 debug 上下文（始终推送结构化调试数据）
      const debugCtx = {
        executionId: `exec_${Date.now()}_${cardId.substring(0, 5)}`,
        seq: 0,
        enabled: true,
        push(phase, payload) {
          if (!this.enabled) return;
          this.seq++;
          wsService.sendAIDebugLog(userId, this.executionId, phase, payload, this.seq);
        }
      };

      // debug: init 阶段
      debugCtx.push('init', {
        cardId,
        boardId,
        cardTitle: card.title || card.content?.substring(0, 30) || '',
        prompt: executionPrompt,
        hasInlineImages: !!(inlineImages && inlineImages.length > 0),
        inlineImageCount: inlineImages ? inlineImages.length : 0
      });

      console.log(`[AI] inlineImages 收到: ${inlineImages ? inlineImages.length : 0} 张`);
      aiLog('info', '初始化', `收到执行请求，prompt: ${executionPrompt.substring(0, 80)}`);
      if (inlineImages && inlineImages.length > 0) {
        console.log(`🖼️ 使用前端内联图片，数量: ${inlineImages.length}`);
        debugCtx.push('path', { result: '图片输入', targetService: '多模态', reason: { imageCount: inlineImages.length } });
        inlineImages.forEach((img, i) => {
          if (img.base64) {
            console.log(`  图片[${i}]: base64, mimeType=${img.mimeType}, 大小约${Math.round(img.base64.length * 0.75 / 1024)}KB`);
          } else if (img.url) {
            console.log(`  图片[${i}]: url=${img.url.substring(0, 60)}`);
          }
        });
        const promptLower = executionPrompt.toLowerCase();
        const visionOnlyKeywords = [
          '分析图片', '识别图片', '分析这张图片', '识别这张图片', '倒推这张图片',
          '倒推提示词', '描述这张图片', '描述图',
          '图片提示词', '这张图的提示词', '图的提示词'
        ];
        const isVisionMode = visionOnlyKeywords.some(kw => promptLower.includes(kw))
          || (promptLower.includes('图片') && promptLower.includes('提示词'));
        multimodalInfo = {
          isMultimodal: true,
          images: inlineImages,
          hasImageOutput: !isVisionMode,
          upstreamTextContents: upstreamTextContents || []
        };
      } else {
        multimodalInfo = this.detectMultimodalMode(cardId, board.data, card.aiConfig);
        if (!multimodalInfo.isMultimodal && boardSnapshot) {
          const blobImages = this.checkBlobImages(cardId, boardSnapshot);
          if (blobImages > 0) {
            console.warn(`[AI] 检测到 ${blobImages} 张 blob URL 图片，但前端未传 inlineImages，图片识别可能失败`);
          }
        }
      }

      if (multimodalInfo.isMultimodal) {
        console.log(`🖼️ 检测到多模态输入，上游图片数: ${multimodalInfo.images.length}，图片输出: ${multimodalInfo.hasImageOutput}`);
        debugCtx.push('path', {
          result: multimodalInfo.hasImageOutput ? '图生图' : '图像识别',
          targetService: multimodalInfo.hasImageOutput ? '即梦图生图' : 'Vision',
          reason: { imageCount: multimodalInfo.images.length, hasImageOutput: multimodalInfo.hasImageOutput }
        });
      } else {
        debugCtx.push('path', { result: '文生文', targetService: 'Dify/智谱', reason: { isTextOnly: true } });
      }

      const isImagePath = multimodalInfo.isMultimodal || this.isTextToImagePrompt(executionPrompt);
      let enhancedContext;

      if (isImagePath) {
        const nodeAnalysis = includeRelationships ? this.analyzeNodeRelationships(cardId, board.data) : null;
        enhancedContext = {
          ...context,
          userId: board.userId,
          boardId: board.id,
          cardId,
          scenario: board.data.contextConfig?.scenario || 'general',
          nodeAnalysis,
          relatedMemory: [],
          qualityScore: 0
        };
        console.log(`🚀 开始执行 AI 卡片（图片路径，跳过重度上下文）: ${cardId}`);
      } else {
        enhancedContext = await this.collectEnhancedContext(board, cardId, context, { includeMemory, includeRelationships });
        console.log(`🚀 开始执行 AI 卡片: ${cardId}`);
      }

      // debug: context 阶段
      debugCtx.push('context', {
        skippedHeavyContext: isImagePath,
        nodeAnalysis: enhancedContext.nodeAnalysis ? {
          contextSummary: enhancedContext.nodeAnalysis.contextSummary || '',
          parents: (enhancedContext.nodeAnalysis.relatedNodes?.parents || []).map(p => ({
            id: p.id, title: p.title, contentPreview: (p.content || '').substring(0, 100)
          })),
          children: (enhancedContext.nodeAnalysis.relatedNodes?.children || []).map(c => ({
            id: c.id, title: c.title
          })),
          siblings: (enhancedContext.nodeAnalysis.relatedNodes?.siblings || []).map(s => ({
            id: s.id, title: s.title
          })),
          depth: enhancedContext.nodeAnalysis.pathAnalysis?.maxDepth || 0,
          isRoot: enhancedContext.nodeAnalysis.relationships?.isRootNode || false,
          isLeaf: enhancedContext.nodeAnalysis.relationships?.isLeafNode || false
        } : null,
        memory: {
          items: (enhancedContext.relatedMemory || []).map(m => ({
            text: (m.text || m.content_text || m.contentText || '').substring(0, 100),
            similarity: m.similarity || 0,
            searchType: m.searchType || 'content'
          })),
          totalFound: (enhancedContext.relatedMemory || []).length
        },
        qualityScore: enhancedContext.qualityScore || 0,
        upstreamTexts: (multimodalInfo.upstreamTextContents || []).map(t => t.substring(0, 200))
      });

      // 8. 调用 AI（支持多模态）
      enhancedContext.cardId = cardId;
      enhancedContext.boardId = boardId;
      enhancedContext._debugCtx = debugCtx;
      const difyResult = await this.callDifyWithContext(
        executionPrompt,
        enhancedContext,
        card.aiConfig,
        multimodalInfo
      );

      // 9. 更新卡片结果
      const executionTime = Date.now() - executionStartTime;
      await board.updateAICardResult(cardId, difyResult.answer, {
        tokensUsed: difyResult.metadata?.usage?.total_tokens || 0,
        executionTime,
        model: difyResult.metadata?.model,
        resultType: difyResult.resultType || 'text'
      });

      // 9. 记录执行历史
      await this.recordExecutionHistory({
        boardId,
        cardId,
        promptText: executionPrompt,
        resultText: difyResult.answer,
        modelName: difyResult.metadata?.model,
        tokensUsed: difyResult.metadata?.usage?.total_tokens || 0,
        executionTime,
        status: 'completed',
        metadata: {
          contextLength: JSON.stringify(enhancedContext).length,
          memoryItemsUsed: enhancedContext.relatedMemory?.length || 0,
          relationshipsAnalyzed: !!enhancedContext.nodeAnalysis
        }
      });

      // 10. 更新上下文记忆（异步执行，不阻塞响应）
      if (this.enableContextMemory) {
        this.updateContextMemoryAsync(board, cardId, executionPrompt, difyResult.answer);
      }

      console.log(`✅ AI 卡片执行成功: ${cardId}`, {
        executionTime: `${executionTime}ms`,
        tokensUsed: difyResult.metadata?.usage?.total_tokens || 0,
        resultLength: difyResult.answer.length
      });

      // debug: complete 阶段
      debugCtx.push('complete', {
        totalDuration: executionTime,
        resultType: difyResult.resultType || 'text',
        resultSummary: difyResult.resultType === 'image' || difyResult.resultType === 'images'
          ? `生成 ${Array.isArray(difyResult.answer) ? difyResult.answer.length : 1} 张图片`
          : `文本 ${typeof difyResult.answer === 'string' ? difyResult.answer.length : 0} 字`,
        tokensUsed: difyResult.metadata?.usage?.total_tokens || 0
      });

      return {
        success: true,
        result: difyResult.answer,
        resultType: difyResult.resultType || 'text',
        metadata: {
          executionTime,
          tokensUsed: difyResult.metadata?.usage?.total_tokens || 0,
          model: difyResult.metadata?.model,
          multimodal: difyResult.metadata?.multimodal || false,
          contextEnhanced: true,
          memoryItemsUsed: enhancedContext.relatedMemory?.length || 0
        }
      };

    } catch (error) {
      const executionTime = Date.now() - executionStartTime;
      
      console.error(`❌ AI 卡片执行失败: ${cardId}`, error);

      // debug: error 阶段
      if (typeof debugCtx !== 'undefined') {
        debugCtx.push('error', {
          stage: 'execution',
          errorType: error.code || 'UNKNOWN',
          message: error.message,
          statusCode: error.statusCode || 500
        });
      }

      // 设置卡片错误状态
      if (board) {
        try {
          await board.setAICardError(cardId, error);
        } catch (updateError) {
          console.error('更新卡片错误状态失败:', updateError);
        }
      }

      // 记录失败的执行历史
      try {
        await this.recordExecutionHistory({
          boardId,
          cardId,
          promptText: prompt || 'unknown',
          status: 'failed',
          errorMessage: error.message,
          executionTime,
          metadata: { failureReason: error.code || 'unknown' }
        });
      } catch (historyError) {
        console.error('记录执行历史失败:', historyError);
      }

      throw error;
    }
  }

  /**
   * 收集增强的上下文
   * @param {Object} board - 画板对象
   * @param {string} cardId - 卡片ID
   * @param {Object} baseContext - 基础上下文
   * @param {Object} options - 选项
   * @returns {Promise<Object>} 增强的上下文
   */
  async collectEnhancedContext(board, cardId, baseContext, options = {}) {
    const { includeMemory, includeRelationships } = options;

    try {
      // 1. 分析节点关系（增强版）
      let nodeAnalysis = null;
      if (includeRelationships) {
        nodeAnalysis = this.analyzeNodeRelationships(cardId, board.data);
        
        // 增强节点分析：添加深度分析和路径分析
        if (nodeAnalysis) {
          nodeAnalysis.pathAnalysis = this.analyzeNodePaths(cardId, board.data);
          nodeAnalysis.semanticAnalysis = this.analyzeSemanticRelationships(cardId, board.data);
        }
      }

      // 2. 构建基础上下文
      const context = {
        ...baseContext,
        userId: board.userId,
        boardId: board.id,
        cardId,
        scenario: board.data.contextConfig?.scenario || 'general',
        nodeAnalysis
      };

      // 3. 添加相关记忆（增强版）
      if (includeMemory) {
        try {
          const card = board.data.cards.find(c => c.id === cardId);
          const queryText = `${card.title || ''} ${card.content || ''}`.trim();
          
          if (queryText) {
            // 多层次记忆搜索
            const relatedMemory = await this.searchMultiLevelMemory(
              board.id,
              queryText,
              nodeAnalysis,
              { limit: 5, minSimilarity: 0.6 }
            );
            
            context.relatedMemory = relatedMemory;
          }
        } catch (memoryError) {
          console.warn('获取相关记忆失败:', memoryError.message);
          context.relatedMemory = [];
        }
      }

      // 4. 增强上下文（集成历史和关系）
      const enhancedContext = await contextService.enhanceContextWithMemory(
        context,
        board.id,
        { 
          includeHistory: includeMemory, 
          maxHistoryItems: 3,
          includeRelated: true,
          nodeAnalysis: nodeAnalysis
        }
      );

      // 5. 添加上下文质量评估
      enhancedContext.qualityScore = this.assessContextQuality(enhancedContext);

      console.log(`🧠 增强上下文收集完成: ${cardId}`, {
        memoryItems: enhancedContext.relatedMemory?.length || 0,
        nodeDepth: nodeAnalysis?.pathAnalysis?.maxDepth || 0,
        qualityScore: enhancedContext.qualityScore
      });

      return enhancedContext;

    } catch (error) {
      console.warn('收集增强上下文失败，使用基础上下文:', error.message);
      return {
        ...baseContext,
        userId: board.userId,
        boardId: board.id,
        cardId,
        scenario: 'general'
      };
    }
  }

  /**
   * 判断提示词是否为文生图场景
   * @param {string} prompt - 用户提示词
   * @returns {boolean}
   */
  isTextToImagePrompt(prompt) {
    const keywords = [
      '生图', '出图', '画图', '绘图', '作图', '做图',
      '生成图', '生成图片', '图片生成', '生成一张', '生成一幅',
      '做这个', '做一个', '做一张', '做一幅', '帮我做',
      '海报', '生成海报', '设计图', '概念图', '效果图', '渲染图',
      '字体设计', '排版设计', '视觉设计', '平面设计',
      'ip设计', 'ip形象', '角色设计', '吉祥物', '卡通形象', '品牌设计',
      'logo设计', '插画', '插图', '手绘', '漫画', '3d插画',
      'generate image', 'create image', 'draw', 'poster',
      'ip design', 'character design', 'mascot', 'illustration', 'logo design'
    ];
    return keywords.some(kw => prompt.toLowerCase().includes(kw));
  }

  /**
   * 检查上游是否有 blob URL 图片（用于诊断前端未传 inlineImages 的情况）
   */
  checkBlobImages(cardId, boardData) {
    const { cards = [], connections = [] } = boardData;
    const incomingConns = connections.filter(conn => conn.to === cardId);
    let count = 0;
    for (const conn of incomingConns) {
      const upstreamCard = cards.find(c => c.id === conn.from);
      if (upstreamCard?.image && (upstreamCard.image.startsWith('blob:') || upstreamCard.image.startsWith('data:'))) {
        count++;
      }
    }
    return count;
  }

  /**
   * 收集上游连接卡片中的图片
   * @param {string} cardId - 当前卡片ID
   * @param {Object} boardData - 画板数据
   * @returns {Array} 图片数组 [{ url, cardTitle }]
   */
  collectUpstreamImages(cardId, boardData) {
    const { cards = [], connections = [] } = boardData;
    const images = [];

    // 找到所有指向当前卡片的连接（上游卡片）
    const incomingConns = connections.filter(conn => conn.to === cardId);

    // 收集上游图片卡片
    const upstreamImageCards = [];
    for (const conn of incomingConns) {
      const upstreamCard = cards.find(c => c.id === conn.from);
      if (upstreamCard && upstreamCard.image) {
        const imgUrl = upstreamCard.image;
        // 过滤掉 blob URL 和 data URL（后端无法访问，应由前端转成 base64 通过 inlineImages 传来）
        if (imgUrl.startsWith('blob:') || imgUrl.startsWith('data:')) {
          console.warn(`[AI] 跳过 blob/data URL 图片（应由前端转 base64）: ${imgUrl.substring(0, 40)}`);
          continue;
        }
        upstreamImageCards.push(upstreamCard);
      }
    }

    // 按画布位置排序（左→右，上→下），确保多图顺序与空间布局一致
    upstreamImageCards.sort((a, b) => (a.x !== b.x) ? a.x - b.x : a.y - b.y);

    for (const card of upstreamImageCards) {
      images.push({
        url: card.image,
        cardTitle: card.title || '图片卡片'
      });
    }

    return images;
  }

  /**
   * 判断是否需要多模态处理
   * @param {string} cardId - 卡片ID
   * @param {Object} boardData - 画板数据
   * @param {Object} aiConfig - AI 配置（包含 outputType）
   * @returns {Object} { isMultimodal, images, hasImageOutput, outputType }
   */
  detectMultimodalMode(cardId, boardData, aiConfig = {}) {
    const { cards = [], connections = [] } = boardData;
    const currentCard = cards.find(c => c.id === cardId);

    const outputType = aiConfig?.outputType || 'auto';
    console.log(`[AI Card] detectMultimodalMode: outputType=${outputType}`);

    const images = this.collectUpstreamImages(cardId, boardData);

    const incomingConns = connections.filter(conn => conn.to === cardId);
    const upstreamTextCards = [];
    for (const conn of incomingConns) {
      const upstreamCard = cards.find(c => c.id === conn.from);
      if (upstreamCard && !upstreamCard.image) {
        upstreamTextCards.push(upstreamCard);
      }
    }
    upstreamTextCards.sort((a, b) => (a.x !== b.x) ? a.x - b.x : a.y - b.y);
    const upstreamTextContents = upstreamTextCards
      .map(c => [c.title, c.content].filter(Boolean).join('：'))
      .filter(t => t.trim());

    if (outputType === 'text') {
      console.log('[AI Card] 用户指定输出类型: text → 强制文字输出');
      return {
        isMultimodal: images.length > 0,
        images,
        hasImageOutput: false,
        upstreamTextContents,
        outputType
      };
    }

    if (outputType === 'image') {
      console.log('[AI Card] 用户指定输出类型: image → 强制图片输出');
      return {
        isMultimodal: images.length > 0,
        images,
        hasImageOutput: true,
        upstreamTextContents,
        outputType
      };
    }

    if (outputType === 'vision') {
      console.log('[AI Card] 用户指定输出类型: vision → 图片识别模式');
      return {
        isMultimodal: images.length > 0,
        images,
        hasImageOutput: false,
        upstreamTextContents,
        outputType
      };
    }

    const prompt = (currentCard?.content || currentCard?.title || '').toLowerCase();
    const visionOnlyKeywords = [
      '分析图片', '识别图片',
      '分析这张图片', '识别这张图片', '倒推这张图片',
      '倒推提示词', '描述这张图片', '描述图',
      '图片提示词', '这张图的提示词', '图的提示词'
    ];
    const isVisionMode = visionOnlyKeywords.some(kw => prompt.includes(kw))
      || (prompt.includes('图片') && prompt.includes('提示词'));
    const hasImageOutput = images.length > 0 ? !isVisionMode : false;

    return {
      isMultimodal: images.length > 0,
      images,
      hasImageOutput,
      upstreamTextContents,
      outputType
    };
  }

  /**
   * 调用 Dify API 并传递上下文（支持多模态）
   * @param {string} prompt - 提示词
   * @param {Object} context - 上下文对象
   * @param {Object} aiConfig - AI 配置
   * @param {Object} multimodalInfo - 多模态信息 { isMultimodal, images, hasImageOutput }
   * @returns {Promise<Object>} AI 执行结果
   */
  async callDifyWithContext(prompt, context, aiConfig = {}, multimodalInfo = null) {
    const wsService = require('./websocketService');
    // 提前取出 debugCtx，catch 块也能访问
    const debugCtx = context._debugCtx;
    
    console.log(`[AI Card] callDifyWithContext 开始: cardId=${context.cardId}, boardId=${context.boardId}, prompt=${prompt.substring(0, 50)}`);

    try {

      const upstreamTexts = multimodalInfo?.upstreamTextContents || [];

      let fullPrompt = prompt;
      if (upstreamTexts && upstreamTexts.length > 0) {
        const textPart = upstreamTexts.join('\n\n');
        fullPrompt = `${prompt}\n\n参考文字内容：\n${textPart}`;
        console.log(`[AI Card] 合并上游文字内容: ${textPart.substring(0, 200)}`);
      }

      if (debugCtx) {
        debugCtx.push('prompt', {
          rawPrompt: prompt,
          upstreamTextCount: upstreamTexts.length,
          finalPrompt: fullPrompt.substring(0, 500),
          finalPromptLength: fullPrompt.length
        });
      }

      // 文生图路径：无上游图片，但 prompt 包含图片生成关键词 → 走即梦文生图
      const TEXT_TO_IMAGE_KEYWORDS = [
        '生图', '出图', '画图', '绘图', '作图', '做图',
        '生成图', '生成图片', '图片生成', '生成一张', '生成一幅',
        '做这个', '做一个', '做一张', '做一幅', '帮我做',
        '海报', '生成海报', '设计图', '概念图', '效果图', '渲染图',
        '字体设计', '排版设计', '视觉设计', '平面设计',
        'ip设计', 'ip形象', '角色设计', '吉祥物', '卡通形象', '品牌设计',
        'logo设计', '插画', '插图', '手绘', '漫画', '3d插画',
        'generate image', 'create image', 'draw', 'poster',
        'ip design', 'character design', 'mascot', 'illustration', 'logo design'
      ];
      const promptLowerForT2I = prompt.toLowerCase();
      const outputType = aiConfig?.outputType || 'auto';

      let isTextToImage = false;
      if (outputType === 'image') {
        isTextToImage = true;
        console.log('[AI Card] 用户指定输出类型: image → 强制文生图模式');
      } else if (outputType === 'text') {
        isTextToImage = false;
        console.log('[AI Card] 用户指定输出类型: text → 跳过文生图判断');
      } else {
        isTextToImage = (!multimodalInfo || !multimodalInfo.isMultimodal)
          && (
            TEXT_TO_IMAGE_KEYWORDS.some(kw => promptLowerForT2I.includes(kw))
            || (aiConfig?.imageCount && aiConfig.imageCount > 0)
          );
      }

      if (isTextToImage) {
        console.log('[AI Card] 文生图模式（即梦 t2i）');
        const jimeng = require('./jimengService');
        const imageCount = aiConfig?.imageCount || 1;

        // debug: path + api_request
        if (debugCtx) {
          const matchedKw = TEXT_TO_IMAGE_KEYWORDS.find(kw => promptLowerForT2I.includes(kw));
          debugCtx.push('path', {
            result: 'text_to_image',
            reason: { hasUpstreamImages: false, upstreamImageCount: 0, matchedKeyword: matchedKw || '', isVisionMode: false, isTextToImage: true },
            targetService: 'jimeng_t2i_v40'
          });
          debugCtx.push('api_request', {
            service: 'jimeng', action: 'generateImage',
            params: { req_key: 'jimeng_t2i_v40', prompt: fullPrompt.substring(0, 500), imageCount },
            paramsSize: fullPrompt.length
          });
        }

        const t2iStart = Date.now();
        console.log(`[即梦] 文生图调用参数: cardId=${context.cardId}, userId=${context.userId}, boardId=${context.boardId}`);
        const imageUrls = await jimeng.generateImage(fullPrompt, {
          count: imageCount, userId: context.userId, sourceCardId: context.cardId, boardId: context.boardId,
          onProgress: debugCtx ? (p) => debugCtx.push('poll_progress', p) : undefined,
          onCdnTransfer: debugCtx ? (p) => debugCtx.push('cdn_transfer', p) : undefined
        });

        // debug: api_response
        if (debugCtx) {
          debugCtx.push('api_response', {
            service: 'jimeng', statusCode: 200, duration: Date.now() - t2iStart,
            result: { type: 'image', imageCount: imageUrls.length, imageUrls: imageUrls },
            tokenUsage: null
          });
        }

        return {
          answer: imageUrls,
          resultType: imageUrls.length === 1 ? 'image' : 'images',
          metadata: { model: 'jimeng_t2i_v40', multimodal: false, imageCount: imageUrls.length }
        };
      }

      // 多模态路径：有上游图片
      if (multimodalInfo && multimodalInfo.isMultimodal) {
        const siliconflow = require('./siliconflowService');
        console.log(`[AI Card] 多模态模式，上游图片数: ${multimodalInfo.images.length}`);

        if (multimodalInfo.hasImageOutput) {
          // 图生图模式 → 即梦
          console.log('[AI Card] 图片编辑模式（即梦图生图）');
          const jimeng = require('./jimengService');
          const imageCount = aiConfig?.imageCount || 1;

          // debug: path + api_request
          if (debugCtx) {
            debugCtx.push('path', {
              result: 'image_to_image',
              reason: { hasUpstreamImages: true, upstreamImageCount: multimodalInfo.images.length, upstreamTextCount: multimodalInfo.upstreamTextContents?.length || 0, matchedKeyword: '', isVisionMode: false, isTextToImage: false },
              targetService: 'jimeng_t2i_v40'
            });
            debugCtx.push('api_request', {
              service: 'jimeng', action: 'editImage',
              params: {
                req_key: 'jimeng_t2i_v40', prompt: fullPrompt.substring(0, 500),
                imageCount, referenceImages: multimodalInfo.images.map(img => img.url ? img.url.substring(0, 60) : 'base64')
              },
              paramsSize: fullPrompt.length
            });
          }

          const i2iStart = Date.now();
          console.log(`[即梦] 图生图调用参数: cardId=${context.cardId}, userId=${context.userId}, boardId=${context.boardId}`);
          const imageUrls = await jimeng.editImage(fullPrompt, multimodalInfo.images, {
            count: imageCount, userId: context.userId, sourceCardId: context.cardId, boardId: context.boardId,
            onProgress: debugCtx ? (p) => debugCtx.push('poll_progress', p) : undefined,
            onCdnTransfer: debugCtx ? (p) => debugCtx.push('cdn_transfer', p) : undefined
          });

          // debug: api_response
          if (debugCtx) {
            debugCtx.push('api_response', {
              service: 'jimeng', statusCode: 200, duration: Date.now() - i2iStart,
              result: { type: 'image', imageCount: imageUrls.length, imageUrls: imageUrls },
              tokenUsage: null
            });
          }

          return {
            answer: imageUrls,
            resultType: imageUrls.length === 1 ? 'image' : 'images',
            metadata: { model: 'jimeng_t2i_v40', multimodal: true, imageCount: imageUrls.length }
          };
        } else {
          // Vision 理解模式 → 硅基流动
          console.log('[AI Card] Vision 理解模式');

          // debug: path + api_request
          if (debugCtx) {
            debugCtx.push('path', {
              result: 'vision_analysis',
              reason: { hasUpstreamImages: true, upstreamImageCount: multimodalInfo.images.length, matchedKeyword: '', isVisionMode: true, isTextToImage: false },
              targetService: 'siliconflow_vision'
            });
            debugCtx.push('api_request', {
              service: 'siliconflow', action: 'analyzeImages',
              params: { model: getProviderModel('siliconflow', 'vision'), imageCount: multimodalInfo.images.length, prompt: fullPrompt.substring(0, 500) },
              paramsSize: fullPrompt.length
            });
          }

          const visionStart = Date.now();
          const answer = await siliconflow.analyzeImages(fullPrompt, multimodalInfo.images);

          // debug: api_response
          if (debugCtx) {
            debugCtx.push('api_response', {
              service: 'siliconflow', statusCode: 200, duration: Date.now() - visionStart,
              result: { type: 'text', textLength: answer.length, preview: answer.substring(0, 200) },
              tokenUsage: null
            });
          }

          return {
            answer,
            resultType: 'text',
            metadata: { model: getProviderModel('siliconflow', 'vision'), multimodal: true }
          };
        }
      }

      // 纯文字路径：ai-prompt 普通卡片走硅基流动，Dify 只给工作流卡片（ai-workflow）使用
      // 优先走硅基流动文字对话，降级到智谱 AI
      const sfCfg = getProviderConfig('siliconflow');
      const siliconflowKey = sfCfg.apiKey;
      const isSiliconflowConfigured = siliconflowKey && siliconflowKey.length > 10;

      if (isSiliconflowConfigured) {
        console.log('[AI Card] 纯文字路径 → 硅基流动');

        // debug: path + api_request
        if (debugCtx) {
          debugCtx.push('path', {
            result: 'text_generation',
            reason: { hasUpstreamImages: false, upstreamImageCount: 0, matchedKeyword: '', isVisionMode: false, isTextToImage: false },
            targetService: 'siliconflow'
          });
          debugCtx.push('api_request', {
            service: 'siliconflow', action: 'chatCompletion',
            params: { scenario: context.scenario || 'general', promptLength: fullPrompt.length },
            paramsSize: fullPrompt.length
          });
        }

        const sfStart = Date.now();
        const sfAnswer = await this.callSiliconflowChat(fullPrompt, context);

        if (debugCtx) {
          debugCtx.push('api_response', {
            service: 'siliconflow', statusCode: 200, duration: Date.now() - sfStart,
            result: { type: 'text', textLength: sfAnswer.answer.length, preview: sfAnswer.answer.substring(0, 200) },
            tokenUsage: sfAnswer.metadata?.usage?.total_tokens || null
          });
        }

        return { ...sfAnswer, resultType: 'text' };
      }

      // 降级：硅基流动未配置，使用智谱 AI
      console.log('[AI Card] 硅基流动未配置，降级使用智谱 AI');

      // debug: path + api_request
      if (debugCtx) {
        debugCtx.push('path', {
          result: 'text_generation',
          reason: { hasUpstreamImages: false, upstreamImageCount: 0, matchedKeyword: '', isVisionMode: false, isTextToImage: false },
          targetService: 'zhipu_ai'
        });
        debugCtx.push('api_request', {
          service: 'zhipu', action: 'callZhipuAI',
          params: { model: getProviderModel('zhipu', 'chat'), scenario: context.scenario || 'general', promptLength: fullPrompt.length },
          paramsSize: fullPrompt.length
        });
      }

      const zhipuStart = Date.now();
      const result = await this.callZhipuAI(fullPrompt, context);

      // debug: api_response
      if (debugCtx) {
        debugCtx.push('api_response', {
          service: 'zhipu', statusCode: 200, duration: Date.now() - zhipuStart,
          result: { type: 'text', textLength: (result.answer || '').length, preview: (result.answer || '').substring(0, 200) },
          tokenUsage: result.metadata?.usage?.total_tokens || null
        });
      }

      // stream_end 已在 callZhipuAI 内部推送，此处不再重复
      return { ...result, resultType: 'text' };

    } catch (error) {
      if (debugCtx) debugCtx.push('error', { stage: 'callDifyWithContext', message: error.message, errorType: error.constructor?.name || 'Error' });
      console.error('AI API 调用失败:', error);
      throw createAIError.difyAPI(
        `AI API 调用失败: ${error.message}`,
        error,
        error.statusCode || 500
      );
    }
  }

  /**
   * 调用智谱 AI（流式输出，边生成边通过 WebSocket 推送 token）
   * @param {string} prompt - 完整提示词
   * @param {Object} context - 上下文（需含 userId）
   * @returns {Promise<Object>} 执行结果
   */
  async callZhipuAI(prompt, context) {
    const axios = require('axios');
    const zhipuCfg = getProviderConfig('zhipu');
    const apiKey = zhipuCfg.apiKey;
    const endpoint = zhipuCfg.endpoint;
    const model = getProviderModel('zhipu', 'chat');
    const wsService = require('./websocketService');
    const userId = context?.userId;

    if (!apiKey) {
      throw new Error('智谱 AI API Key 未配置，请检查 ZHIPU_API_KEY 环境变量');
    }

    const axiosResponse = await axios.post(endpoint, {
      model,
      messages: [
        { role: 'system', content: 'You are a helpful AI assistant for Flumind, a mind mapping tool. Respond in the same language as the user.' },
        { role: 'user', content: prompt }
      ],
      max_tokens: zhipuCfg.defaults.maxTokens,
      temperature: zhipuCfg.defaults.temperature,
      stream: true
    }, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      responseType: 'stream',
      timeout: zhipuCfg.defaults.timeout
    });

    let fullAnswer = '';
    let usage = {};
    let buffer = '';

    // 通知前端开始流式输出
    if (userId) wsService.sendAILog(userId, 'stream_start', '流式输出', '');

    await new Promise((resolve, reject) => {
      axiosResponse.data.on('data', (chunk) => {
        buffer += chunk.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop(); // 最后一行可能不完整，留到下次

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const raw = line.slice(6).trim();
          if (raw === '[DONE]') continue;
          try {
            const parsed = JSON.parse(raw);
            const delta = parsed.choices?.[0]?.delta?.content || '';
            if (delta) {
              fullAnswer += delta;
              if (userId) wsService.sendAILog(userId, 'stream_token', '流式输出', delta);
            }
            if (parsed.usage) usage = parsed.usage;
          } catch (e) { /* 忽略解析失败的行 */ }
        }
      });
      axiosResponse.data.on('end', resolve);
      axiosResponse.data.on('error', reject);
    });

    // 通知前端流式输出结束
    if (userId) wsService.sendAILog(userId, 'stream_end', '流式输出', fullAnswer);

    return {
      answer: fullAnswer,
      metadata: {
        model,
        usage: {
          total_tokens: usage.total_tokens || 0,
          prompt_tokens: usage.prompt_tokens || 0,
          completion_tokens: usage.completion_tokens || 0
        }
      }
    };
  }

  /**
   * 调用硅基流动文字对话（流式输出，边生成边通过 WebSocket 推送 token）
   * 用于 ai-prompt 普通卡片的纯文字路径
   * @param {string} prompt - 完整提示词
   * @param {Object} context - 上下文（需含 userId）
   * @returns {Promise<Object>} 执行结果
   */
  async callSiliconflowChat(prompt, context) {
    const axios = require('axios');
    const wsService = require('./websocketService');
    const userId = context?.userId;

    const sfCfg = getProviderConfig('siliconflow');
    const apiKey = sfCfg.apiKey;
    const baseUrl = sfCfg.endpoint;
    const model = getProviderModel('siliconflow', 'chat');

    if (!apiKey) {
      throw new Error('SILICONFLOW_API_KEY 未配置');
    }

    const axiosResponse = await axios.post(`${baseUrl}/chat/completions`, {
      model,
      messages: [
        { role: 'system', content: 'You are a helpful AI assistant for Flumind, a mind mapping tool. Respond in the same language as the user.' },
        { role: 'user', content: prompt }
      ],
      max_tokens: sfCfg.defaults.maxTokens,
      temperature: sfCfg.defaults.temperature,
      stream: true
    }, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      responseType: 'stream',
      timeout: sfCfg.defaults.timeout
    });

    let fullAnswer = '';
    let usage = {};
    let buffer = '';

    // 通知前端开始流式输出
    if (userId) wsService.sendAILog(userId, 'stream_start', '流式输出', '');

    await new Promise((resolve, reject) => {
      axiosResponse.data.on('data', (chunk) => {
        buffer += chunk.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop(); // 最后一行可能不完整，留到下次

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const raw = line.slice(6).trim();
          if (raw === '[DONE]') continue;
          try {
            const parsed = JSON.parse(raw);
            const delta = parsed.choices?.[0]?.delta?.content || '';
            if (delta) {
              fullAnswer += delta;
              if (userId) wsService.sendAILog(userId, 'stream_token', '流式输出', delta);
            }
            if (parsed.usage) usage = parsed.usage;
          } catch (e) { /* 忽略解析失败的行 */ }
        }
      });
      axiosResponse.data.on('end', resolve);
      axiosResponse.data.on('error', reject);
    });

    // 通知前端流式输出结束
    if (userId) wsService.sendAILog(userId, 'stream_end', '流式输出', fullAnswer);

    return {
      answer: fullAnswer,
      metadata: {
        model,
        usage: {
          total_tokens: usage.total_tokens || 0,
          prompt_tokens: usage.prompt_tokens || 0,
          completion_tokens: usage.completion_tokens || 0
        }
      }
    };
  }

  /**
   * 用 LLM 把用户简单的图片编辑意图扩写成专业的图像生成提示词
   * 自动补充：构图、光线、质量、负面提示等专业参数
   */
  async _expandImagePrompt(userPrompt) {
    const axios = require('axios');
    const zhipuCfg = getProviderConfig('zhipu');
    const apiKey = zhipuCfg.apiKey;
    if (!apiKey) return userPrompt;

    const systemPrompt = `你是一个专业的 AI 图像生成提示词优化师。
用户会给你一段简单的图片编辑/合成意图描述，你需要将其扩写为适合即梦（Seedream）图像生成模型的专业提示词。

扩写规则：
1. 保留用户的核心意图，不改变主体内容
2. 补充专业图像质量描述：高清、细节丰富、光线自然、真实感强
3. 补充构图建议：主体位置、比例协调
4. 补充负面约束：避免多余肢体、变形、模糊、低质量
5. 如果涉及角色合成，强调：角色比例与场景协调、自然融入背景、无穿帮
6. 输出格式：直接输出扩写后的提示词，不要解释，不要加引号，中文输出`;

    try {
      const response = await axios.post(
        zhipuCfg.endpoint,
        {
          model: getProviderModel('zhipu', 'chat'),
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ],
          max_tokens: 500,
          temperature: 0.5
        },
        {
          headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          timeout: 15000
        }
      );
      const expanded = response.data.choices?.[0]?.message?.content?.trim();
      return expanded || userPrompt;
    } catch (e) {
      console.warn('[AI Card] 提示词扩写失败，使用原始 prompt:', e.message);
      return userPrompt;
    }
  }

  /**
   * 分析节点关系
   * @param {string} cardId - 卡片ID
   * @param {Object} boardData - 画板数据
   * @returns {Object} 节点关系分析
   */
  analyzeNodeRelationships(cardId, boardData) {
    const { cards = [], connections = [] } = boardData;
    
    const currentCard = cards.find(c => c.id === cardId);
    if (!currentCard) return null;

    // 获取连接关系
    const incomingConnections = connections.filter(conn => conn.to === cardId);
    const outgoingConnections = connections.filter(conn => conn.from === cardId);
    
    // 获取相关节点
    const parentNodes = incomingConnections.map(conn => 
      cards.find(c => c.id === conn.from)
    ).filter(Boolean);
    
    const childNodes = outgoingConnections.map(conn => 
      cards.find(c => c.id === conn.to)
    ).filter(Boolean);

    // 获取兄弟节点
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

    // 生成上下文摘要
    const generateSummary = () => {
      const parts = [];
      const nodeType = currentCard.type || currentCard.aiType || '节点';
      parts.push(`当前${nodeType}: ${currentCard.title || '无标题'}`);
      
      if (parentNodes.length > 0) {
        const parentTitles = parentNodes.map(p => p.title || '无标题').join('、');
        parts.push(`来源于: ${parentTitles}`);
      }
      
      if (childNodes.length > 0) {
        const childTitles = childNodes.map(c => c.title || '无标题').join('、');
        parts.push(`连接到: ${childTitles}`);
      }
      
      if (siblingNodes.length > 0) {
        parts.push(`同级节点: ${siblingNodes.length}个`);
      }
      
      return parts.join('；');
    };

    return {
      cardId,
      contextSummary: generateSummary(),
      relationships: {
        hasParents: parentNodes.length > 0,
        hasChildren: childNodes.length > 0,
        hasSiblings: siblingNodes.length > 0,
        parentCount: parentNodes.length,
        childCount: childNodes.length,
        siblingCount: siblingNodes.length,
        isRootNode: parentNodes.length === 0,
        isLeafNode: childNodes.length === 0
      },
      relatedNodes: {
        parents: parentNodes.map(node => ({
          id: node.id,
          title: node.title || '',
          content: node.content || '',  // 上级节点内容，用于"帮我优化这个"类任务
          type: node.type || node.aiType || 'unknown'
        })),
        children: childNodes.map(node => ({
          id: node.id,
          title: node.title || '',
          type: node.type || node.aiType || 'unknown'
        })),
        siblings: siblingNodes.map(node => ({
          id: node.id,
          title: node.title || '',
          type: node.type || node.aiType || 'unknown'
        }))
      }
    };
  }

  /**
   * 分析节点路径
   * @param {string} cardId - 卡片ID
   * @param {Object} boardData - 画板数据
   * @returns {Object} 路径分析结果
   */
  analyzeNodePaths(cardId, boardData) {
    const { cards = [], connections = [] } = boardData;
    
    // 构建图结构
    const graph = new Map();
    cards.forEach(card => {
      graph.set(card.id, { card, incoming: [], outgoing: [] });
    });
    
    connections.forEach(conn => {
      if (graph.has(conn.from) && graph.has(conn.to)) {
        graph.get(conn.from).outgoing.push(conn.to);
        graph.get(conn.to).incoming.push(conn.from);
      }
    });

    // 计算从根节点到当前节点的所有路径
    const findAllPaths = (startId, targetId, visited = new Set()) => {
      if (startId === targetId) return [[targetId]];
      if (visited.has(startId)) return [];
      
      visited.add(startId);
      const paths = [];
      const node = graph.get(startId);
      
      if (node) {
        for (const nextId of node.outgoing) {
          const subPaths = findAllPaths(nextId, targetId, new Set(visited));
          subPaths.forEach(path => {
            paths.push([startId, ...path]);
          });
        }
      }
      
      return paths;
    };

    // 找到所有根节点（没有入度的节点）
    const allRootNodes = [];
    graph.forEach((node, nodeId) => {
      if (node.incoming.length === 0) {
        allRootNodes.push(nodeId);
      }
    });

    // 计算从所有根节点到当前节点的路径
    const allPaths = [];
    const relevantRootNodes = [];
    
    allRootNodes.forEach(rootId => {
      const paths = findAllPaths(rootId, cardId);
      if (paths.length > 0) {
        allPaths.push(...paths);
        if (!relevantRootNodes.find(r => r.id === rootId)) {
          relevantRootNodes.push({
            id: rootId,
            title: graph.get(rootId)?.card?.title || 'Unknown'
          });
        }
      }
    });

    // 如果没有找到路径，说明当前节点本身就是根节点
    if (allPaths.length === 0) {
      allPaths.push([cardId]);
      relevantRootNodes.push({
        id: cardId,
        title: graph.get(cardId)?.card?.title || 'Unknown'
      });
    }

    // 分析路径特征
    const pathLengths = allPaths.map(path => path.length);
    const maxDepth = Math.max(...pathLengths, 0);
    const avgDepth = pathLengths.length > 0 ? pathLengths.reduce((a, b) => a + b, 0) / pathLengths.length : 0;

    // 找到最重要的路径（最短路径）
    const shortestPaths = allPaths.filter(path => path.length === Math.min(...pathLengths));
    
    return {
      allPaths: allPaths.slice(0, 10), // 限制路径数量
      shortestPaths,
      maxDepth,
      avgDepth: Math.round(avgDepth * 10) / 10,
      pathCount: allPaths.length,
      rootNodes: relevantRootNodes
    };
  }

  /**
   * 分析语义关系
   * @param {string} cardId - 卡片ID
   * @param {Object} boardData - 画板数据
   * @returns {Object} 语义分析结果
   */
  analyzeSemanticRelationships(cardId, boardData) {
    const { cards = [], connections = [] } = boardData;
    
    const currentCard = cards.find(c => c.id === cardId);
    if (!currentCard) return null;

    // 获取相关节点
    const incomingConnections = connections.filter(conn => conn.to === cardId);
    const outgoingConnections = connections.filter(conn => conn.from === cardId);
    
    const relatedNodes = [
      ...incomingConnections.map(conn => cards.find(c => c.id === conn.from)),
      ...outgoingConnections.map(conn => cards.find(c => c.id === conn.to))
    ].filter(Boolean);

    // 分析内容相似性（改进的关键词匹配）
    const extractKeywords = (text) => {
      if (!text) return [];
      return text.toLowerCase()
        .replace(/[^\w\s\u4e00-\u9fff]/g, ' ') // 保留中英文字符
        .split(/\s+/)
        .filter(word => word.length > 1) // 过滤单字符
        .filter(word => !['的', '了', '和', '与', '或', '是', '在', '有', '为', '以', 'the', 'and', 'or', 'is', 'in', 'of', 'to', 'a', 'an'].includes(word)) // 过滤停用词
        .slice(0, 10);
    };

    const currentKeywords = extractKeywords(`${currentCard.title || ''} ${currentCard.content || ''}`);
    
    const semanticConnections = relatedNodes.map(node => {
      const nodeKeywords = extractKeywords(`${node.title || ''} ${node.content || ''}`);
      const commonKeywords = currentKeywords.filter(kw => nodeKeywords.includes(kw));
      const similarity = commonKeywords.length / Math.max(currentKeywords.length, nodeKeywords.length, 1);
      
      return {
        nodeId: node.id,
        title: node.title || '',
        similarity: Math.round(similarity * 100) / 100,
        commonKeywords,
        relationship: connections.find(c => 
          (c.from === cardId && c.to === node.id) || 
          (c.to === cardId && c.from === node.id)
        )?.type || 'unknown'
      };
    });

    // 按相似度排序
    semanticConnections.sort((a, b) => b.similarity - a.similarity);

    return {
      currentKeywords,
      semanticConnections: semanticConnections.slice(0, 5),
      avgSimilarity: semanticConnections.length > 0 
        ? Math.round((semanticConnections.reduce((sum, conn) => sum + conn.similarity, 0) / semanticConnections.length) * 100) / 100
        : 0
    };
  }

  /**
   * 多层次记忆搜索
   * @param {string} boardId - 画板ID
   * @param {string} queryText - 查询文本
   * @param {Object} nodeAnalysis - 节点分析结果
   * @param {Object} options - 选项
   * @returns {Promise<Array>} 记忆结果
   */
  async searchMultiLevelMemory(boardId, queryText, nodeAnalysis, options = {}) {
    const { limit = 5, minSimilarity = 0.6 } = options;
    
    try {
      // 1. 基于内容的相似性搜索（防御 undefined 返回值）
      const contentMemory = (await contextService.searchSimilarContext(
        boardId,
        queryText,
        { limit: Math.ceil(limit / 2), minSimilarity }
      )) || [];

      // 2. 基于节点关系的搜索
      let relationshipMemory = [];
      if (nodeAnalysis && nodeAnalysis.relatedNodes) {
        const relatedQueries = [];
        
        // 添加父节点内容
        nodeAnalysis.relatedNodes.parents.forEach(parent => {
          if (parent.title) {
            relatedQueries.push(parent.title);
          }
        });
        
        // 添加兄弟节点内容
        nodeAnalysis.relatedNodes.siblings.slice(0, 2).forEach(sibling => {
          if (sibling.title) {
            relatedQueries.push(sibling.title);
          }
        });

        // 搜索相关节点的记忆（防御 undefined 返回值）
        for (const query of relatedQueries) {
          const memories = (await contextService.searchSimilarContext(
            boardId,
            query,
            { limit: 2, minSimilarity: minSimilarity - 0.1 }
          )) || [];
          relationshipMemory.push(...memories);
        }
      }

      // 3. 合并和去重
      const allMemories = [...contentMemory, ...relationshipMemory];
      const uniqueMemories = [];
      const seenIds = new Set();

      allMemories.forEach(memory => {
        const id = memory.id || memory.content_id;
        if (!seenIds.has(id)) {
          seenIds.add(id);
          uniqueMemories.push({
            ...memory,
            searchType: contentMemory.includes(memory) ? 'content' : 'relationship'
          });
        }
      });

      // 4. 按相似度排序并限制数量
      uniqueMemories.sort((a, b) => (b.similarity || 0) - (a.similarity || 0));
      
      return uniqueMemories.slice(0, limit);

    } catch (error) {
      console.error('多层次记忆搜索失败:', error);
      return [];
    }
  }

  /**
   * 评估上下文质量
   * @param {Object} context - 上下文对象
   * @returns {number} 质量分数 (0-100)
   */
  assessContextQuality(context) {
    let score = 0;
    
    // 基础信息完整性 (30分)
    if (context.cardId) score += 10;
    if (context.boardId) score += 10;
    if (context.userId) score += 10;

    // 节点关系分析 (25分)
    if (context.nodeAnalysis) {
      score += 10;
      if (context.nodeAnalysis.pathAnalysis) score += 8;
      if (context.nodeAnalysis.semanticAnalysis) score += 7;
    }

    // 记忆系统 (25分)
    if (context.relatedMemory && context.relatedMemory.length > 0) {
      score += 15;
      if (context.relatedMemory.length >= 3) score += 5;
      if (context.relatedMemory.some(m => m.similarity > 0.8)) score += 5;
    }

    // 上下文丰富度 (20分)
    if (context.scenario && context.scenario !== 'general') score += 5;
    if (context.memoryEnhanced) score += 5;
    const contextLength = JSON.stringify(context).length;
    if (contextLength > 500 && contextLength < 4000) score += 10;

    return Math.min(score, 100);
  }

  /**
   * 记录执行历史
   * @param {Object} executionData - 执行数据
   * @returns {Promise<Object>} 执行历史记录
   */
  async recordExecutionHistory(executionData) {
    try {
      // resultText 必须是字符串（图片任务返回的是 URL 数组，需序列化）
      const data = { ...executionData };
      if (data.resultText !== undefined && typeof data.resultText !== 'string') {
        data.resultText = Array.isArray(data.resultText)
          ? data.resultText.join('\n')
          : JSON.stringify(data.resultText);
      }
      return await AIExecutionHistory.recordExecution(data);
    } catch (error) {
      console.error('记录执行历史失败:', error);
      // 不抛出错误，避免影响主流程
    }
  }

  /**
   * 异步更新上下文记忆
   * @param {Object} board - 画板对象
   * @param {string} cardId - 卡片ID
   * @param {string} prompt - 提示词
   * @param {string} result - 结果
   */
  async updateContextMemoryAsync(board, cardId, prompt, result) {
    try {
      // 存储提示词上下文（storeContext 接收对象参数）
      await contextService.storeContext({
        boardId: board.id,
        contentType: 'card',
        contentId: cardId,
        contentText: prompt,
        metadata: { type: 'ai-prompt', executedAt: new Date().toISOString() }
      });

      // 存储结果上下文（result 可能是数组，转成字符串）
      const resultText = Array.isArray(result) ? result.join('\n') : String(result || '');
      if (resultText) {
        await contextService.storeContext({
          boardId: board.id,
          contentType: 'card',
          contentId: `${cardId}-result`,
          contentText: resultText,
          metadata: { type: 'ai-result', sourceCardId: cardId, executedAt: new Date().toISOString() }
        });
      }

      console.log(`🧠 上下文记忆已更新: ${cardId}`);

    } catch (error) {
      console.warn('更新上下文记忆失败:', error.message);
    }
  }
}

module.exports = new AICardExecutionService();