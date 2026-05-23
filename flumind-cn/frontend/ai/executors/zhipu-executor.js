/**
 * @module zhipu-executor.js
 * @description 智谱 AI 执行器（文生文）
 *   1. 纯文字提示词 → 智谱大模型生成文字结果
 *   2. 支持多卡片结果生成
 *   3. 上下文由 BaseExecutor.prepareContext() 统一收集
 * @入口 execute(card, context)
 * @核心能力 文字生成执行
 */

import { BaseExecutor } from './base-executor.js';
import { ServiceLocator } from '../../core/service-locator.js';

const AI_TIMEOUT_MS = 5 * 60 * 1000;

export class ZhipuExecutor extends BaseExecutor {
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

        console.log('[ZhipuExecutor] 执行 AI 卡片:', card.id);
        
        this.updateCardStatus(card.id, 'executing');
        this.startAnimation(card.id);

        try {
            await this.saveBoard();

            const ctx = this.prepareContext(card.id);

            const abortController = this.createAbortController(card.id);

            const timeoutId = setTimeout(() => {
                abortController.abort();
                this.showToast('⏱️ AI 执行超时（超过 5 分钟），请重试');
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
                    prompt: card.content || card.title,
                    context: ctx.boardContext,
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
                    },
                    upstreamTextContents: ctx.hasUpstreamText ? ctx.upstreamTexts : undefined
                })
            });

            clearTimeout(timeoutId);
            const result = await response.json();

            console.log('[ZhipuExecutor] 执行结果:', {
                success: result.success,
                resultType: result.data?.resultType,
                hasResult: !!result.data?.result
            });

            if (!result.success) {
                throw new Error(result.error?.message || 'AI 执行失败');
            }

            return await this.handleResult(card, result);

        } catch (error) {
            if (error.name === 'AbortError') {
                console.log('[ZhipuExecutor] 用户终止执行:', card.id);
                this.updateCardStatus(card.id, 'draft');
                this.showToast('⏹ 已终止执行');
                return { success: false, aborted: true };
            } else {
                this.handleError(card.id, error, 'AI 执行失败');
                return { success: false, error: error.message };
            }
        } finally {
            this.removeAbortController(card.id);
        }
    }

    async handleResult(card, result) {
        const resultType = result.data.resultType || 'text';
        const resultData = result.data.result;

        if (resultType === 'multi-cards') {
            return this.handleMultiCardsResult(card, result);
        }

        card.aiResult = resultData;
        card.aiStatus = 'completed';
        card.aiMetadata = this.buildMetadata(result);

        this.stopAnimation(card.id);
        this.board.rerenderCard?.(card.id);

        if (resultType === 'text' && resultData) {
            this.createResultCard(card.id, resultData, {
                title: '📝 AI 结果',
                color: 'blue'
            });
        }

        this.board.saveToStorage?.();
        await this.saveBoard();
        this.board.throttledUpdateNavigator?.();
        this.board.fitView?.();

        this.showToast('✅ AI 执行完成');
        return { success: true, data: result.data };
    }

    async handleMultiCardsResult(card, result) {
        const pendingCards = result.data.pendingCards || [];
        const pendingConnections = result.data.pendingConnections || [];

        const sourceCard = this.board.cards.find(c => c.id === card.id);
        const baseX = sourceCard ? sourceCard.x + (sourceCard.width || 280) + 80 : 100;
        const cardHeight = 160;
        const cardGap = 20;
        const totalHeight = pendingCards.length * cardHeight + (pendingCards.length - 1) * cardGap;
        const startY = sourceCard ? sourceCard.y - totalHeight / 2 + cardHeight / 2 : 100;

        pendingCards.forEach((cardData, index) => {
            const newCard = {
                id: cardData.id || `card-${Date.now()}-${index}-${Math.random().toString(36).substr(2, 9)}`,
                title: cardData.title || '',
                content: cardData.content || '',
                x: cardData.x !== undefined ? cardData.x : baseX,
                y: cardData.y !== undefined ? cardData.y : startY + index * (cardHeight + cardGap),
                width: cardData.width || 280,
                height: cardData.height || 'auto',
                color: cardData.color || 'default',
                size: cardData.size || 'medium',
                emoji: cardData.emoji || '',
                aiType: cardData.aiType || 'ai-prompt',
                aiStatus: 'draft',
                meta: cardData.meta || {}
            };

            this.board.coreCards.addCard(newCard, { skipEvent: true });
            this.board.renderCard(newCard);

            const cardEl = this.board.cardsLayer.querySelector(`[data-id="${newCard.id}"]`);
            if (cardEl && !newCard.manuallyResized) {
                this.board.autoResizeTitleCard?.(newCard, cardEl);
            }
        });

        pendingConnections.forEach(connData => {
            const conn = {
                id: `conn-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                from: connData.from,
                to: connData.to,
                fromPosition: connData.fromPosition || 'right',
                toPosition: connData.toPosition || 'left',
                style: connData.style || 'solid'
            };
            this.board.connections.push(conn);
            this.board.renderConnection(conn);
        });

        card.aiStatus = 'completed';
        card.aiMetadata = {
            executedAt: new Date().toISOString(),
            tokensUsed: 0,
            executionTime: result.data.metadata?.executionTime || 0,
            resultType: 'multi-cards',
            cardsCount: pendingCards.length,
            error: null
        };

        this.stopAnimation(card.id);
        this.board.rerenderCard?.(card.id);
        this.board.saveToStorage?.();
        await this.saveBoard();
        this.board.throttledUpdateNavigator?.();
        this.board.fitView?.();

        this.showToast(`✅ 已生成 ${pendingCards.length} 个提示词卡片`);
        return { success: true, data: result.data };
    }

    isDebugEnabled() {
        if (ServiceLocator.has('isAdmin')) {
            return ServiceLocator.get('isAdmin');
        }
        return false;
    }

    async validate(card) {
        const baseValidation = await super.validate(card);
        if (!baseValidation.valid) return baseValidation;

        if (!card.aiType) {
            return { valid: false, error: '缺少 AI 类型' };
        }

        return { valid: true };
    }
}
