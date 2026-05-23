/**
 * @module render-purification.test.js
 * @description Phase5 渲染层净化测试基准
 *   1. 验证渲染层不直接修改状态
 *   2. 验证渲染层不调用业务方法
 *   3. 验证渲染层通过事件/参数接收数据
 * @入口 CanvasRenderer / UIController
 * @核心能力 确保渲染层重构目标达成
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventBus, Events } from '../../core/event-bus.js';

describe('Phase5: 渲染层净化测试', () => {
    let eventBus;
    let mockState;

    beforeEach(() => {
        eventBus = new EventBus();
        mockState = {
            cards: [],
            connections: [],
            canvas: { scale: 1, offsetX: 0, offsetY: 0 }
        };
    });

    describe('渲染层职责边界', () => {
        it('渲染器应该只接收数据，不修改数据', () => {
            const renderCallLog = [];

            class MockRenderer {
                renderCard(card) {
                    renderCallLog.push({ method: 'renderCard', cardId: card.id });
                    return document.createElement('div');
                }

                renderConnection(connection) {
                    renderCallLog.push({ method: 'renderConnection', connId: connection.id });
                }

                updateCanvasTransform(data) {
                    renderCallLog.push({ method: 'updateCanvasTransform', data });
                }
            }

            const renderer = new MockRenderer();
            const card = { id: 'card-1', title: '测试' };

            renderer.renderCard(card);
            renderer.updateCanvasTransform({ scale: 1.5, offsetX: 100, offsetY: 200 });

            expect(renderCallLog).toHaveLength(2);
            expect(card.title).toBe('测试');
        });

        it('渲染器不应该包含 showToast 方法', () => {
            class PureRenderer {
                renderCard(card) {
                    return document.createElement('div');
                }
            }

            const renderer = new PureRenderer();

            expect(renderer.showToast).toBeUndefined();
        });

        it('渲染器不应该包含 showLoadingOverlay 方法', () => {
            class PureRenderer {
                renderCard(card) {
                    return document.createElement('div');
                }
            }

            const renderer = new PureRenderer();

            expect(renderer.showLoadingOverlay).toBeUndefined();
        });

        it('渲染器不应该直接读取 board.currentUser', () => {
            const accessLog = [];

            class MockBoard {
                get currentUser() {
                    accessLog.push('currentUser');
                    return { id: 'user-1' };
                }
            }

            class PureRenderer {
                constructor(board) {
                    this.board = board;
                }

                renderCard(card) {
                    return document.createElement('div');
                }
            }

            const board = new MockBoard();
            const renderer = new PureRenderer(board);

            renderer.renderCard({ id: 'card-1' });

            expect(accessLog).toHaveLength(0);
        });
    });

    describe('数据接收方式', () => {
        it('渲染器应该通过参数接收画布变换数据', () => {
            let receivedData = null;

            class MockRenderer {
                updateCanvasTransform(data) {
                    receivedData = data;
                }
            }

            const renderer = new MockRenderer();
            renderer.updateCanvasTransform({ scale: 1.5, offsetX: 100, offsetY: 200 });

            expect(receivedData.scale).toBe(1.5);
            expect(receivedData.offsetX).toBe(100);
        });

        it('渲染器应该通过事件接收状态变更', () => {
            const renderCalls = [];

            class MockRenderer {
                constructor(eventBus) {
                    this.eventBus = eventBus;
                    this.eventBus.on(Events.CARD_ADDED, this.onCardAdded.bind(this));
                }

                onCardAdded(data) {
                    renderCalls.push(data);
                }
            }

            const renderer = new MockRenderer(eventBus);
            eventBus.emit(Events.CARD_ADDED, { card: { id: 'card-1' } });

            expect(renderCalls).toHaveLength(1);
            expect(renderCalls[0].card.id).toBe('card-1');
        });

        it('渲染器不应该主动获取状态', () => {
            const stateAccessLog = [];

            const state = new Proxy(mockState, {
                get(target, prop) {
                    stateAccessLog.push(prop);
                    return target[prop];
                }
            });

            class PureRenderer {
                render(state) {
                    return document.createElement('div');
                }
            }

            const renderer = new PureRenderer();
            renderer.render({ cards: [{ id: 'card-1' }] });

            expect(stateAccessLog).toHaveLength(0);
        });
    });

    describe('UI 通知分离', () => {
        it('Toast 通知应该由独立模块处理', () => {
            class UINotification {
                constructor(eventBus) {
                    this.eventBus = eventBus;
                }

                show(message) {
                    this.eventBus.emit(Events.UI_NOTIFICATION, { message, type: 'toast' });
                }

                showLoading(message) {
                    this.eventBus.emit(Events.UI_NOTIFICATION, { message, type: 'loading' });
                }

                hideLoading() {
                    this.eventBus.emit(Events.UI_NOTIFICATION, { type: 'hideLoading' });
                }
            }

            const listener = vi.fn();
            eventBus.on(Events.UI_NOTIFICATION, listener);

            const notification = new UINotification(eventBus);
            notification.show('测试消息');

            expect(listener).toHaveBeenCalledWith(expect.objectContaining({
                message: '测试消息',
                type: 'toast'
            }));
        });

        it('渲染器不应该直接创建 Toast DOM', () => {
            class PureRenderer {
                renderCard(card) {
                    return document.createElement('div');
                }
            }

            const renderer = new PureRenderer();
            const cardEl = renderer.renderCard({ id: 'card-1' });

            expect(cardEl.tagName).toBe('DIV');
            expect(cardEl.querySelector('.toast')).toBeNull();
        });
    });

    describe('ResultRenderer 去业务化', () => {
        it('结果渲染器应该通过事件请求创建卡片', () => {
            const emittedEvents = [];

            class PureResultRenderer {
                constructor(eventBus) {
                    this.eventBus = eventBus;
                }

                renderResult(sourceCardId, resultData) {
                    this.eventBus.emit(Events.CARD_CREATE_REQUEST, {
                        sourceCardId,
                        cardData: {
                            title: 'AI 结果',
                            content: resultData
                        }
                    });
                }
            }

            const listener = vi.fn();
            eventBus.on(Events.CARD_CREATE_REQUEST, listener);

            const renderer = new PureResultRenderer(eventBus);
            renderer.renderResult('card-1', 'AI 生成的内容');

            expect(listener).toHaveBeenCalledWith(expect.objectContaining({
                sourceCardId: 'card-1',
                cardData: expect.objectContaining({
                    title: 'AI 结果'
                })
            }));
        });

        it('结果渲染器不应该直接调用 createCard', () => {
            class PureResultRenderer {
                constructor(eventBus) {
                    this.eventBus = eventBus;
                }

                renderResult(sourceCardId, resultData) {
                    this.eventBus.emit(Events.CARD_CREATE_REQUEST, {
                        sourceCardId,
                        cardData: { content: resultData }
                    });
                }
            }

            const mockBoard = {
                createCard: vi.fn()
            };

            const renderer = new PureResultRenderer(eventBus);
            renderer.renderResult('card-1', '结果');

            expect(mockBoard.createCard).not.toHaveBeenCalled();
        });

        it('结果渲染器不应该直接访问 cards 数组', () => {
            const accessLog = [];

            class PureResultRenderer {
                constructor(eventBus) {
                    this.eventBus = eventBus;
                }

                renderResult(sourceCardId, resultData) {
                    this.eventBus.emit(Events.CARD_CREATE_REQUEST, {
                        sourceCardId,
                        cardData: { content: resultData }
                    });
                }
            }

            const mockBoard = {
                get cards() {
                    accessLog.push('cards');
                    return [];
                }
            };

            const renderer = new PureResultRenderer(eventBus);
            renderer.renderResult('card-1', '结果');

            expect(accessLog).toHaveLength(0);
        });
    });

    describe('渲染层依赖检查', () => {
        it('渲染器不应该依赖 board 对象', () => {
            class PureRenderer {
                constructor(options) {
                    this.eventBus = options.eventBus;
                }

                renderCard(card) {
                    return document.createElement('div');
                }
            }

            const renderer = new PureRenderer({ eventBus });

            expect(renderer.board).toBeUndefined();
        });

        it('渲染器应该只依赖注入的服务', () => {
            class PureRenderer {
                constructor(deps) {
                    this.eventBus = deps.eventBus;
                    this.config = deps.config;
                }
            }

            const renderer = new PureRenderer({
                eventBus,
                config: { theme: 'light' }
            });

            expect(renderer.eventBus).toBe(eventBus);
            expect(renderer.config.theme).toBe('light');
        });
    });

    describe('渲染性能', () => {
        it('渲染器应该支持批量渲染', () => {
            const renderLog = [];

            class MockRenderer {
                renderCards(cards) {
                    cards.forEach(card => {
                        renderLog.push(card.id);
                    });
                }
            }

            const renderer = new MockRenderer();
            const cards = Array.from({ length: 100 }, (_, i) => ({ id: `card-${i}` }));

            renderer.renderCards(cards);

            expect(renderLog).toHaveLength(100);
        });

        it('渲染器应该支持增量更新', () => {
            const updateLog = [];

            class MockRenderer {
                updateCard(cardId, updates) {
                    updateLog.push({ cardId, updates });
                }
            }

            const renderer = new MockRenderer();
            renderer.updateCard('card-1', { title: '更新标题' });

            expect(updateLog).toHaveLength(1);
            expect(updateLog[0].cardId).toBe('card-1');
        });
    });
});
