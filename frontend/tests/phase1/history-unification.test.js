/**
 * @module history-unification.test.js
 * @description Phase1 历史系统统一测试基准
 *   1. 验证历史源唯一性
 *   2. 验证撤销/重做功能正确性
 *   3. 验证历史快照完整性
 * @入口 HistoryManager
 * @核心能力 确保历史系统重构目标达成
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HistoryManager } from '../../core/history-manager.js';
import { EventBus, Events } from '../../core/event-bus.js';

describe('Phase1: 历史系统统一测试', () => {
    let historyManager;
    let eventBus;

    beforeEach(() => {
        eventBus = new EventBus();
        historyManager = new HistoryManager({ eventBus, maxSize: 10 });
    });

    describe('历史源唯一性', () => {
        it('HistoryManager 应该是唯一的历史记录源', () => {
            const state = {
                cards: [{ id: 'card-1', title: '测试' }],
                connections: [],
                canvas: { scale: 1, offsetX: 0, offsetY: 0 }
            };

            historyManager.save(state);

            expect(historyManager.canUndo()).toBe(false);
            expect(historyManager.canRedo()).toBe(false);
        });

        it('多次保存应该正确维护历史栈', () => {
            for (let i = 0; i < 5; i++) {
                historyManager.save({ cards: [{ id: `card-${i}` }], connections: [] });
            }

            expect(historyManager.canUndo()).toBe(true);
        });

        it('历史栈应该有最大容量限制', () => {
            const maxSize = 5;
            const limitedHistory = new HistoryManager({ eventBus, maxSize });

            for (let i = 0; i < 10; i++) {
                limitedHistory.save({ cards: [{ id: `card-${i}` }], connections: [] });
            }

            let undoCount = 0;
            while (limitedHistory.canUndo()) {
                limitedHistory.undo();
                undoCount++;
            }

            expect(undoCount).toBeLessThanOrEqual(maxSize);
        });
    });

    describe('撤销/重做功能', () => {
        it('撤销应该恢复到上一个状态', () => {
            const state1 = { cards: [], connections: [] };
            const state2 = { cards: [{ id: 'card-1' }], connections: [] };
            const state3 = { cards: [{ id: 'card-1' }, { id: 'card-2' }], connections: [] };

            historyManager.save(state1);
            historyManager.save(state2);
            historyManager.save(state3);

            const result1 = historyManager.undo();
            expect(result1.success).toBe(true);
            expect(result1.snapshot.cards).toHaveLength(1);

            const result2 = historyManager.undo();
            expect(result2.success).toBe(true);
            expect(result2.snapshot.cards).toHaveLength(0);
        });

        it('重做应该恢复撤销的状态', () => {
            const state1 = { cards: [], connections: [] };
            const state2 = { cards: [{ id: 'card-1' }], connections: [] };

            historyManager.save(state1);
            historyManager.save(state2);
            historyManager.undo();

            const redoResult = historyManager.redo();
            expect(redoResult.success).toBe(true);
            expect(redoResult.snapshot.cards).toHaveLength(1);
        });

        it('新操作应该清除重做栈', () => {
            const state1 = { cards: [], connections: [] };
            const state2 = { cards: [{ id: 'card-1' }], connections: [] };
            const state3 = { cards: [{ id: 'card-1' }, { id: 'card-2' }], connections: [] };

            historyManager.save(state1);
            historyManager.save(state2);
            historyManager.undo();
            historyManager.save(state3);

            expect(historyManager.canRedo()).toBe(false);
        });

        it('无法撤销时应该返回错误', () => {
            const result = historyManager.undo();
            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();
        });

        it('无法重做时应该返回错误', () => {
            const result = historyManager.redo();
            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();
        });
    });

    describe('历史快照完整性', () => {
        it('快照应该包含完整的 cards 数据', () => {
            const cards = [
                { id: 'card-1', title: '卡片1', x: 100, y: 100 },
                { id: 'card-2', title: '卡片2', x: 200, y: 200 }
            ];

            historyManager.save({ cards, connections: [] });
            historyManager.save({ cards: [], connections: [] });

            const result = historyManager.undo();
            expect(result.snapshot.cards).toHaveLength(2);
            expect(result.snapshot.cards[0].id).toBe('card-1');
        });

        it('快照应该包含完整的 connections 数据', () => {
            const connections = [
                { id: 'conn-1', from: 'card-1', to: 'card-2' }
            ];

            historyManager.save({ cards: [], connections });
            historyManager.save({ cards: [], connections: [] });

            const result = historyManager.undo();
            expect(result.snapshot.connections).toHaveLength(1);
        });

        it('快照应该包含 canvas 状态', () => {
            const canvas = { scale: 1.5, offsetX: 100, offsetY: 200 };

            historyManager.save({ cards: [], connections: [], canvas });
            historyManager.save({ cards: [], connections: [], canvas: { scale: 1, offsetX: 0, offsetY: 0 } });

            const result = historyManager.undo();
            expect(result.snapshot.canvas.scale).toBe(1.5);
            expect(result.snapshot.canvas.offsetX).toBe(100);
        });

        it('快照应该包含 groups 数据', () => {
            const groups = [{ id: 'group-1', cardIds: ['card-1', 'card-2'] }];

            historyManager.save({ cards: [], connections: [], groups });
            historyManager.save({ cards: [], connections: [], groups: [] });

            const result = historyManager.undo();
            expect(result.snapshot.groups).toHaveLength(1);
        });
    });

    describe('事件通知', () => {
        it('保存应该发出 HISTORY_PUSH 事件', () => {
            const listener = vi.fn();
            eventBus.on(Events.HISTORY_PUSH, listener);

            historyManager.save({ cards: [], connections: [] });

            expect(listener).toHaveBeenCalled();
        });

        it('撤销应该发出 HISTORY_UNDO 事件', () => {
            const listener = vi.fn();
            eventBus.on(Events.HISTORY_UNDO, listener);

            historyManager.save({ cards: [], connections: [] });
            historyManager.save({ cards: [{ id: 'card-1' }], connections: [] });
            historyManager.undo();

            expect(listener).toHaveBeenCalled();
        });

        it('重做应该发出 HISTORY_REDO 事件', () => {
            const listener = vi.fn();
            eventBus.on(Events.HISTORY_REDO, listener);

            historyManager.save({ cards: [], connections: [] });
            historyManager.save({ cards: [{ id: 'card-1' }], connections: [] });
            historyManager.undo();
            historyManager.redo();

            expect(listener).toHaveBeenCalled();
        });
    });

    describe('边界情况', () => {
        it('空状态应该可以保存', () => {
            const result = historyManager.save({ cards: [], connections: [] });
            expect(result).toBeDefined();
        });

        it('大状态应该可以保存', () => {
            const largeCards = Array.from({ length: 100 }, (_, i) => ({
                id: `card-${i}`,
                title: `卡片 ${i}`,
                x: i * 10,
                y: i * 10
            }));

            const result = historyManager.save({ cards: largeCards, connections: [] });
            expect(result).toBeDefined();
        });

        it('连续撤销重做应该正确工作', () => {
            historyManager.save({ cards: [], connections: [] });
            historyManager.save({ cards: [{ id: 'card-1' }], connections: [] });
            historyManager.save({ cards: [{ id: 'card-1' }, { id: 'card-2' }], connections: [] });

            historyManager.undo();
            historyManager.redo();
            historyManager.undo();
            historyManager.undo();

            const result = historyManager.redo();
            expect(result.success).toBe(true);
        });
    });
});
