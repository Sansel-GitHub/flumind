/**
 * 模块名称：AIService
 * 职责：AI 执行服务 - AI 卡片执行、工作流执行、上下文收集
 * 
 * 使用方式：
 * import { AIService } from './services/ai.service.js';
 * 
 * const aiService = new AIService({ http, eventBus, authService, boardService });
 * await aiService.executeCard(cardId, boardData);
 */

import { BaseService } from './interfaces.js';
import { Events } from '../core/event-bus.js';

export class AIService extends BaseService {
    constructor(deps = {}) {
        super(deps);
        this.http = deps.http;
        this.authService = deps.authService;
        this.boardService = deps.boardService;
        this.abortControllers = new Map();
        this.apiBaseUrl = deps.apiBaseUrl || '/api';
    }

    async executeCard(cardId, boardData, options = {}) {
        const card = boardData.cards?.find(c => c.id === cardId);
        if (!card) {
            return { success: false, error: '找不到卡片' };
        }

        const cardType = card.aiType || card.type;
        
        this._emitExecutionStarted(cardId, cardType);
        
        const abortController = new AbortController();
        this.abortControllers.set(cardId, abortController);

        try {
            const boardId = this.boardService?.getCurrentBoardId();
            
            if (!boardId) {
                throw new Error('请先创建或加载一个白板');
            }

            const user = this.authService?.getCurrentUser();
            if (!user) {
                throw new Error('请先登录');
            }

            const response = await fetch(`${this.apiBaseUrl}/ai/cards/execute`, {
                method: 'POST',
                signal: abortController.signal,
                headers: this._getHeaders(),
                body: JSON.stringify({
                    boardId,
                    cardId,
                    prompt: card.content || card.title,
                    cardSnapshot: {
                        id: card.id,
                        aiType: card.aiType,
                        aiStatus: card.aiStatus,
                        aiConfig: card.aiConfig,
                        content: card.content,
                        title: card.title
                    },
                    boardSnapshot: {
                        cards: boardData.cards,
                        connections: boardData.connections
                    },
                    debug: options.debug || false
                })
            });

            const result = await response.json();

            if (result.success) {
                this._emitExecutionCompleted(cardId, result.data);
                return { success: true, data: result.data };
            } else {
                throw new Error(result.error?.message || 'AI 执行失败');
            }
        } catch (error) {
            if (error.name === 'AbortError') {
                this._emitExecutionAborted(cardId);
                return { success: false, error: '用户终止执行', aborted: true };
            }
            
            this._emitExecutionFailed(cardId, error.message);
            return { success: false, error: error.message };
        } finally {
            this.abortControllers.delete(cardId);
        }
    }

    async executeWorkflow(workflowName, inputs, options = {}) {
        const boardId = this.boardService?.getCurrentBoardId();
        
        if (!boardId) {
            return { success: false, error: '请先创建或加载一个白板' };
        }

        this._emitExecutionStarted(null, 'workflow', { workflowName });

        try {
            const response = await fetch(`${this.apiBaseUrl}/ai/workflow/execute`, {
                method: 'POST',
                headers: this._getHeaders(),
                body: JSON.stringify({
                    boardId,
                    workflowName,
                    inputs
                })
            });

            const result = await response.json();

            if (result.success) {
                this._emitExecutionCompleted(null, result.data, { workflowName });
                return { success: true, data: result.data };
            } else {
                throw new Error(result.error?.message || '工作流执行失败');
            }
        } catch (error) {
            this._emitExecutionFailed(null, error.message, { workflowName });
            return { success: false, error: error.message };
        }
    }

    abortExecution(cardId) {
        const controller = this.abortControllers.get(cardId);
        if (controller) {
            controller.abort();
            this.abortControllers.delete(cardId);
            return true;
        }
        return false;
    }

    isExecuting(cardId) {
        return this.abortControllers.has(cardId);
    }

    getExecutingCards() {
        return Array.from(this.abortControllers.keys());
    }

    _getHeaders() {
        const headers = {
            'Content-Type': 'application/json'
        };
        
        const token = this.authService?.getToken();
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        
        return headers;
    }

    _emitExecutionStarted(cardId, cardType, extra = {}) {
        if (this.eventBus) {
            this.eventBus.emit(Events.AI_EXECUTION_STARTED, {
                cardId,
                cardType,
                timestamp: Date.now(),
                ...extra
            });
        }
    }

    _emitExecutionCompleted(cardId, data, extra = {}) {
        if (this.eventBus) {
            this.eventBus.emit(Events.AI_EXECUTION_COMPLETED, {
                cardId,
                data,
                timestamp: Date.now(),
                ...extra
            });
        }
    }

    _emitExecutionFailed(cardId, error, extra = {}) {
        if (this.eventBus) {
            this.eventBus.emit(Events.AI_EXECUTION_FAILED, {
                cardId,
                error,
                timestamp: Date.now(),
                ...extra
            });
        }
    }

    _emitExecutionAborted(cardId) {
        if (this.eventBus) {
            this.eventBus.emit(Events.AI_EXECUTION_ABORTED, {
                cardId,
                timestamp: Date.now()
            });
        }
    }

    async destroy() {
        await super.destroy();
        
        this.abortControllers.forEach((controller) => {
            controller.abort();
        });
        this.abortControllers.clear();
    }
}

export default AIService;

console.log('[AIService] 模块已加载');
