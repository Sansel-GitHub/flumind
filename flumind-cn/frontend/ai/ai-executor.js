import { ZhipuExecutor } from './executors/zhipu-executor.js';
import { JimengExecutor } from './executors/jimeng-executor.js';
import { SiliconFlowExecutor } from './executors/siliconflow-executor.js';
import { SemanticRouter, RouteType } from '../router/semantic-router.js';
import { CardType, getCardType, CARD_TYPE_CONFIG } from '../constants/card-types.js';
import { PermissionChecker } from '../utils/permission-checker.js';
import { ServiceLocator } from '../core/service-locator.js';
import { API_BASE_URL } from '../config/app.config.js';
import { AIAnimation } from './animation/ai-animation.js';

class AIExecutor {
    constructor(board, deps = {}) {
        this.board = board;
        this._deps = deps;
        
        this.executors = new Map();
        this.executors.set('zhipu', new ZhipuExecutor({ board, ...deps }));
        this.executors.set('jimeng', new JimengExecutor({ board, ...deps }));
        this.executors.set('siliconflow', new SiliconFlowExecutor({ board, ...deps }));
    }
    
    get apiManager() {
        if (this._deps.apiManager) return this._deps.apiManager;
        return ServiceLocator.has('api') ? ServiceLocator.get('api') : null;
    }

    async executeCard(cardId) {
        const { cards, connections } = this.board;
        
        const card = cards.find(c => c.id === cardId);
        if (!card) {
            this.board.notification.show('❌ 找不到卡片');
            return;
        }
        
        const cardType = card.type || getCardType(card);
        const config = CARD_TYPE_CONFIG[cardType];
        
        if (!config.runnable) {
            this.board.notification.show('⚠️ 此卡片类型不支持执行');
            return;
        }

        const route = SemanticRouter.route(card, {
            cards: this.board.cards,
            connections: this.board.connections
        });

        console.log('[AIExecutor] 路由结果:', route);
        console.log('[AIExecutor] 路由描述:', SemanticRouter.getRouteDescription(route.type));

        const executorName = this.getExecutorName(route.type);
        const executor = this.executors.get(executorName);

        if (!executor) {
            this.board.notification.show('⚠️ 未找到执行器');
            return;
        }

        return executor.execute(card, { route });
    }

    getExecutorName(routeType) {
        const mapping = {
            [RouteType.TEXT_TO_TEXT]: 'zhipu',
            [RouteType.TEXT_TO_IMAGE]: 'jimeng',
            [RouteType.IMAGE_TO_IMAGE]: 'jimeng',
            [RouteType.IMAGE_VISION]: 'siliconflow'
        };
        return mapping[routeType] || 'zhipu';
    }

    cancelAICardExecution(cardId) {
        const card = this.board.cards.find(c => c.id === cardId);
        
        console.log('[AI Card] 取消执行:', { cardId });
        
        AIAnimation.stop(cardId, this.board.connections);
        this.updateAICardStatus(cardId, 'draft');
        
        if (this.board._aiAbortControllers && this.board._aiAbortControllers.has(cardId)) {
            this.board._aiAbortControllers.get(cardId).abort();
            console.log('[AI Card] 已中止 HTTP 请求:', cardId);
        }
        
        this.board.notification.show('⏹ 已终止执行');
    }

    async executeAIWorkflow(cardIds) {
        const { cards, connections } = this.board;
        
        if (!cardIds || cardIds.length === 0) {
            this.board.notification.show('⚠️ 请选择要执行的 AI 卡片');
            return;
        }

        const user = this.apiManager?.currentUser;
        
        if (!PermissionChecker.canUseAIFeature(user)) {
            this.board.notification.show('⚠️ 请先登录');
            return;
        }

        const boardId = this.apiManager?.currentBoardId;
        if (!boardId) {
            this.board.notification.show('⚠️ 请先保存画板');
            return;
        }

        try {
            console.log(`[AI Workflow] 开始执行工作流，卡片数量: ${cardIds.length}`);

            cardIds.forEach(cardId => {
                this.updateAICardStatus(cardId, 'executing');
                AIAnimation.start(cardId, this.board.connections);
            });

            if (this.apiManager) {
                await this.apiManager.saveCurrentBoard();
            }

            const apiBase = API_BASE_URL;
            const response = await fetch(`${apiBase}/ai/workflow/execute`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
                },
                body: JSON.stringify({
                    boardId,
                    cardIds
                })
            });

            const result = await response.json();

            if (!result.success) {
                throw new Error(result.error?.message || '工作流执行失败');
            }

            cardIds.forEach(cardId => {
                AIAnimation.stop(cardId, this.board.connections);
                this.updateAICardStatus(cardId, 'completed');
            });

            this.board.dataManager.saveToStorage();

            this.board.notification.show('✅ AI 工作流执行完成');
            
        } catch (error) {
            console.error('[AI Workflow] 执行失败:', error);
            
            cardIds.forEach(cardId => {
                const card = this.board.cards.find(c => c.id === cardId);
                if (card && card.aiType) {
                    AIAnimation.stop(cardId, this.board.connections);
                    this.updateAICardStatus(cardId, 'error');
                }
            });
            
            this.board.notification.show(`❌ AI 工作流执行失败: ${error.message}`);
        }
    }

    createAICardFromContext(sourceCardId, canvasX, canvasY) {
        const { cards, connections } = this.board;
        
        const user = this.apiManager?.currentUser;
        
        if (!PermissionChecker.canUseAIFeature(user)) {
            this.board.notification.show('⚠️ 请先登录');
            return null;
        }

        let x = canvasX;
        let y = canvasY;

        if (sourceCardId && !canvasX) {
            const sourceCard = this.board.cards.find(c => c.id === sourceCardId);
            if (sourceCard) {
                x = sourceCard.x + (sourceCard.width || 280) + 80;
                y = sourceCard.y;
            }
        }

        if (x === undefined) x = 100;
        if (y === undefined) y = 100;

        const aiCard = this.board.createAICard(x, y, 'ai-prompt');

        if (aiCard && sourceCardId) {
            const conn = {
                id: `conn-${Date.now()}`,
                from: sourceCardId,
                to: aiCard.id,
                fromPosition: 'right',
                toPosition: 'left'
            };
            this.board.connections.push(conn);
            this.board.connectionManager.renderConnection(conn);
        }

        if (aiCard) {
            this.board.selectCard(aiCard.id);
            this.board.notification.show('🤖 已创建 AI 提示卡片');
        }

        return aiCard;
    }

    updateAICardStatus(cardId, status, errorMessage = null) {
        const { cards } = this.board;
        
        const card = cards.find(c => c.id === cardId);
        if (!card) return;

        card.aiStatus = status;
        if (errorMessage) {
            card.aiError = errorMessage;
        }

        AIAnimation.updateStatus(cardId, status);
    }

    rerenderCard(cardId) {
        const card = this.board.cards.find(c => c.id === cardId);
        if (!card) return;

        const oldCardEl = document.querySelector(`[data-id="${cardId}"]`);
        if (!oldCardEl) return;

        const newCardEl = this.board.renderCard?.(card);
        if (newCardEl) {
            oldCardEl.replaceWith(newCardEl);
            this.board.bindCardEvents?.(newCardEl, card);
        }
    }
}

export { AIExecutor };
