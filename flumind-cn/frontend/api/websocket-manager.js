/**
 * 模块名称：WebSocketManager
 */

import { ServiceLocator } from '../core/service-locator.js';

class WebSocketManager {
    constructor(options = {}) {
        this.ws = null;
        this.isConnected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = options.maxReconnectAttempts || 5;
        this.reconnectDelay = options.reconnectDelay || 1000;
        this.subscribedBoards = new Set();
        this.eventHandlers = new Map();
        this.heartbeatInterval = null;
        
        this.getToken = options.getToken || (() => localStorage.getItem('auth_token'));
        this.getBoard = options.getBoard || (() => ServiceLocator.has('board') ? ServiceLocator.get('board') : null);
        this.showToast = options.showToast || ((msg) => console.log(msg));
    }

    connect() {
        const token = this.getToken();
        if (!token) {
            console.warn('[WebSocket] 连接失败：未找到认证 token');
            return;
        }

        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const isProduction = window.location.hostname === 'flumind.cn' ||
                             window.location.hostname === 'www.flumind.cn' ||
                             window.location.hostname === 'dev.flumind.cn' ||
                             window.location.hostname === '8.129.160.42';
        const host = isProduction ? window.location.host : 'localhost:3000';
        const wsUrl = `${protocol}//${host}/ws?token=${encodeURIComponent(token)}`;

        try {
            this.ws = new WebSocket(wsUrl);
            this._setupEventHandlers();
            console.log('[WebSocket] 正在连接服务器...');
        } catch (error) {
            console.error('[WebSocket] 连接失败:', error);
            this._scheduleReconnect();
        }
    }

    _setupEventHandlers() {
        this.ws.onopen = () => {
            console.log('[WebSocket] 连接已建立');
            this.isConnected = true;
            this.reconnectAttempts = 0;
            this._startHeartbeat();
            
            this.subscribedBoards.forEach(boardId => {
                this.subscribeToBoard(boardId);
            });

            this.emit('connected');
        };

        this.ws.onmessage = (event) => {
            try {
                const message = JSON.parse(event.data);
                this._handleMessage(message);
            } catch (error) {
                console.error('[WebSocket] 消息解析失败:', error);
            }
        };

        this.ws.onclose = (event) => {
            console.log('[WebSocket] 连接已关闭', event.code, event.reason);
            this.isConnected = false;
            this._stopHeartbeat();
            this.emit('disconnected');
            
            if (!event.wasClean) {
                this._scheduleReconnect();
            }
        };

        this.ws.onerror = (error) => {
            console.error('[WebSocket] 连接错误:', error);
            this.emit('error', error);
        };
    }

    _handleMessage(message) {
        console.log('[WebSocket] 收到消息:', message.type);

        switch (message.type) {
            case 'connection_established':
                this._handleConnectionEstablished(message.data);
                break;
            
            case 'workflow_progress':
                this._handleWorkflowProgress(message.data);
                break;
            
            case 'workflow_status_change':
                this._handleWorkflowStatusChange(message.data);
                break;
            
            case 'card_execution':
                this._handleCardExecution(message.data);
                break;

            case 'workflow_card_ready':
                this._handleWorkflowCardReady(message.data);
                return;

            case 'workflow_completed':
                this._handleWorkflowCompleted(message.data);
                return;

            case 'workflow_error':
                this._handleWorkflowError(message.data);
                return;

            case 'ai_debug_log':
                this.emit('ai_debug_log', message.data);
                return;

            case 'ai_log':
                this.emit('ai_log', message.data);
                return;
            
            case 'board_subscribed':
                console.log(`[WebSocket] 已订阅画板: ${message.data.boardId}`);
                break;
            
            case 'board_unsubscribed':
                console.log(`[WebSocket] 已取消订阅画板: ${message.data.boardId}`);
                break;
            
            case 'error':
                console.error('[WebSocket] 服务器错误:', message.data);
                break;
            
            case 'pong':
                break;
            
            default:
                console.warn('[WebSocket] 未知消息类型:', message.type);
        }

        this.emit(message.type, message.data);
    }

    _handleConnectionEstablished(data) {
        console.log('[WebSocket] 连接已确认:', data.clientId);
    }

    _handleWorkflowProgress(data) {
        const { boardId, progress } = data;
        this._updateWorkflowProgressUI(boardId, progress);
        this.emit('workflowProgress', { boardId, progress });
    }

    _handleWorkflowStatusChange(data) {
        const { boardId, status } = data;
        this._updateWorkflowStatusUI(boardId, status);
        this.emit('workflowStatusChange', { boardId, status });
    }

    _handleCardExecution(data) {
        const { boardId, cardId, status } = data;
        this._updateCardExecutionUI(boardId, cardId, status, data);
        this.emit('cardExecution', data);
    }

    _handleWorkflowCardReady(data) {
        const { boardId, workflowCardId, cards = [], connections = [], directionIndex, directionName } = data;
        console.log(`[WebSocket] 流式卡片就绪: 方向${directionIndex} (${directionName}), ${cards.length} 张卡片`);

        const board = this.getBoard();
        if (!board) {
            console.warn('[WebSocket] 找不到画布实例');
            return;
        }

        cards.forEach(cardData => {
            if (board.cards.find(c => c.id === cardData.id)) return;

            const newCard = {
                id: cardData.id,
                title: cardData.title || '',
                content: cardData.content || '',
                x: cardData.x || 100,
                y: cardData.y || 100,
                width: cardData.width || 280,
                height: 'auto',
                color: 'default',
                size: 'medium',
                emoji: '',
                aiType: cardData.aiType || 'ai-prompt',
                aiStatus: 'draft',
                meta: cardData.meta || {}
            };

            board.coreCards.addCard(newCard, { skipEvent: true });
            board.renderCard(newCard);

            const cardEl = board.cardsLayer && board.cardsLayer.querySelector(`[data-id="${newCard.id}"]`);
            if (cardEl && board.autoResizeTitleCard) {
                board.autoResizeTitleCard?.(newCard, cardEl);
            }
        });

        connections.forEach(connData => {
            if (board.connections.find(c => c.from === connData.from && c.to === connData.to)) return;
            const conn = {
                id: `conn-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                from: connData.from,
                to: connData.to,
                fromPosition: 'right',
                toPosition: 'left',
                style: 'solid'
            };
            board.connections.push(conn);
            if (board.renderConnection) board.renderConnection(conn);
        });

        if (board.throttledUpdateNavigator) board.throttledUpdateNavigator();
        if (board.saveToStorage) board.saveToStorage();

        this.emit('workflowCardReady', data);
    }

    _handleWorkflowCompleted(data) {
        const { boardId, workflowCardId, totalCards } = data;
        console.log(`[WebSocket] 流式工作流完成: boardId=${boardId}, 共 ${totalCards} 张卡片`);

        const board = this.getBoard();
        if (board) {
            const workflowCard = board.cards.find(c => c.id === workflowCardId);
            if (workflowCard) {
                workflowCard.aiStatus = 'completed';
                if (board.rerenderCard) board.rerenderCard(workflowCardId);
            }

            board._streamingWorkflowCardId = null;

            if (board.saveToStorage) board.saveToStorage();
            if (board.fitView) board.fitView();
        }

        this.showToast(`✅ 已生成 ${totalCards} 个提示词卡片`);
        this.emit('workflowCompleted', data);
    }

    _handleWorkflowError(data) {
        const { boardId, workflowCardId, error } = data;
        console.error(`[WebSocket] 流式工作流错误: ${error}`);

        const board = this.getBoard();
        if (board) {
            const workflowCard = board.cards.find(c => c.id === workflowCardId);
            if (workflowCard) {
                workflowCard.aiStatus = 'failed';
                if (board.rerenderCard) board.rerenderCard(workflowCardId);
            }
            board._streamingWorkflowCardId = null;
            this.showToast(`❌ 工作流执行失败: ${error}`);
        }

        this.emit('workflowError', data);
    }

    _updateWorkflowProgressUI(boardId, progress) {
        const progressBar = document.querySelector(`[data-workflow-progress="${boardId}"]`);
        if (progressBar) {
            const percentage = progress.progress || 0;
            progressBar.style.width = `${percentage}%`;
            progressBar.textContent = `${percentage}%`;
        }

        const progressText = document.querySelector(`[data-workflow-text="${boardId}"]`);
        if (progressText && progress.completedCards !== undefined && progress.totalCards) {
            progressText.textContent = `${progress.completedCards}/${progress.totalCards} 卡片已完成`;
        }

        if (progress.currentBatch && progress.totalBatches) {
            const batchText = document.querySelector(`[data-workflow-batch="${boardId}"]`);
            if (batchText) {
                batchText.textContent = `批次 ${progress.currentBatch}/${progress.totalBatches}`;
            }
        }
    }

    _updateWorkflowStatusUI(boardId, status) {
        const statusElement = document.querySelector(`[data-workflow-status="${boardId}"]`);
        if (!statusElement) return;

        switch (status.status) {
            case 'running':
                statusElement.textContent = '🚀 执行中...';
                statusElement.className = 'workflow-status running';
                break;
            
            case 'completed':
                statusElement.textContent = '✅ 已完成';
                statusElement.className = 'workflow-status completed';
                if (status.results) {
                    const { successfulCards, failedCards, totalCards } = status.results;
                    statusElement.title = `成功: ${successfulCards}, 失败: ${failedCards}, 总计: ${totalCards}`;
                }
                break;
            
            case 'failed':
                statusElement.textContent = '❌ 执行失败';
                statusElement.className = 'workflow-status failed';
                statusElement.title = status.error || '执行过程中发生错误';
                break;
            
            case 'cancelled':
                statusElement.textContent = '🛑 已取消';
                statusElement.className = 'workflow-status cancelled';
                break;
            
            default:
                statusElement.textContent = '⏸️ 未知状态';
                statusElement.className = 'workflow-status unknown';
        }
    }

    _updateCardExecutionUI(boardId, cardId, status, data) {
        const cardElement = document.querySelector(`[data-id="${cardId}"]`);
        if (!cardElement) return;

        cardElement.classList.remove('ai-executing', 'ai-completed', 'ai-failed');

        switch (status) {
            case 'executing':
                cardElement.classList.add('ai-executing');
                break;
            case 'completed':
                cardElement.classList.add('ai-completed');
                break;
            case 'failed':
                cardElement.classList.add('ai-failed');
                break;
        }

        const statusIndicator = cardElement.querySelector('.ai-status-indicator');
        if (statusIndicator) {
            switch (status) {
                case 'executing':
                    statusIndicator.innerHTML = '⚡ 执行中...';
                    break;
                case 'completed':
                    statusIndicator.innerHTML = '✅ 已完成';
                    break;
                case 'failed':
                    statusIndicator.innerHTML = '❌ 失败';
                    break;
            }
        }
    }

    subscribeToBoard(boardId) {
        if (!this.isConnected) {
            this.subscribedBoards.add(boardId);
            return;
        }

        this.send({
            type: 'subscribe_board',
            data: { boardId }
        });

        this.subscribedBoards.add(boardId);
        console.log(`[WebSocket] 订阅画板更新: ${boardId}`);
    }

    unsubscribeFromBoard(boardId) {
        if (this.isConnected) {
            this.send({
                type: 'unsubscribe_board',
                data: { boardId }
            });
        }

        this.subscribedBoards.delete(boardId);
        console.log(`[WebSocket] 取消订阅画板: ${boardId}`);
    }

    cancelWorkflow(boardId) {
        this.send({
            type: 'workflow_control',
            data: { boardId, action: 'cancel' }
        });
    }

    getWorkflowStatus(boardId) {
        this.send({
            type: 'workflow_control',
            data: { boardId, action: 'get_status' }
        });
    }

    send(message) {
        if (this.isConnected && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(message));
        } else {
            console.warn('[WebSocket] 未连接，无法发送消息:', message);
        }
    }

    _startHeartbeat() {
        this.heartbeatInterval = setInterval(() => {
            if (this.isConnected) {
                this.send({ type: 'ping', data: { timestamp: Date.now() } });
            }
        }, 30000);
    }

    _stopHeartbeat() {
        if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
            this.heartbeatInterval = null;
        }
    }

    _scheduleReconnect() {
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            console.error('[WebSocket] 重连次数已达上限，停止重连');
            return;
        }

        const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts);
        this.reconnectAttempts++;

        console.log(`[WebSocket] ${delay}ms 后尝试第 ${this.reconnectAttempts} 次重连...`);
        
        setTimeout(() => {
            this.connect();
        }, delay);
    }

    disconnect() {
        if (this.ws) {
            this.ws.close(1000, '主动断开连接');
            this.ws = null;
        }
        this.isConnected = false;
        this._stopHeartbeat();
    }

    on(event, handler) {
        if (!this.eventHandlers.has(event)) {
            this.eventHandlers.set(event, []);
        }
        this.eventHandlers.get(event).push(handler);
    }

    off(event, handler) {
        const handlers = this.eventHandlers.get(event);
        if (handlers) {
            const index = handlers.indexOf(handler);
            if (index > -1) {
                handlers.splice(index, 1);
            }
        }
    }

    emit(event, data) {
        const handlers = this.eventHandlers.get(event);
        if (handlers) {
            handlers.forEach(handler => {
                try {
                    handler(data);
                } catch (error) {
                    console.error(`[WebSocket] 事件处理器执行失败 [${event}]:`, error);
                }
            });
        }
    }
}

export { WebSocketManager };

console.log('[WebSocketManager] 模块已加载');
