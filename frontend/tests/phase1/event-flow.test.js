/**
 * @module event-flow.test.js
 * @description Phase1 事件流转测试基准
 *   1. 验证 EventBus 基础功能
 *   2. 验证事件与状态管理器的集成
 *   3. 验证事件流向符合架构规范
 * @入口 EventBus
 * @核心能力 确保事件系统重构目标达成
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventBus, Events } from '../../core/event-bus.js';
import { CardManager } from '../../core/card-manager.js';
import { HistoryManager } from '../../core/history-manager.js';

describe('Phase1: 事件流转测试', () => {
    let eventBus;
    let cardManager;
    let historyManager;

    beforeEach(() => {
        eventBus = new EventBus();
        cardManager = new CardManager({ eventBus });
        historyManager = new HistoryManager({ eventBus });
    });

    describe('EventBus 基础功能', () => {
        it('应该能够注册和触发事件监听器', () => {
            const listener = vi.fn();
            eventBus.on('test-event', listener);

            eventBus.emit('test-event', { data: 'test' });

            expect(listener).toHaveBeenCalledWith({ data: 'test' });
        });

        it('应该支持多个监听器', () => {
            const listener1 = vi.fn();
            const listener2 = vi.fn();

            eventBus.on('test-event', listener1);
            eventBus.on('test-event', listener2);

            eventBus.emit('test-event', { value: 1 });

            expect(listener1).toHaveBeenCalled();
            expect(listener2).toHaveBeenCalled();
        });

        it('应该能够移除事件监听器', () => {
            const listener = vi.fn();
            eventBus.on('test-event', listener);

            eventBus.off('test-event', listener);
            eventBus.emit('test-event', {});

            expect(listener).not.toHaveBeenCalled();
        });

        it('应该支持一次性监听器', () => {
            const listener = vi.fn();
            eventBus.once('test-event', listener);

            eventBus.emit('test-event', { value: 1 });
            eventBus.emit('test-event', { value: 2 });

            expect(listener).toHaveBeenCalledTimes(1);
        });
    });

    describe('卡片事件流转', () => {
        it('添加卡片应该触发 CARD_ADDED 事件', () => {
            const listener = vi.fn();
            eventBus.on(Events.CARD_ADDED, listener);

            cardManager.addCard({ id: 'card-1', title: '测试' });

            expect(listener).toHaveBeenCalledWith(expect.objectContaining({
                card: expect.objectContaining({ id: 'card-1' })
            }));
        });

        it('删除卡片应该触发 CARD_REMOVED 事件', () => {
            const listener = vi.fn();
            eventBus.on(Events.CARD_REMOVED, listener);

            cardManager.addCard({ id: 'card-1' });
            cardManager.removeCard('card-1');

            expect(listener).toHaveBeenCalled();
        });

        it('更新卡片应该触发 CARD_UPDATED 事件', () => {
            const listener = vi.fn();
            eventBus.on(Events.CARD_UPDATED, listener);

            cardManager.addCard({ id: 'card-1', title: '原标题' });
            cardManager.updateCard('card-1', { title: '新标题' });

            expect(listener).toHaveBeenCalledWith(expect.objectContaining({
                card: expect.objectContaining({ title: '新标题' })
            }));
        });

        it('事件应该携带完整的卡片数据', () => {
            const listener = vi.fn();
            eventBus.on(Events.CARD_ADDED, listener);

            const cardData = {
                id: 'card-1',
                title: '完整卡片',
                content: '内容',
                x: 100,
                y: 200,
                width: 280,
                height: 150
            };

            cardManager.addCard(cardData);

            const callArg = listener.mock.calls[0][0];
            expect(callArg.card.id).toBe('card-1');
            expect(callArg.card.title).toBe('完整卡片');
            expect(callArg.card.x).toBe(100);
        });
    });

    describe('历史事件流转', () => {
        it('保存历史应该触发 HISTORY_PUSH 事件', () => {
            const listener = vi.fn();
            eventBus.on(Events.HISTORY_PUSH, listener);

            historyManager.save({ cards: [], connections: [] });

            expect(listener).toHaveBeenCalled();
        });

        it('撤销应该触发 HISTORY_UNDO 事件', () => {
            const listener = vi.fn();
            eventBus.on(Events.HISTORY_UNDO, listener);

            historyManager.save({ cards: [], connections: [] });
            historyManager.save({ cards: [{ id: 'card-1' }], connections: [] });
            historyManager.undo();

            expect(listener).toHaveBeenCalled();
        });

        it('重做应该触发 HISTORY_REDO 事件', () => {
            const listener = vi.fn();
            eventBus.on(Events.HISTORY_REDO, listener);

            historyManager.save({ cards: [], connections: [] });
            historyManager.save({ cards: [{ id: 'card-1' }], connections: [] });
            historyManager.undo();
            historyManager.redo();

            expect(listener).toHaveBeenCalled();
        });
    });

    describe('事件链式反应', () => {
        it('卡片操作后保存历史应该产生正确的事件序列', () => {
            const cardAddedListener = vi.fn();
            const historyPushListener = vi.fn();

            eventBus.on(Events.CARD_ADDED, cardAddedListener);
            eventBus.on(Events.HISTORY_PUSH, historyPushListener);

            cardManager.addCard({ id: 'card-1' });
            historyManager.save({
                cards: cardManager.getCards(),
                connections: []
            });

            expect(cardAddedListener).toHaveBeenCalled();
            expect(historyPushListener).toHaveBeenCalled();
        });

        it('多个卡片操作应该产生多个事件', () => {
            const events = [];

            eventBus.on(Events.CARD_ADDED, (data) => events.push({ type: 'added', data }));
            eventBus.on(Events.CARD_REMOVED, (data) => events.push({ type: 'removed', data }));
            eventBus.on(Events.CARD_UPDATED, (data) => events.push({ type: 'updated', data }));

            cardManager.addCard({ id: 'card-1' });
            cardManager.addCard({ id: 'card-2' });
            cardManager.updateCard('card-1', { title: '更新' });
            cardManager.removeCard('card-2');

            expect(events).toHaveLength(4);
            expect(events[0].type).toBe('added');
            expect(events[1].type).toBe('added');
            expect(events[2].type).toBe('updated');
            expect(events[3].type).toBe('removed');
        });
    });

    describe('事件隔离性', () => {
        it('一个监听器的错误不应该影响其他监听器', () => {
            const errorListener = vi.fn(() => {
                throw new Error('测试错误');
            });
            const normalListener = vi.fn();

            eventBus.on('test-event', errorListener);
            eventBus.on('test-event', normalListener);

            expect(() => eventBus.emit('test-event', {})).not.toThrow();
            expect(normalListener).toHaveBeenCalled();
        });

        it('移除监听器不应该影响其他监听器', () => {
            const listener1 = vi.fn();
            const listener2 = vi.fn();

            eventBus.on('test-event', listener1);
            eventBus.on('test-event', listener2);
            eventBus.off('test-event', listener1);

            eventBus.emit('test-event', {});

            expect(listener1).not.toHaveBeenCalled();
            expect(listener2).toHaveBeenCalled();
        });
    });

    describe('事件数据完整性', () => {
        it('事件数据不应该被修改', () => {
            const originalData = { value: 1, nested: { key: 'value' } };
            let receivedData;

            eventBus.on('test-event', (data) => {
                receivedData = data;
            });

            eventBus.emit('test-event', originalData);

            expect(receivedData).toEqual(originalData);
        });

        it('卡片事件应该包含操作类型信息', () => {
            const events = [];

            eventBus.on(Events.CARD_ADDED, (e) => events.push({ event: 'added', ...e }));
            eventBus.on(Events.CARD_UPDATED, (e) => events.push({ event: 'updated', ...e }));

            cardManager.addCard({ id: 'card-1', title: '测试' });
            cardManager.updateCard('card-1', { title: '更新' });

            expect(events).toHaveLength(2);
            expect(events[0].event).toBe('added');
            expect(events[1].event).toBe('updated');
        });
    });

    describe('性能测试', () => {
        it('大量事件应该正确处理', () => {
            const listener = vi.fn();
            eventBus.on(Events.CARD_ADDED, listener);

            for (let i = 0; i < 100; i++) {
                cardManager.addCard({ id: `card-${i}` });
            }

            expect(listener).toHaveBeenCalledTimes(100);
        });

        it('大量监听器应该正确处理', () => {
            const listeners = Array.from({ length: 50 }, () => vi.fn());

            listeners.forEach(l => eventBus.on('test-event', l));

            eventBus.emit('test-event', { value: 1 });

            listeners.forEach(l => expect(l).toHaveBeenCalled());
        });
    });
});
