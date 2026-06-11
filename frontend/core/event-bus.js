/**
 * 模块名称：EventBus
 * 职责：事件总线 - 模块间解耦通信
 * 
 * 使用方式：
 * import { EventBus, Events } from './core/event-bus.js';
 * const eventBus = new EventBus();
 * eventBus.on(Events.CARD_ADDED, (data) => { ... });
 * eventBus.emit(Events.CARD_ADDED, { cardId: 'card-1' });
 */

export const Events = {
    CARD_ADDED: 'card:added',
    CARD_REMOVED: 'card:removed',
    CARD_UPDATED: 'card:updated',
    CARD_EXECUTED: 'card:executed',
    CARD_SELECTED: 'card:selected',
    CARD_DESELECTED: 'card:deselected',
    
    CONNECTION_ADDED: 'connection:added',
    CONNECTION_REMOVED: 'connection:removed',
    
    GROUP_ADDED: 'group:added',
    GROUP_REMOVED: 'group:removed',
    
    DATA_IMPORTED: 'data:imported',
    DATA_EXPORTED: 'data:exported',
    
    SELECTION_CHANGED: 'selection:changed',
    SELECTION_CLEARED: 'selection:cleared',
    
    VIEWPORT_CHANGED: 'viewport:changed',
    VIEWPORT_FIT: 'viewport:fit',
    
    BOARD_CREATED: 'board:created',
    BOARD_SAVED: 'board:saved',
    BOARD_LOADED: 'board:loaded',
    BOARD_DELETED: 'board:deleted',
    
    AUTH_SIGNED_IN: 'auth:signedIn',
    AUTH_SIGNED_OUT: 'auth:signedOut',
    AUTH_SESSION_EXPIRED: 'auth:sessionExpired',
    AUTH_USER_CHANGED: 'auth:userChanged',
    
    AI_EXECUTION_STARTED: 'ai:executionStarted',
    AI_EXECUTION_COMPLETED: 'ai:executionCompleted',
    AI_EXECUTION_FAILED: 'ai:executionFailed',
    AI_EXECUTION_ABORTED: 'ai:executionAborted',
    
    UPLOAD_STARTED: 'upload:started',
    UPLOAD_PROGRESS: 'upload:progress',
    UPLOAD_COMPLETED: 'upload:completed',
    UPLOAD_FAILED: 'upload:failed',
    
    SHARE_CREATED: 'share:created',
    SHARE_REVOKED: 'share:revoked',
    SHARE_LOADED: 'share:loaded',
    
    NOTIFICATION_SHOWN: 'notification:shown',
    NOTIFICATION_DISMISSED: 'notification:dismissed',
    
    HISTORY_UNDO: 'history:undo',
    HISTORY_REDO: 'history:redo',
    HISTORY_PUSH: 'history:push',
    
    OFFLINE_MODE_CHANGED: 'offline:modeChanged',
    
    ERROR_OCCURRED: 'error:occurred',
    TOAST_SHOW: 'toast:show',
};

export class EventBus {
    constructor() {
        this.listeners = new Map();
        this.onceListeners = new Map();
        this.eventHistory = [];
        this.maxHistorySize = 100;
        this.debugMode = false;
    }

    on(event, callback) {
        if (typeof callback !== 'function') {
            throw new Error('[EventBus] 回调必须是函数');
        }
        
        if (!this.listeners.has(event)) {
            this.listeners.set(event, new Set());
        }
        this.listeners.get(event).add(callback);
        
        return () => this.off(event, callback);
    }

    once(event, callback) {
        if (typeof callback !== 'function') {
            throw new Error('[EventBus] 回调必须是函数');
        }
        
        if (!this.onceListeners.has(event)) {
            this.onceListeners.set(event, new Set());
        }
        this.onceListeners.get(event).add(callback);
        
        return () => this.onceListeners.get(event)?.delete(callback);
    }

    off(event, callback) {
        if (callback) {
            this.listeners.get(event)?.delete(callback);
            this.onceListeners.get(event)?.delete(callback);
        } else {
            this.listeners.delete(event);
            this.onceListeners.delete(event);
        }
    }

    removeAllListeners(event) {
        if (event) {
            this.listeners.delete(event);
            this.onceListeners.delete(event);
        } else {
            this.listeners.clear();
            this.onceListeners.clear();
        }
    }

    emit(event, data) {
        if (this.debugMode) {
            console.log(`[EventBus] ${event}`, data);
        }
        
        if (this.eventHistory.length >= this.maxHistorySize) {
            this.eventHistory.shift();
        }
        this.eventHistory.push({ event, data, timestamp: Date.now() });
        
        const callbacks = this.listeners.get(event);
        if (callbacks) {
            callbacks.forEach(callback => {
                try {
                    callback(data);
                } catch (error) {
                    console.error(`[EventBus] 事件处理器错误 (${event}):`, error);
                }
            });
        }
        
        const onceCallbacks = this.onceListeners.get(event);
        if (onceCallbacks) {
            onceCallbacks.forEach(callback => {
                try {
                    callback(data);
                } catch (error) {
                    console.error(`[EventBus] 一次性事件处理器错误 (${event}):`, error);
                }
            });
            this.onceListeners.delete(event);
        }
    }

    async emitAsync(event, data) {
        if (this.debugMode) {
            console.log(`[EventBus] async ${event}`, data);
        }
        
        const callbacks = this.listeners.get(event);
        if (callbacks) {
            const promises = Array.from(callbacks).map(callback => {
                try {
                    const result = callback(data);
                    return result instanceof Promise ? result : Promise.resolve(result);
                } catch (error) {
                    console.error(`[EventBus] 异步事件处理器错误 (${event}):`, error);
                    return Promise.resolve();
                }
            });
            await Promise.all(promises);
        }
    }

    hasListeners(event) {
        return (this.listeners.has(event) && this.listeners.get(event).size > 0) ||
               (this.onceListeners.has(event) && this.onceListeners.get(event).size > 0);
    }

    getListenerCount(event) {
        const regular = this.listeners.get(event)?.size || 0;
        const once = this.onceListeners.get(event)?.size || 0;
        return regular + once;
    }

    getEventHistory(event) {
        if (event) {
            return this.eventHistory.filter(e => e.event === event);
        }
        return [...this.eventHistory];
    }

    clearHistory() {
        this.eventHistory = [];
    }

    setDebugMode(enabled) {
        this.debugMode = enabled;
    }

    clear() {
        this.listeners.clear();
        this.onceListeners.clear();
    }

    destroy() {
        this.clear();
        this.clearHistory();
    }
}

export const globalEventBus = new EventBus();

console.log('[EventBus] 模块已加载');
