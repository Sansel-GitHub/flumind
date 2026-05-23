/**
 * EventBus 单元测试
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventBus, Events, globalEventBus } from '../../core/event-bus.js';

describe('EventBus', () => {
    let eventBus;

    beforeEach(() => {
        eventBus = new EventBus();
    });

    afterEach(() => {
        eventBus.destroy();
    });

    describe('基本功能', () => {
        it('应该正确创建实例', () => {
            expect(eventBus).toBeInstanceOf(EventBus);
            expect(eventBus.listeners).toBeInstanceOf(Map);
            expect(eventBus.onceListeners).toBeInstanceOf(Map);
        });

        it('应该正确订阅事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.CARD_ADDED, callback);
            
            expect(eventBus.hasListeners(Events.CARD_ADDED)).toBe(true);
            expect(eventBus.getListenerCount(Events.CARD_ADDED)).toBe(1);
        });

        it('应该正确发布事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.CARD_ADDED, callback);
            
            const data = { cardId: 'card-1' };
            eventBus.emit(Events.CARD_ADDED, data);
            
            expect(callback).toHaveBeenCalledTimes(1);
            expect(callback).toHaveBeenCalledWith(data);
        });

        it('应该正确取消订阅', () => {
            const callback = vi.fn();
            eventBus.on(Events.CARD_ADDED, callback);
            
            eventBus.off(Events.CARD_ADDED, callback);
            
            expect(eventBus.hasListeners(Events.CARD_ADDED)).toBe(false);
            
            eventBus.emit(Events.CARD_ADDED, { cardId: 'card-1' });
            expect(callback).not.toHaveBeenCalled();
        });

        it('on 应该返回取消订阅函数', () => {
            const callback = vi.fn();
            const unsubscribe = eventBus.on(Events.CARD_ADDED, callback);
            
            unsubscribe();
            
            expect(eventBus.hasListeners(Events.CARD_ADDED)).toBe(false);
        });
    });

    describe('一次性订阅', () => {
        it('once 应该只触发一次', () => {
            const callback = vi.fn();
            eventBus.once(Events.CARD_ADDED, callback);
            
            eventBus.emit(Events.CARD_ADDED, { cardId: 'card-1' });
            eventBus.emit(Events.CARD_ADDED, { cardId: 'card-2' });
            
            expect(callback).toHaveBeenCalledTimes(1);
            expect(callback).toHaveBeenCalledWith({ cardId: 'card-1' });
        });

        it('once 应该在触发后自动移除', () => {
            const callback = vi.fn();
            eventBus.once(Events.CARD_ADDED, callback);
            
            eventBus.emit(Events.CARD_ADDED, {});
            
            expect(eventBus.hasListeners(Events.CARD_ADDED)).toBe(false);
        });
    });

    describe('异步发布', () => {
        it('emitAsync 应该正确处理同步回调', async () => {
            const results = [];
            
            eventBus.on(Events.CARD_ADDED, (data) => {
                results.push(`handler1-${data.cardId}`);
            });
            
            eventBus.on(Events.CARD_ADDED, (data) => {
                results.push(`handler2-${data.cardId}`);
            });
            
            await eventBus.emitAsync(Events.CARD_ADDED, { cardId: 'card-1' });
            
            expect(results).toContain('handler1-card-1');
            expect(results).toContain('handler2-card-1');
        });
    });

    describe('事件历史', () => {
        it('应该记录事件历史', () => {
            eventBus.emit(Events.CARD_ADDED, { cardId: 'card-1' });
            eventBus.emit(Events.CARD_REMOVED, { cardId: 'card-2' });
            
            const history = eventBus.getEventHistory();
            
            expect(history).toHaveLength(2);
            expect(history[0].event).toBe(Events.CARD_ADDED);
            expect(history[1].event).toBe(Events.CARD_REMOVED);
        });

        it('应该按事件类型过滤历史', () => {
            eventBus.emit(Events.CARD_ADDED, { cardId: 'card-1' });
            eventBus.emit(Events.CARD_REMOVED, { cardId: 'card-2' });
            eventBus.emit(Events.CARD_ADDED, { cardId: 'card-3' });
            
            const history = eventBus.getEventHistory(Events.CARD_ADDED);
            
            expect(history).toHaveLength(2);
            expect(history.every(e => e.event === Events.CARD_ADDED)).toBe(true);
        });

        it('应该限制历史记录大小', () => {
            eventBus.maxHistorySize = 5;
            
            for (let i = 0; i < 10; i++) {
                eventBus.emit(Events.CARD_ADDED, { index: i });
            }
            
            expect(eventBus.eventHistory).toHaveLength(5);
        });

        it('clearHistory 应该清空历史', () => {
            eventBus.emit(Events.CARD_ADDED, {});
            eventBus.clearHistory();
            
            expect(eventBus.eventHistory).toHaveLength(0);
        });
    });

    describe('错误处理', () => {
        it('应该捕获回调中的错误', () => {
            const errorCallback = vi.fn(() => {
                throw new Error('测试错误');
            });
            const normalCallback = vi.fn();
            
            eventBus.on(Events.CARD_ADDED, errorCallback);
            eventBus.on(Events.CARD_ADDED, normalCallback);
            
            eventBus.emit(Events.CARD_ADDED, {});
            
            expect(normalCallback).toHaveBeenCalled();
        });

        it('应该拒绝非函数回调', () => {
            expect(() => {
                eventBus.on(Events.CARD_ADDED, 'not a function');
            }).toThrow('回调必须是函数');
        });
    });

    describe('调试模式', () => {
        it('setDebugMode 应该启用调试日志', () => {
            const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
            
            eventBus.setDebugMode(true);
            eventBus.emit(Events.CARD_ADDED, { cardId: 'card-1' });
            
            expect(consoleSpy).toHaveBeenCalledWith(
                expect.stringContaining(Events.CARD_ADDED),
                { cardId: 'card-1' }
            );
            
            consoleSpy.mockRestore();
        });
    });

    describe('清理', () => {
        it('clear 应该清除所有监听器', () => {
            eventBus.on(Events.CARD_ADDED, () => {});
            eventBus.on(Events.CARD_REMOVED, () => {});
            
            eventBus.clear();
            
            expect(eventBus.listeners.size).toBe(0);
            expect(eventBus.onceListeners.size).toBe(0);
        });

        it('destroy 应该清除所有资源', () => {
            eventBus.on(Events.CARD_ADDED, () => {});
            eventBus.emit(Events.CARD_ADDED, {});
            
            eventBus.destroy();
            
            expect(eventBus.listeners.size).toBe(0);
            expect(eventBus.eventHistory).toHaveLength(0);
        });
    });
});

describe('Events 常量', () => {
    it('应该包含所有必需的事件类型', () => {
        expect(Events.CARD_ADDED).toBe('card:added');
        expect(Events.CARD_REMOVED).toBe('card:removed');
        expect(Events.AUTH_SIGNED_IN).toBe('auth:signedIn');
        expect(Events.BOARD_SAVED).toBe('board:saved');
        expect(Events.AI_EXECUTION_STARTED).toBe('ai:executionStarted');
    });
});

describe('globalEventBus', () => {
    it('应该是 EventBus 实例', () => {
        expect(globalEventBus).toBeInstanceOf(EventBus);
    });
});
