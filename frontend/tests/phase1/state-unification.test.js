/**
 * @module state-unification.test.js
 * @description Phase1 状态统一集成测试基准
 *   1. 验证卡片状态源唯一性
 *   2. 验证历史系统统一性
 *   3. 验证事件流转正确性
 * @入口 CardManager / HistoryManager
 * @核心能力 确保 Phase1 重构目标达成
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CardManager } from '../../core/card-manager.js';
import { HistoryManager } from '../../core/history-manager.js';
import { EventBus, Events } from '../../core/event-bus.js';

describe('Phase1: 状态统一集成测试', () => {
    let cardManager;
    let historyManager;
    let eventBus;

    beforeEach(() => {
        eventBus = new EventBus();
        cardManager = new CardManager({ eventBus });
        historyManager = new HistoryManager({ eventBus });
    });

    describe('卡片状态源唯一性', () => {
        it('CardManager 应该是唯一的卡片数据源', () => {
            const card = {
                id: 'card-1',
                title: '测试卡片',
                x: 100,
                y: 100
            };

            cardManager.addCard(card);

            expect(cardManager.cards).toHaveLength(1);
            const storedCard = cardManager.getCard('card-1');
            expect(storedCard.id).toBe('card-1');
            expect(storedCard.title).toBe('测试卡片');
            expect(storedCard.x).toBe(100);
            expect(storedCard.y).toBe(100);
        });

        it('添加卡片应该发出 CARD_ADDED 事件', () => {
            const listener = vi.fn();
            eventBus.on(Events.CARD_ADDED, listener);

            const card = { id: 'card-1', title: '测试' };
            cardManager.addCard(card);

            expect(listener).toHaveBeenCalledWith(expect.objectContaining({
                card: expect.objectContaining({ id: 'card-1' })
            }));
        });

        it('删除卡片应该发出 CARD_REMOVED 事件', () => {
            const listener = vi.fn();
            eventBus.on(Events.CARD_REMOVED, listener);

            cardManager.addCard({ id: 'card-1' });
            cardManager.removeCard('card-1');

            expect(listener).toHaveBeenCalled();
            const callArg = listener.mock.calls[0][0];
            expect(callArg.card).toBeDefined();
            expect(callArg.card.id).toBe('card-1');
        });

        it('更新卡片应该发出 CARD_UPDATED 事件', () => {
            const listener = vi.fn();
            eventBus.on(Events.CARD_UPDATED, listener);

            cardManager.addCard({ id: 'card-1', title: '原标题' });
            cardManager.updateCard('card-1', { title: '新标题' });

            expect(listener).toHaveBeenCalledWith(expect.objectContaining({
                card: expect.objectContaining({ title: '新标题' })
            }));
        });
    });

    describe('历史系统统一性', () => {
        it('HistoryManager 应该记录状态变更', () => {
            const state = { cards: [{ id: 'card-1' }], connections: [] };
            
            const result = historyManager.save(state);
            
            expect(result.canUndo).toBe(false);
            expect(result.canRedo).toBe(false);
        });

        it('撤销操作应该恢复之前的状态', () => {
            const state1 = { cards: [], connections: [] };
            const state2 = { cards: [{ id: 'card-1' }], connections: [] };

            historyManager.save(state1);
            historyManager.save(state2);

            const undone = historyManager.undo();
            
            expect(undone.success).toBe(true);
            expect(undone.snapshot.cards).toEqual([]);
            expect(undone.canRedo).toBe(true);
        });

        it('重做操作应该恢复撤销的状态', () => {
            const state1 = { cards: [], connections: [] };
            const state2 = { cards: [{ id: 'card-1' }], connections: [] };

            historyManager.save(state1);
            historyManager.save(state2);
            historyManager.undo();

            const redone = historyManager.redo();
            
            expect(redone.success).toBe(true);
            expect(redone.snapshot.cards).toHaveLength(1);
            expect(redone.snapshot.cards[0].id).toBe('card-1');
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
    });

    describe('事件流转正确性', () => {
        it('所有卡片操作应该通过 EventBus 通知', () => {
            const addedListener = vi.fn();
            const removedListener = vi.fn();
            const updatedListener = vi.fn();

            eventBus.on(Events.CARD_ADDED, addedListener);
            eventBus.on(Events.CARD_REMOVED, removedListener);
            eventBus.on(Events.CARD_UPDATED, updatedListener);

            cardManager.addCard({ id: 'card-1' });
            cardManager.updateCard('card-1', { title: '更新' });
            cardManager.removeCard('card-1');

            expect(addedListener).toHaveBeenCalledTimes(1);
            expect(updatedListener).toHaveBeenCalledTimes(1);
            expect(removedListener).toHaveBeenCalledTimes(1);
        });

        it('事件应该携带完整的数据', () => {
            const listener = vi.fn();
            eventBus.on(Events.CARD_ADDED, listener);

            const card = { id: 'card-1', title: '测试', x: 100, y: 200 };
            cardManager.addCard(card);

            const call = listener.mock.calls[0][0];
            expect(call.card).toBeDefined();
            expect(call.card.id).toBe('card-1');
            expect(call.card.title).toBe('测试');
        });
    });

    describe('数据一致性', () => {
        it('批量操作应该保持数据一致性', () => {
            const cards = [
                { id: 'card-1', title: '卡片1' },
                { id: 'card-2', title: '卡片2' },
                { id: 'card-3', title: '卡片3' }
            ];

            cards.forEach(card => cardManager.addCard(card));

            expect(cardManager.cards).toHaveLength(3);
            expect(cardManager.getCard('card-1')).toBeDefined();
            expect(cardManager.getCard('card-2')).toBeDefined();
            expect(cardManager.getCard('card-3')).toBeDefined();
        });

        it('并发操作应该正确处理', async () => {
            const promises = [];
            
            for (let i = 0; i < 10; i++) {
                promises.push(
                    new Promise(resolve => {
                        cardManager.addCard({ id: `card-${i}` });
                        resolve();
                    })
                );
            }

            await Promise.all(promises);

            expect(cardManager.cards).toHaveLength(10);
        });
    });
});
