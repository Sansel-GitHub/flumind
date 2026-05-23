/**
 * @module siliconflow-executor.js
 * @description 硅基流动 AI 执行器（图像识别 / Vision）
 *   1. 上游图片 + 识别关键词 → 硅基流动 Vision 分析
 *   2. 支持多模态输入（图片 + 文字）
 *   3. 上下文由 BaseExecutor.prepareContext() 统一收集
 * @入口 execute(card, context)
 * @核心能力 图像识别执行
 */

import { BaseExecutor } from './base-executor.js';
import { ServiceLocator } from '../../core/service-locator.js';

const AI_TIMEOUT_MS = 5 * 60 * 1000;

class SiliconFlowExecutor extends BaseExecutor {
    constructor(deps = {}) {
        super(deps);
    }

    async execute(card, context = {}) {
        const validation = await this.validate(card);
        if (!validation.valid) {
            this.showToast(`❌ ${validation.error}`);
            return { success: false, error: validation.error };
        }

        const boardId = this.apiManager?.currentBoardId;
        if (!boardId) {
            this.showToast('❌ 请先创建或加载一个白板');
            return { success: false, error: '缺少 boardId' };
        }

        console.log('[SiliconFlowExecutor] 执行图像识别:', card.id);
        
        this.updateCardStatus(card.id, 'executing');
        this.startAnimation(card.id);

        try {
            await this.saveBoard();

            const ctx = this.prepareContext(card.id);

            if (!ctx.hasUpstreamImages) {
                throw new Error('图像识别需要上游图片卡片');
            }

            const abortController = this.createAbortController(card.id);

            const timeoutId = setTimeout(() => {
                abortController.abort();
                this.showToast('⏱️ 图像识别超时，请重试');
            }, AI_TIMEOUT_MS);

            const response = await fetch(`${this.apiBase}/ai/cards/execute`, {
                method: 'POST',
                signal: abortController.signal,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
                },
                body: JSON.stringify({
                    boardId,
                    cardId: card.id,
                    prompt: card.content || card.title || '分析这张图片',
                    context: ctx.boardContext,
                    inlineImages: ctx.upstreamImages,
                    upstreamTextContents: ctx.hasUpstreamText ? ctx.upstreamTexts : undefined,
                    debug: this.isDebugEnabled(),
                    cardSnapshot: {
                        id: card.id,
                        aiType: card.aiType,
                        aiStatus: card.aiStatus,
                        aiConfig: card.aiConfig,
                        content: card.content,
                        title: card.title
                    },
                    boardSnapshot: {
                        cards: this.board.cards,
                        connections: this.board.connections
                    }
                })
            });

            clearTimeout(timeoutId);
            const result = await response.json();

            console.log('[SiliconFlowExecutor] 执行结果:', {
                success: result.success,
                resultType: result.data?.resultType
            });

            if (!result.success) {
                throw new Error(result.error?.message || '图像识别失败');
            }

            return await this.handleResult(card, result);

        } catch (error) {
            if (error.name === 'AbortError') {
                console.log('[SiliconFlowExecutor] 用户终止执行:', card.id);
                this.updateCardStatus(card.id, 'draft');
                this.showToast('⏹ 已终止执行');
                return { success: false, aborted: true };
            } else {
                this.handleError(card.id, error, '图像识别失败');
                return { success: false, error: error.message };
            }
        } finally {
            this.removeAbortController(card.id);
        }
    }

    async handleResult(card, result) {
        const resultType = result.data.resultType || 'text';
        const resultData = result.data.result;

        card.aiResult = resultData;
        card.aiStatus = 'completed';
        card.aiMetadata = this.buildMetadata(result);

        this.stopAnimation(card.id);
        this.board.rerenderCard?.(card.id);

        if (resultType === 'text' && resultData) {
            this.createResultCard(card.id, resultData, {
                title: '🔍 识别结果',
                color: 'green'
            });
        }

        this.board.saveToStorage?.();
        await this.saveBoard();
        this.board.throttledUpdateNavigator?.();
        this.board.fitView?.();

        this.showToast('✅ 图像识别完成');
        return { success: true, data: result.data };
    }

    async validate(card) {
        const baseValidation = await super.validate(card);
        if (!baseValidation.valid) return baseValidation;

        if (!card.aiType) {
            return { valid: false, error: '缺少 AI 类型' };
        }

        const upstreamImages = this.board.connections
            .filter(conn => conn.to === card.id)
            .some(conn => {
                const upstreamCard = this.board.cards.find(c => c.id === conn.from);
                return upstreamCard && upstreamCard.image;
            });

        if (!upstreamImages) {
            return { valid: false, error: '图像识别需要上游图片卡片' };
        }

        return { valid: true };
    }

    isDebugEnabled() {
        if (ServiceLocator.has('isAdmin')) {
            return ServiceLocator.get('isAdmin');
        }
        return false;
    }
}

export { SiliconFlowExecutor };
