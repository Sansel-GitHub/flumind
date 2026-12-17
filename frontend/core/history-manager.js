/**
 * 模块名称：HistoryManager
 * 职责：历史记录管理 - 撤销/重做
 * 
 * 使用方式：
 * import { HistoryManager } from './core/history-manager.js';
 * 
 * const history = new HistoryManager({ eventBus, maxSize: 50 });
 * history.save({ cards: [...], connections: [...] });
 * history.undo();
 * history.redo();
 */

import { Events } from './event-bus.js';

export class HistoryManager {
    constructor(deps = {}) {
        this.eventBus = deps.eventBus;
        this.maxSize = deps.maxSize || 50;
        
        this.undoStack = [];
        this.redoStack = [];
        this._currentSnapshot = null;
    }

    save(snapshot, options = {}) {
        const serializedSnapshot = this._serialize(snapshot);

        if (serializedSnapshot === this._currentSnapshot) {
            return { canUndo: this.canUndo(), canRedo: this.canRedo() };
        }
        if (this._currentSnapshot !== null) {
            this.undoStack.push(this._currentSnapshot);
        }

        this._currentSnapshot = serializedSnapshot;

        if (this.undoStack.length > this.maxSize) {
            this.undoStack.shift();
        }

        this.redoStack = [];

        if (!options.skipEvent) {
            this._emitHistoryPush();
        }

        return {
            canUndo: this.canUndo(),
            canRedo: this.canRedo()
        };
    }

    undo(options = {}) {
        if (!this.canUndo()) {
            return { success: false, error: '无法撤销' };
        }

        if (this._currentSnapshot !== null) {
            this.redoStack.push(this._currentSnapshot);
        }

        this._currentSnapshot = this.undoStack.pop();

        const snapshot = this._deserialize(this._currentSnapshot);

        if (!options.skipEvent) {
            this._emitHistoryUndo(snapshot);
        }

        return {
            success: true,
            snapshot,
            canUndo: this.canUndo(),
            canRedo: this.canRedo()
        };
    }

    redo(options = {}) {
        if (!this.canRedo()) {
            return { success: false, error: '无法重做' };
        }

        if (this._currentSnapshot !== null) {
            this.undoStack.push(this._currentSnapshot);
        }

        this._currentSnapshot = this.redoStack.pop();

        const snapshot = this._deserialize(this._currentSnapshot);

        if (!options.skipEvent) {
            this._emitHistoryRedo(snapshot);
        }

        return {
            success: true,
            snapshot,
            canUndo: this.canUndo(),
            canRedo: this.canRedo()
        };
    }

    canUndo() {
        return this.undoStack.length > 0;
    }

    canRedo() {
        return this.redoStack.length > 0;
    }

    getCurrentSnapshot() {
        if (this._currentSnapshot === null) {
            return null;
        }
        return this._deserialize(this._currentSnapshot);
    }

    getHistorySize() {
        return {
            undo: this.undoStack.length,
            redo: this.redoStack.length,
            total: this.undoStack.length + this.redoStack.length
        };
    }

    clear() {
        this.undoStack = [];
        this.redoStack = [];
        this._currentSnapshot = null;
    }

    setMaxSize(size) {
        this.maxSize = size;

        while (this.undoStack.length > this.maxSize) {
            this.undoStack.shift();
        }
    }

    _serialize(snapshot) {
        try {
            return JSON.stringify(snapshot);
        } catch (error) {
            console.error('[HistoryManager] 序列化失败:', error);
            return null;
        }
    }

    _deserialize(serialized) {
        if (serialized === null) return null;
        try {
            return JSON.parse(serialized);
        } catch (error) {
            console.error('[HistoryManager] 反序列化失败:', error);
            return null;
        }
    }

    _emitHistoryPush() {
        if (this.eventBus) {
            this.eventBus.emit(Events.HISTORY_PUSH, {
                historySize: this.getHistorySize()
            });
        }
    }

    _emitHistoryUndo(snapshot) {
        if (this.eventBus) {
            this.eventBus.emit(Events.HISTORY_UNDO, {
                snapshot,
                historySize: this.getHistorySize()
            });
        }
    }

    _emitHistoryRedo(snapshot) {
        if (this.eventBus) {
            this.eventBus.emit(Events.HISTORY_REDO, {
                snapshot,
                historySize: this.getHistorySize()
            });
        }
    }

    destroy() {
        this.clear();
    }
}

export default HistoryManager;

console.log('[HistoryManager] 模块已加载');
