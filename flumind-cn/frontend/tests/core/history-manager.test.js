/**
 * HistoryManager 单元测试
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { HistoryManager } from '../../core/history-manager.js';
import { Events } from '../../core/event-bus.js';
import { EventBus } from '../../core/event-bus.js';

describe('HistoryManager', () => {
    let historyManager;
    let eventBus;

    beforeEach(() => {
        eventBus = new EventBus();
        historyManager = new HistoryManager({ eventBus, maxSize: 5 });
    });

    afterEach(() => {
        historyManager.destroy();
    });

    describe('基本功能', () => {
        it('应该正确创建实例', () => {
            expect(historyManager).toBeInstanceOf(HistoryManager);
            expect(historyManager.canUndo()).toBe(false);
            expect(historyManager.canRedo()).toBe(false);
        });

        it('getHistorySize 应该返回正确大小', () => {
            const size = historyManager.getHistorySize();
            
            expect(size.undo).toBe(0);
            expect(size.redo).toBe(0);
            expect(size.total).toBe(0);
        });
    });

    describe('保存快照', () => {
        it('save 应该保存快照', () => {
            const result = historyManager.save({ cards: [{ id: 'card-1' }] });
            
            expect(result.canUndo).toBe(false);
            expect(result.canRedo).toBe(false);
        });

        it('save 多次应该建立撤销栈', () => {
            historyManager.save({ cards: [{ id: 'card-1' }] });
            historyManager.save({ cards: [{ id: 'card-1' }, { id: 'card-2' }] });
            
            expect(historyManager.canUndo()).toBe(true);
        });

        it('save 应该清空重做栈', () => {
            historyManager.save({ cards: [{ id: 'card-1' }] });
            historyManager.save({ cards: [{ id: 'card-1' }, { id: 'card-2' }] });
            historyManager.undo();
            
            expect(historyManager.canRedo()).toBe(true);
            
            historyManager.save({ cards: [{ id: 'card-3' }] });
            
            expect(historyManager.canRedo()).toBe(false);
        });

        it('save 应该发布 HISTORY_PUSH 事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.HISTORY_PUSH, callback);
            
            historyManager.save({ cards: [] });
            
            expect(callback).toHaveBeenCalled();
        });

        it('save skipEvent 应该不发布事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.HISTORY_PUSH, callback);
            
            historyManager.save({ cards: [] }, { skipEvent: true });
            
            expect(callback).not.toHaveBeenCalled();
        });

        it('save 应该限制最大历史记录数', () => {
            for (let i = 0; i < 10; i++) {
                historyManager.save({ cards: [{ id: `card-${i}` }] });
            }
            
            const size = historyManager.getHistorySize();
            expect(size.undo).toBeLessThanOrEqual(5);
        });
    });

    describe('撤销', () => {
        it('undo 应该返回上一个快照', () => {
            historyManager.save({ cards: [{ id: 'card-1' }] });
            historyManager.save({ cards: [{ id: 'card-1' }, { id: 'card-2' }] });
            
            const result = historyManager.undo();
            
            expect(result.success).toBe(true);
            expect(result.snapshot.cards).toHaveLength(1);
        });

        it('undo 无历史应该返回错误', () => {
            const result = historyManager.undo();
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('无法撤销');
        });

        it('undo 应该更新 canUndo/canRedo', () => {
            historyManager.save({ cards: [{ id: 'card-1' }] });
            historyManager.save({ cards: [{ id: 'card-1' }, { id: 'card-2' }] });
            
            expect(historyManager.canUndo()).toBe(true);
            expect(historyManager.canRedo()).toBe(false);
            
            historyManager.undo();
            
            expect(historyManager.canUndo()).toBe(false);
            expect(historyManager.canRedo()).toBe(true);
        });

        it('undo 应该发布 HISTORY_UNDO 事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.HISTORY_UNDO, callback);
            
            historyManager.save({ cards: [{ id: 'card-1' }] });
            historyManager.save({ cards: [{ id: 'card-2' }] });
            historyManager.undo();
            
            expect(callback).toHaveBeenCalled();
        });
    });

    describe('重做', () => {
        it('redo 应该返回下一个快照', () => {
            historyManager.save({ cards: [{ id: 'card-1' }] });
            historyManager.save({ cards: [{ id: 'card-1' }, { id: 'card-2' }] });
            historyManager.undo();
            
            const result = historyManager.redo();
            
            expect(result.success).toBe(true);
            expect(result.snapshot.cards).toHaveLength(2);
        });

        it('redo 无历史应该返回错误', () => {
            const result = historyManager.redo();
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('无法重做');
        });

        it('redo 应该发布 HISTORY_REDO 事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.HISTORY_REDO, callback);
            
            historyManager.save({ cards: [{ id: 'card-1' }] });
            historyManager.save({ cards: [{ id: 'card-2' }] });
            historyManager.undo();
            historyManager.redo();
            
            expect(callback).toHaveBeenCalled();
        });
    });

    describe('获取快照', () => {
        it('getCurrentSnapshot 应该返回当前快照', () => {
            historyManager.save({ cards: [{ id: 'card-1' }] });
            
            const snapshot = historyManager.getCurrentSnapshot();
            
            expect(snapshot.cards).toHaveLength(1);
        });

        it('getCurrentSnapshot 无快照应该返回 null', () => {
            const snapshot = historyManager.getCurrentSnapshot();
            
            expect(snapshot).toBeNull();
        });
    });

    describe('清空', () => {
        it('clear 应该清空所有历史', () => {
            historyManager.save({ cards: [{ id: 'card-1' }] });
            historyManager.save({ cards: [{ id: 'card-2' }] });
            historyManager.undo();
            
            historyManager.clear();
            
            expect(historyManager.canUndo()).toBe(false);
            expect(historyManager.canRedo()).toBe(false);
            expect(historyManager.getCurrentSnapshot()).toBeNull();
        });
    });

    describe('设置最大大小', () => {
        it('setMaxSize 应该更新最大大小', () => {
            historyManager.setMaxSize(10);
            
            expect(historyManager.maxSize).toBe(10);
        });

        it('setMaxSize 应该裁剪现有历史', () => {
            for (let i = 0; i < 10; i++) {
                historyManager.save({ cards: [{ id: `card-${i}` }] });
            }
            
            historyManager.setMaxSize(3);
            
            expect(historyManager.undoStack.length).toBeLessThanOrEqual(3);
        });
    });

    describe('销毁', () => {
        it('destroy 应该清空所有数据', () => {
            historyManager.save({ cards: [{ id: 'card-1' }] });
            
            historyManager.destroy();
            
            expect(historyManager.undoStack).toEqual([]);
            expect(historyManager.redoStack).toEqual([]);
            expect(historyManager._currentSnapshot).toBeNull();
        });
    });
});
