/**
 * 模块名称：AIMessageHandler
 * 职责：处理 WebSocket 中 AI 相关的消息
 * 
 * 支持的消息类型：
 * - workflow_progress: 工作流进度
 * - workflow_status_change: 工作流状态变化
 * - card_execution: 卡片执行状态
 * - workflow_card_ready: 流式卡片就绪
 * - workflow_completed: 工作流完成
 * - workflow_error: 工作流错误
 * - workflow_cancelled: 工作流取消
 * - ai_debug_log: AI 调试日志
 * - ai_log: AI 日志
 */

import { AIAnimation } from '../animation/ai-animation.js';
import { autoResizeCard } from '../../cards/utils/index.js';

class AIMessageHandler {
    constructor(board) {
        this.board = board;
    }

    handle(message) {
        const { type, data } = message;

        switch (type) {
            case 'workflow_progress':
                return this.handleProgress(data);
            case 'workflow_status_change':
                return this.handleStatusChange(data);
            case 'card_execution':
                return this.handleCardExecution(data);
            case 'workflow_card_ready':
                return this.handleCardReady(data);
            case 'workflow_completed':
                return this.handleCompleted(data);
            case 'workflow_error':
                return this.handleError(data);
            case 'workflow_cancelled':
                return this.handleCancelled(data);
            case 'ai_debug_log':
            case 'ai_log':
                return this.handleLog(data);
            default:
                return null;
        }
    }

    handleProgress(data) {
        const { boardId, progress } = data;
        this._updateWorkflowProgressUI(boardId, progress);
        return { type: 'progress', boardId, progress };
    }

    handleStatusChange(data) {
        const { boardId, status } = data;
        this._updateWorkflowStatusUI(boardId, status);
        return { type: 'statusChange', boardId, status };
    }

    handleCardExecution(data) {
        const { boardId, cardId, status } = data;
        this._updateCardExecutionUI(boardId, cardId, status, data);
        return { type: 'cardExecution', ...data };
    }

    handleCardReady(data) {
        const { boardId, workflowCardId, cards = [], connections = [], directionIndex, directionName } = data;
        console.log(`[AIMessageHandler] handleCardReady 被调用`);
        console.log(`[AIMessageHandler] boardId: ${boardId}, workflowCardId: ${workflowCardId}`);
        console.log(`[AIMessageHandler] cards 数量: ${cards.length}, connections 数量: ${connections.length}`);
        console.log(`[AIMessageHandler] this.board: ${this.board ? 'exists' : 'null'}`);
        console.log(`[AIMessageHandler] this.board.cardsLayer: ${this.board?.cardsLayer ? 'exists' : 'null'}`);

        if (!this.board) {
            console.error('[AIMessageHandler] board 不存在，无法创建卡片');
            return { type: 'error', error: 'board not found' };
        }

        cards.forEach(cardData => {
            if (this.board.cards.find(c => c.id === cardData.id)) return;

            const newCard = {
                ...cardData,
                aiStatus: cardData.aiStatus || 'draft'
            };

            this.board.coreCards.addCard(newCard, { skipEvent: true });
            console.log(`[AIMessageHandler] 已添加卡片到 coreCards: ${newCard.id}`);
            
            this.board.renderCard(newCard);
            console.log(`[AIMessageHandler] 已调用 renderCard`);

            const cardEl = this.board.cardsLayer?.querySelector(`[data-id="${newCard.id}"]`);
            if (cardEl && !newCard.manuallyResized) {
                autoResizeCard(newCard, cardEl, {
                    connections: this.board.connections,
                    renderConnection: this.board.renderConnection?.bind(this.board)
                });
            }
        });

        connections.forEach(connData => {
            if (this.board.connections.find(c => c.from === connData.from && c.to === connData.to)) return;
            const conn = {
                id: connData.id || `conn-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                from: connData.from,
                to: connData.to,
                fromPosition: connData.fromPosition || 'right',
                toPosition: connData.toPosition || 'left',
                style: connData.style || 'solid'
            };
            this.board.connections.push(conn);
            this.board.renderConnection?.(conn);
        });

        this.board.throttledUpdateNavigator?.();
        this.board.saveToStorage?.();

        return { type: 'cardReady', boardId, workflowCardId, cards, connections };
    }

    handleCompleted(data) {
        const { boardId, workflowCardId, totalCards } = data;
        console.log(`[AIMessageHandler] 流式工作流完成: boardId=${boardId}, 共 ${totalCards} 张卡片`);

        const workflowCard = this.board.cards.find(c => c.id === workflowCardId);
        if (workflowCard) {
            workflowCard.aiStatus = 'completed';
            AIAnimation.stop(workflowCardId, this.board.connections || []);
            this.board.rerenderCard?.(workflowCardId);
        }

        this.board._streamingWorkflowCardId = null;
        this.board.saveToStorage?.();
        this.board.fitView?.();

        return { type: 'completed', boardId, workflowCardId, totalCards };
    }

    handleError(data) {
        const { boardId, workflowCardId, error } = data;
        console.error(`[AIMessageHandler] 工作流错误:`, error);

        const workflowCard = this.board.cards.find(c => c.id === workflowCardId);
        if (workflowCard) {
            workflowCard.aiStatus = 'error';
            workflowCard.aiError = error?.message || '工作流执行失败';
            AIAnimation.stop(workflowCardId, this.board.connections || []);
            this.board.rerenderCard?.(workflowCardId);
        }

        this.board._streamingWorkflowCardId = null;
        this.board.showToast?.(`❌ ${error?.message || '工作流执行失败'}`);

        return { type: 'error', boardId, workflowCardId, error };
    }

    handleCancelled(data) {
        const { boardId, workflowCardId } = data;
        console.log(`[AIMessageHandler] 工作流已取消: boardId=${boardId}`);

        const workflowCard = this.board.cards.find(c => c.id === workflowCardId);
        if (workflowCard) {
            workflowCard.aiStatus = 'draft';
            AIAnimation.stop(workflowCardId, this.board.connections || []);
            this.board.rerenderCard?.(workflowCardId);
        }

        this.board._streamingWorkflowCardId = null;
        this.board.showToast?.('⏹ 工作流已取消');

        return { type: 'cancelled', boardId, workflowCardId };
    }

    handleLog(data) {
        console.log('[AIMessageHandler] AI 日志:', data);
        return { type: 'log', data };
    }

    _updateWorkflowProgressUI(boardId, progress) {
        console.log(`[AIMessageHandler] 工作流进度: ${progress}%`);
    }

    _updateWorkflowStatusUI(boardId, status) {
        console.log(`[AIMessageHandler] 工作流状态: ${status}`);
    }

    _updateCardExecutionUI(boardId, cardId, status, data) {
        console.log(`[AIMessageHandler] 卡片执行: ${cardId} -> ${status}`);
        
        const card = this.board.cards.find(c => c.id === cardId);
        if (card) {
            card.aiStatus = status;
            AIAnimation.updateStatus(cardId, status);
        }
    }
}

export { AIMessageHandler };
