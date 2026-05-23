/**
 * 模块名称：WebSocketManager
 */

import { ServiceLocator } from './core/service-locator.js';
import { AIMessageHandler } from './ai/websocket/ai-message-handler.js';

const AI_MESSAGE_TYPES = [
    'card_execution',
    'ai_debug_log',
    'ai_log'
];

class WebSocketManager {
    constructor(deps = {}) {
        this._deps = deps;
        this.ws = null;
        this.isConnected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 1000;
        this.subscribedBoards = new Set();
        this.eventHandlers = new Map();
        this.heartbeatInterval = null;
        this.aiMessageHandler = null;
    }
    
    get board() {
        if (this._deps.board) return this._deps.board;
        return ServiceLocator.has('board') ? ServiceLocator.get('board') : null;
    }
    
    get apiManager() {
        if (this._deps.apiManager) return this._deps.apiManager;
        return ServiceLocator.has('api') ? ServiceLocator.get('api') : null;
    }

    connect() {
        const token = localStorage.getItem('auth_token');
        if (!token) {
            console.warn('[WebSocket] 连接失败：未找到认证 token');
            return;
        }

        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const isProduction = window.location.hostname === 'flumind.cn' ||
                             window.location.hostname === 'www.flumind.cn' ||
                             window.location.hostname === 'dev.flumind.cn' ||
                             window.location.hostname === '8.129.160.42';
        const host = isProduction ? window.location.host : 'localhost:3001';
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
        if (this.board && !this.aiMessageHandler) {
            this.aiMessageHandler = new AIMessageHandler(this.board);
        }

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
        console.log('[WebSocket] 收到消息:', message.type, message.data ? JSON.stringify(message.data).substring(0, 200) : '');

        if (AI_MESSAGE_TYPES.includes(message.type)) {
            console.log('[WebSocket] AI 消息类型，board:', this.board ? 'exists' : 'null', 'aiMessageHandler:', this.aiMessageHandler ? 'exists' : 'null');
            
            if (!this.aiMessageHandler && this.board) {
                this.aiMessageHandler = new AIMessageHandler(this.board);
                console.log('[WebSocket] 延迟初始化 AIMessageHandler');
            }
            if (this.aiMessageHandler) {
                console.log('[WebSocket] 调用 aiMessageHandler.handle');
                this.aiMessageHandler.handle(message);
            } else {
                console.warn('[WebSocket] AIMessageHandler 未初始化，board:', this.board ? 'exists' : 'null');
            }
            this.emit(message.type, message.data);
            return;
        }

        switch (message.type) {
            case 'connection_established':
                this._handleConnectionEstablished(message.data);
                break;
            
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

const websocketManager = new WebSocketManager();
ServiceLocator.register('websocket', websocketManager);

function _initWebSocket() {
    const token = localStorage.getItem('auth_token');
    if (token && !websocketManager.isConnected) {
        console.log('[WebSocket] 发现 token，尝试连接...');
        websocketManager.connect();
    }
}

function _setupAuthListener() {
    const trySetup = (attempts = 0) => {
        if (ServiceLocator.has('eventBus')) {
            const eventBus = ServiceLocator.get('eventBus');
            eventBus.on('auth:signedIn', () => {
                console.log('[WebSocket] 检测到登录成功，尝试连接...');
                _initWebSocket();
            });
            eventBus.on('auth:signedOut', () => {
                console.log('[WebSocket] 检测到登出，断开连接...');
                websocketManager.disconnect();
            });
            console.log('[WebSocket] 已注册认证事件监听');
        } else if (attempts < 10) {
            setTimeout(() => trySetup(attempts + 1), 200);
        }
    };
    trySetup();
}

function _delayedInit() {
    console.log('[WebSocket] 延迟初始化开始...');
    setTimeout(() => {
        const token = localStorage.getItem('auth_token');
        console.log('[WebSocket] 检查 token:', token ? '存在' : '不存在');
        console.log('[WebSocket] 连接状态:', websocketManager.isConnected);
        _initWebSocket();
        _setupAuthListener();
    }, 500);
}

if (document.readyState === 'loading') {
    console.log('[WebSocket] 等待 DOMContentLoaded...');
    document.addEventListener('DOMContentLoaded', _delayedInit);
} else {
    console.log('[WebSocket] DOM 已就绪，立即初始化');
    _delayedInit();
}

if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', () => {
        websocketManager.disconnect();
    });
}

export { WebSocketManager, websocketManager };
export default WebSocketManager;

console.log('[websocket-manager.js] 模块已加载');
