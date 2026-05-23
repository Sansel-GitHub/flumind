/**
 * @module base-executor.js
 * @description AI 执行器基类
 *   1. 统一上下文收集（文字父节点 + 图片父节点 + 画板结构）
 *   2. 执行流程控制（验证 → 收集 → 执行 → 渲染）
 *   3. 动画委托给 AIAnimation 模块
 *   4. 结果卡片创建（文字/图片/多卡片）
 * @入口 prepareContext(cardId)
 * @核心能力 所有 AI 执行器共享的上下文收集和执行基础设施
 */

import { ServiceLocator } from '../../core/service-locator.js';
import { API_BASE_URL } from '../../config/app.config.js';
import { AIAnimation } from '../animation/ai-animation.js';
import { ContextCollector } from '../context-collector.js';

export class BaseExecutor {
    constructor(deps = {}) {
        this.board = deps.board;
        this.eventBus = deps.eventBus;
        this._deps = deps;
    }

    get apiManager() {
        if (this._deps.apiManager) return this._deps.apiManager;
        return ServiceLocator.has('api') ? ServiceLocator.get('api') : null;
    }

    get apiBase() {
        return API_BASE_URL;
    }

    async execute(card, context = {}) {
        throw new Error('execute() must be implemented by subclass');
    }

    async validate(card) {
        if (!card) {
            return { valid: false, error: '卡片不存在' };
        }
        return { valid: true };
    }

    prepareContext(cardId) {
        const boardContext = this.collectBoardContext(cardId);
        const upstreamTexts = this.collectUpstreamText(cardId);
        const upstreamImages = this.collectUpstreamImages(cardId);

        return {
            boardContext,
            upstreamTexts,
            upstreamImages,
            hasUpstreamText: upstreamTexts.length > 0,
            hasUpstreamImages: upstreamImages.length > 0
        };
    }

    collectBoardContext(cardId) {
        const contextCollector = new ContextCollector();
        return contextCollector.collectContext(cardId, {
            cards: this.board.cards,
            connections: this.board.connections
        });
    }

    collectUpstreamText(cardId) {
        return this.board.connections
            .filter(conn => conn.to === cardId)
            .map(conn => this.board.cards.find(c => c.id === conn.from))
            .filter(c => c && !c.image)
            .sort((a, b) => (a.x !== b.x) ? a.x - b.x : a.y - b.y)
            .map(c => {
                const title = c.title || '';
                const content = c.content || '';
                const truncated = content.length > 2000
                    ? content.substring(0, 2000) + '...(内容已截断)'
                    : content;
                return truncated ? `【${title}】\n${truncated}` : `【${title}】`;
            })
            .filter(t => t.trim());
    }

    collectUpstreamImages(cardId) {
        return this.board.connections
            .filter(conn => conn.to === cardId)
            .map(conn => this.board.cards.find(c => c.id === conn.from))
            .filter(c => c && c.image)
            .sort((a, b) => (a.x !== b.x) ? a.x - b.x : a.y - b.y)
            .map(imgCard => {
                const imgUrl = Array.isArray(imgCard.image) ? imgCard.image[0] : imgCard.image;
                return { url: imgUrl, cardId: imgCard.id };
            })
            .filter(img => img.url && img.url.startsWith('https://'));
    }

    async abort(cardId) {
        if (!this.board._aiAbortControllers) {
            this.board._aiAbortControllers = new Map();
        }
        
        const controller = this.board._aiAbortControllers.get(cardId);
        if (controller) {
            controller.abort();
            this.board._aiAbortControllers.delete(cardId);
            return true;
        }
        return false;
    }

    updateCardStatus(cardId, status, errorMessage = null) {
        const card = this.board.cards.find(c => c.id === cardId);
        if (card) {
            card.aiStatus = status;
            if (errorMessage) {
                card.aiMetadata = card.aiMetadata || {};
                card.aiMetadata.error = errorMessage;
            }
            this.rerenderCard(cardId);
        }
    }

    rerenderCard(cardId) {
        const card = this.board.cards.find(c => c.id === cardId);
        if (!card) return;

        const oldCardEl = document.querySelector(`[data-id="${cardId}"]`);
        if (!oldCardEl) return;

        const wasAnimating = oldCardEl.classList.contains('ai-target');

        const newCardEl = this.board.renderCard?.(card);
        if (newCardEl) {
            if (wasAnimating) {
                newCardEl.classList.add('ai-target');
            }
            oldCardEl.replaceWith(newCardEl);
            this.board.bindCardEvents?.(newCardEl, card);
        }
    }

    startAnimation(cardId) {
        AIAnimation.start(cardId, this.board.connections || []);
    }

    stopAnimation(cardId) {
        AIAnimation.stop(cardId, this.board.connections || []);
    }

    showToast(message) {
        this.board.notification?.show?.(message) || this.board.showToast?.(message);
    }

    async saveBoard() {
        if (this.apiManager) {
            await this.apiManager.saveCurrentBoard();
        }
    }

    createAbortController(cardId) {
        if (!this.board._aiAbortControllers) {
            this.board._aiAbortControllers = new Map();
        }
        
        const controller = new AbortController();
        this.board._aiAbortControllers.set(cardId, controller);
        return controller;
    }

    getAbortController(cardId) {
        return this.board._aiAbortControllers?.get(cardId);
    }

    removeAbortController(cardId) {
        this.board._aiAbortControllers?.delete(cardId);
    }

    buildMetadata(result, executionTime = 0) {
        return {
            executedAt: new Date().toISOString(),
            tokensUsed: result.data?.metadata?.usage?.total_tokens || 0,
            executionTime,
            resultType: result.data?.resultType || 'text',
            error: null
        };
    }

    createResultCard(sourceCardId, resultData, options = {}) {
        const {
            title = '📝 AI 结果',
            color = 'blue',
            width = 280
        } = options;

        const sourceCard = this.board.cards.find(c => c.id === sourceCardId);
        if (!sourceCard) return null;

        const resultCardX = sourceCard.x + (sourceCard.width || 280) + 80;
        const resultCardY = sourceCard.y;

        const resultCard = this.board.cardOperations.createCard(resultCardX, resultCardY, {
            title,
            content: typeof resultData === 'string' ? resultData : JSON.stringify(resultData, null, 2),
            color,
            width
        });

        if (resultCard) {
            this.board.connectionManager.createConnection(
                sourceCardId,
                resultCard.id,
                'right',
                'left'
            );
        }

        return resultCard;
    }

    createImageResultCard(sourceCardId, imageUrl, options = {}) {
        const {
            title = '',
            color = 'default',
            width = 200
        } = options;

        const sourceCard = this.board.cards.find(c => c.id === sourceCardId);
        if (!sourceCard) return null;

        const resultCardX = sourceCard.x + (sourceCard.width || 280) + 80;
        const resultCardY = sourceCard.y;

        const resultCard = this.board.cardOperations.createCard(resultCardX, resultCardY, {
            type: 'image',
            title: '',
            content: '',
            image: imageUrl,
            color,
            width,
            height: 'auto'
        });

        if (resultCard) {
            this.board.connectionManager.createConnection(
                sourceCardId,
                resultCard.id,
                'right',
                'left'
            );
            
            setTimeout(() => {
                const cardEl = this.board.cardsLayer.querySelector(`[data-id="${resultCard.id}"]`);
                if (cardEl) {
                    const imgEl = cardEl.querySelector('.card-image');
                    if (imgEl && imgEl.complete) {
                        this._adjustImageCardSize(resultCard, cardEl, imgEl);
                    } else if (imgEl) {
                        imgEl.onload = () => this._adjustImageCardSize(resultCard, cardEl, imgEl);
                    }
                }
            }, 100);
        }

        return resultCard;
    }

    _adjustImageCardSize(card, cardEl, imgEl) {
        const naturalWidth = imgEl.naturalWidth;
        const naturalHeight = imgEl.naturalHeight;
        
        if (naturalWidth > 0 && naturalHeight > 0) {
            const aspectRatio = naturalWidth / naturalHeight;
            const currentWidth = card.width || 200;
            const newHeight = Math.round(currentWidth / aspectRatio);
            
            card.height = newHeight;
            card.imageAspectRatio = aspectRatio;
            cardEl.style.height = `${newHeight}px`;
            
            this.board.updateAllConnections?.();
            this.board.saveToStorage?.();
        }
    }

    handleError(cardId, error, defaultMessage = '执行失败') {
        console.error('[Executor] Error:', error);
        this.stopAnimation(cardId);
        this.updateCardStatus(cardId, 'error', error.message || defaultMessage);
        this.showToast(`❌ ${error.message || defaultMessage}`);
    }
}
